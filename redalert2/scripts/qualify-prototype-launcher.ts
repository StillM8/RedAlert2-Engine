// Actual extracted portable package + localhost server + fresh/cold desktop
// Chromium profiles. Only authored incomplete folder data, no retail content.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { chromium, type BrowserContext, type Page } from 'playwright';

assert.ok(process.env.RA2_PROTOTYPE_DIR, 'Set RA2_PROTOTYPE_DIR to the extracted portable ZIP directory');
const dir=resolve(process.env.RA2_PROTOTYPE_DIR!);
const manifest=JSON.parse(await readFile(resolve(dir,'PROTOTYPE.json'),'utf8'));
assert.equal(manifest.engine_only,true);
const profile=await mkdtemp(resolve(tmpdir(),'ra2-prototype-profile-'));
const incomplete=await mkdtemp(resolve(tmpdir(),'ra2-prototype-incomplete-'));
await writeFile(resolve(incomplete,'AUTHORED-QA.txt'),'Authored fixture. Not an installation.');
const runtime=process.env.RA2_PROTOTYPE_RUNTIME || 'node';
let server:ChildProcess|undefined, context:BrowserContext|undefined;
const errors:string[]=[], external:string[]=[];
async function start(port:number):Promise<string>{
    server=spawn(runtime,[resolve(dir,'serve.mjs'),'--port',String(port),'--no-open'],
        {cwd:tmpdir(),stdio:['ignore','pipe','pipe']});
    return await new Promise((ok,fail)=>{
        let stdout='',stderr='';
        const timer=setTimeout(()=>fail(Error('Local launcher failed to start: '+stderr)),10000);
        server!.stdout!.on('data',d=>{
            stdout+=String(d);const match=stdout.match(/PROTOTYPE_URL=(http:\/\/127\.0\.0\.1:\d+\/)/);
            if(match){clearTimeout(timer);ok(match[1]!);}
        });
        server!.stderr!.on('data',d=>stderr+=String(d));
        server!.on('error',error=>{clearTimeout(timer);fail(error);});
        server!.on('exit',code=>{clearTimeout(timer);fail(Error(`Launcher exited ${code}: ${stderr}`));});
    });
}
async function stop(){
    if(!server)return;
    const child=server;server=undefined;
    if(child.exitCode===null && child.signalCode===null){
        await new Promise<void>((done,fail)=>{
            const force=setTimeout(()=>child.kill('SIGKILL'),2000);
            const timeout=setTimeout(()=>fail(Error('Local launcher did not stop')),6000);
            child.once('exit',()=>{clearTimeout(force);clearTimeout(timeout);done();});
            child.kill();
        });
    }
}
async function bounded<T>(operation:Promise<T>,label:string,ms=15000):Promise<T>{
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{
        return await Promise.race([operation,new Promise<T>((_,fail)=>{timer=setTimeout(()=>fail(Error(label+' timed out')),ms);})]);
    }finally{clearTimeout(timer);}
}
async function closeProfile(){
    const current=context;context=undefined;
    if(!current)return;
    // Close all pages before asking persistent Chromium to shut down. Some
    // headless builds otherwise keep an in-flight UI request alive during
    // the final browser shutdown.
    try{
        for(const page of current.pages())if(!page.isClosed())await bounded(page.close({runBeforeUnload:false}),'Closing prototype page');
    }finally{await bounded(current.close(),'Closing persistent browser');}
}
async function freshPage(url:string):Promise<Page>{
    const origin=new URL(url).origin;
    context=await chromium.launchPersistentContext(profile,{
        executablePath:process.env.RA2_CHROMIUM||undefined,headless:true,serviceWorkers:'block',
        viewport:{width:1366,height:768},
        args:['--disable-blink-features=FileSystemAccessLocal','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'],
    });
    await context.route('**/*',route=>{
        const got=new URL(route.request().url());
        if((got.protocol==='http:'||got.protocol==='https:')&&got.origin!==origin){external.push(got.origin);return route.abort();}
        return route.continue();
    });
    const page=context.pages()[0]??await context.newPage();page.setDefaultTimeout(30000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('websocket',ws=>external.push(ws.url()));
    const reply=await page.goto(url,{waitUntil:'domcontentloaded'});
    assert.ok(reply?.ok());
    assert.equal(reply!.headers()['cross-origin-opener-policy'],'same-origin');
    assert.equal(reply!.headers()['cross-origin-embedder-policy'],'require-corp');
    await page.getByRole('button',{name:'Select folder...',exact:true}).waitFor();
    assert.deepEqual(await page.evaluate(()=>({secure:isSecureContext,isolated:crossOriginIsolated,
        sharedBuffer:typeof SharedArrayBuffer==='function',opfs:typeof navigator.storage?.getDirectory==='function'})),
        {secure:true,isolated:true,sharedBuffer:true,opfs:true});
    return page;
}
try{
    const url=await start(0), port=Number(new URL(url).port);
    const page=await freshPage(url);
    assert.equal((await fetch(new URL('/gameres/manifest.json',url))).status,404);
    const [picker]=await Promise.all([page.waitForEvent('filechooser'),
        page.getByRole('button',{name:'Select folder...',exact:true}).click()]);
    assert.ok(await picker.element().evaluate(el=>el instanceof HTMLInputElement&&el.webkitdirectory));
    await picker.setFiles(incomplete);
    const importError=page.locator('.basic-error-box');
    await importError.waitFor();
    assert.match(await importError.innerText(),/file "language\.mix" not found/i);
    await importError.getByRole('button').first().click();
    await page.getByRole('button',{name:'Select folder...',exact:true}).waitFor();
    // Storage check is only a tiny authored marker, not a claim that retail
    // game data was imported or that the engine can finish a native match.
    await page.evaluate(async()=>{
        const root=await navigator.storage.getDirectory();
        const h=await root.getFileHandle('prototype-launcher-qa-marker.txt',{create:true});
        const w=await h.createWritable();await w.write('authored persistent marker');await w.close();
    });
    await closeProfile();await stop();
    const reopened=await start(port);assert.equal(reopened,url,'engine origin must remain stable');
    const cold=await freshPage(reopened);
    assert.equal(await cold.evaluate(async()=>{
        const root=await navigator.storage.getDirectory();
        return (await (await root.getFileHandle('prototype-launcher-qa-marker.txt')).getFile()).text();
    }), 'authored persistent marker');
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
}finally{
    // Stop the server before the final page/context close, so pending
    // requests cannot hold shutdown open; the first cold restart above
    // already proved a clean persisted browser close.
    try{await stop();}finally{
        try{await closeProfile();}finally{
            await rm(profile,{recursive:true,force:true});await rm(incomplete,{recursive:true,force:true});
        }
    }
}
console.log('PASS portable prototype',manifest.source_sha,'LAN scripts included:',manifest.lan_relay_included,
  'loopback isolated secure context, actual folder chooser rejection/recovery, persistent OPFS after launcher and browser restart; no external requests/page errors. No owned gameplay or physical-device claim.');
