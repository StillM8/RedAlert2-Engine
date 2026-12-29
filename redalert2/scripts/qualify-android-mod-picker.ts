// Compile the actual ModSelScreen and importer; simulate only the native
// Android SAF/ZIP extraction handoff with tiny authored staged files.
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtemp, rm } from 'node:fs/promises';
import { build } from 'vite';
import { chromium, type Page } from 'playwright';

const src=path.resolve(import.meta.dir,'../src'),out=await mkdtemp(path.join(tmpdir(),'ra2-android-mod-picker-'));
const locale=path.resolve(import.meta.dir,'../public/res/locale/en-US.json');
const files:Record<string,Record<string,string>>={
    'native-zip-fixture':{
        'Archive/MODCD.INI':'[General]\nID=zip-fixture\nName=ZIP patch fixture\nVersion=2\n',
        'Archive/RULESMD.INI':'[General]\n; final overlay supplied by native picker\n',
        'Archive/Data/overlay #.txt':'authored patched bytes',
    },
    'native-normalized-fixture':{
        'Data/only-marker.txt':'already normalized native bytes',
    },
    'native-folder-fixture':{
        'MODCD.INI':'[General]\nID=folder-fixture\nName=Folder fixture\nVersion=1\n',
        'RULES.INI':'[General]\n; authored local folder\n',
        'Data/marker.txt':'authored folder bytes',
    },
};
const reads:string[]=[];
let server:ReturnType<typeof Bun.serve>|undefined,browser:Awaited<ReturnType<typeof chromium.launch>>|undefined;
try{
    await build({configFile:false,publicDir:false,logLevel:'warn',resolve:{alias:{'@':src},dedupe:['react','react-dom','three']},
        define:{__RA2_TAURI_BUILD__:'false','process.env.NODE_ENV':JSON.stringify('production')},
        build:{target:'es2022',outDir:out,minify:false,lib:{entry:path.resolve(import.meta.dir,'fixtures/android-mod-picker.browser.ts'),formats:['es'],fileName:()=> 'mods.js'}}});
    const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Android mod picker</title><style>body{margin:0;font:16px sans-serif}#ra2web-root{width:100vw;height:100vh;display:flex;overflow:auto}nav{width:175px;flex-shrink:0;position:relative;z-index:2;background:#ddd}nav button{display:block;width:100%;min-height:44px;margin:0}main{flex:1;overflow:auto;position:relative}</style><div id="ra2web-root"><nav></nav><main></main></div>';
    server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(req){
        const pathname=new URL(req.url).pathname;
        if(pathname==='/') return new Response(html,{headers:{'Content-Type':'text/html','Content-Security-Policy':"connect-src 'self'"}});
        if(pathname==='/res/locale/en-US.json') return new Response(Bun.file(locale));
        if(pathname.startsWith('/native-mod-imports/')){
            const [, ,tokenEncoded,...p]=pathname.split('/'),token=decodeURIComponent(tokenEncoded);
            const file=p.map(decodeURIComponent).join('/'),map=files[token];
            reads.push(token+'/'+file);
            if(!map)return new Response('fixture unavailable',{status:404});
            if(file==='manifest.json')return Response.json({sourceName:token,...(token==='native-normalized-fixture'?{archiveRootsNormalized:true}:{}),files:Object.entries(map).map(([path,value])=>({path,size:new TextEncoder().encode(value).length}))});
            if(file in map)return new Response(map[file],{headers:{'Content-Type':'application/octet-stream'}});
            return new Response('Not found',{status:404});
        }
        if(!/^\/[a-zA-Z0-9._-]+\.(js|css|wasm)$/.test(pathname))return new Response('Not found',{status:404});
        return new Response(Bun.file(path.join(out,pathname.slice(1))));
    }});
    const origin=server.url.origin;
    browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
    const ctx=await browser.newContext({viewport:{width:875,height:495},isMobile:true,hasTouch:true,deviceScaleFactor:2,serviceWorkers:'block'});
    const errors:string[]=[],external:string[]=[];
    await ctx.route('**/*',r=>{if(new URL(r.request().url()).origin!==origin){external.push(r.request().url());return r.abort();}return r.continue();});
    const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
    async function open(mode:'both'|'archives'|'directory'|'browser'='both'){
        await page.goto(origin);
        await page.evaluate(async(mode)=>{
            const win:any=window,history:string[]=[];
            win.pickerHistory=history;win.nextOutcome='success';
            if(mode!=='browser'){
                win.__RA2_SHELL__={platform:'android',version:'authored'};
                const bridge:any={
                    finishModImport(){history.push('finish');return true;},
                    deleteNativeModImport(token:string){history.push('delete:'+token);return true;},
                };
                function start(kind:'archives'|'directory'){
                    history.push('pick:'+kind);
                    const outcome=win.nextOutcome;
                    queueMicrotask(()=>{
                        if(outcome==='cancel')win.__RA2_NATIVE_MOD_IMPORT_CALLBACK__({success:false});
                        else if(outcome==='error')win.__RA2_NATIVE_MOD_IMPORT_CALLBACK__({success:false,error:'Picker unavailable'});
                        else{
                            const token=outcome==='bad-manifest'?'native-missing-fixture':outcome==='normalized'?'native-normalized-fixture':kind==='archives'?'native-zip-fixture':'native-folder-fixture';
                            win.__RA2_NATIVE_MOD_IMPORT_CALLBACK__({success:true,token});
                        }
                    });
                    return true;
                }
                if(mode==='both'||mode==='archives')bridge.pickModArchives=function(){if(this!==bridge)throw Error('Detached bridge');return start('archives');};
                if(mode==='both'||mode==='directory')bridge.pickModDirectory=function(){if(this!==bridge)throw Error('Detached bridge');return start('directory');};
                win.Ra2Android=bridge;
            }
            const load=(p:string)=>import(p);
            await (await load('/mods.js')).mount();
        },mode);
        await page.waitForFunction(()=>document.body.dataset.ready==='true');
    }
    const zip=()=>page.getByRole('button',{name:'Import ZIP...',exact:true});
    const folder=()=>page.getByRole('button',{name:'Import Folder...',exact:true});
    const generic=()=>page.getByRole('button',{name:'Import...',exact:true});
    const history=()=>page.evaluate(()=>(window as any).pickerHistory as string[]);
    const list=()=>page.locator('main .mod-name').allTextContents();
    async function tap(button:ReturnType<Page['getByRole']>,outcome:string='success'){
        await page.evaluate(outcome=>{(window as any).nextOutcome=outcome;delete document.body.dataset.done;},outcome);
        await button.tap();
        await page.waitForFunction(()=>document.body.dataset.done==='true');
        assert.equal(await page.locator('body').getAttribute('data-busy'),null,'progress overlay should settle');
        assert.equal(await page.evaluate(()=>typeof (window as any).__RA2_NATIVE_MOD_IMPORT_CALLBACK__),'undefined');
    }
    await open();
    if(await zip().count()===0&&await generic().count()>0){
        await tap(generic(),'cancel');assert.ok((await history()).includes('pick:directory'));
        throw Error('Baseline Android only exposes generic Import, which opens the folder picker; no ZIP action exists.');
    }
    assert.equal(await zip().count(),1);assert.equal(await folder().count(),1);assert.equal(await generic().count(),0);
    await tap(zip(),'cancel');assert.deepEqual((await history()).filter(h=>h.startsWith('pick:')),['pick:archives']);
    assert.equal(await page.locator('body').getAttribute('data-error'),null);
    assert.equal(reads.length,0);
    await tap(folder(),'error');
    assert.match((await page.locator('body').getAttribute('data-error'))??'',/Picker unavailable/);
    assert.match((await page.locator('body').getAttribute('data-error-text'))??'',/Picker unavailable/);
    await tap(zip(),'bad-manifest');
    assert.match((await page.locator('body').getAttribute('data-error'))??'',/Native mod manifest could not be read/);
    assert.match((await page.locator('body').getAttribute('data-error-text'))??'',/Native mod manifest could not be read/);
    assert.ok((await history()).includes('delete:native-missing-fixture'));
    await tap(zip());
    assert.equal(await page.locator('body').getAttribute('data-error'),null);
    assert.ok((await list()).some(name=>name.includes('ZIP patch fixture')),JSON.stringify(await list()));
    assert.ok((await history()).includes('delete:native-zip-fixture'));
    await tap(folder());
    assert.equal(await page.locator('body').getAttribute('data-error'),null);
    assert.ok((await list()).some(name=>name.includes('Folder fixture')),JSON.stringify(await list()));
    assert.ok((await history()).includes('delete:native-folder-fixture'));
    assert.deepEqual((await history()).filter(h=>h.startsWith('pick:')),['pick:archives','pick:directory','pick:archives','pick:archives','pick:directory']);
    const before=reads.length;
    // Reopen real OPFS-backed screen, without reimporting from native staging.
    await open();
    assert.ok((await list()).some(name=>name.includes('ZIP patch fixture')),JSON.stringify(await list()));assert.ok((await list()).some(name=>name.includes('Folder fixture')),JSON.stringify(await list()));
    assert.equal(reads.length,before);assert.deepEqual(await history(),[]);
    const stored=await page.evaluate(async()=>{
        const root=await navigator.storage.getDirectory(),mods=await root.getDirectoryHandle('mods');
        const z=await mods.getDirectoryHandle('zip-fixture'),f=await mods.getDirectoryHandle('folder-fixture');
        const zdata=await z.getDirectoryHandle('Data'),fdata=await f.getDirectoryHandle('Data');
        return {
            zip:await (await (await zdata.getFileHandle('overlay #.txt')).getFile()).text(),
            folder:await (await (await fdata.getFileHandle('marker.txt')).getFile()).text(),
        };
    });
    assert.deepEqual(stored,{zip:'authored patched bytes',folder:'authored folder bytes'});
    await tap(zip(),'normalized');
    assert.equal(await page.locator('body').getAttribute('data-error'),null);
    const alreadyRooted=await page.evaluate(async()=>{
        const root=await navigator.storage.getDirectory(),mods=await root.getDirectoryHandle('mods');
        const m=await mods.getDirectoryHandle('native-normalized-fixture');
        const data=await m.getDirectoryHandle('Data');
        return (await (await data.getFileHandle('only-marker.txt')).getFile()).text();
    });
    assert.equal(alreadyRooted,'already normalized native bytes','new native manifest must not strip a second path');

    await open('archives');assert.equal(await zip().count(),1);assert.equal(await folder().count(),0);
    await open('directory');assert.equal(await folder().count(),1);assert.equal(await zip().count(),0);
    await open('browser');assert.equal(await generic().count(),1);assert.equal(await zip().count(),0);assert.equal(await folder().count(),0);
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    console.log('PASS actual Mods screen callbacks: separate native ZIP/folder, cancellation, rejected provider and missing manifest recover, genuine imported OPFS library/bytes survive reopen; capability-only variants and browser generic action preserved. Native bridge/extraction simulated.');
}finally{await browser?.close();server?.stop(true);await rm(out,{recursive:true,force:true});}
