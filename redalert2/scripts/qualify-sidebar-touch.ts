// Compiled production pointer, real sidebar hitboxes and queue commands.
// Touch contacts are delivered via Chromium CDP, at actual mobile viewport
// sizes and fractional CSS scaling, without retail content.
import assert from 'node:assert/strict';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtemp, rm } from 'node:fs/promises';
import { build } from 'vite';
import { chromium } from 'playwright';

const src=path.resolve(import.meta.dir,'../src'),out=await mkdtemp(path.join(tmpdir(),'ra2-sidebar-touch-'));
let server: ReturnType<typeof Bun.serve>|undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>>|undefined;
try{
    await build({configFile:false,publicDir:false,logLevel:'warn',resolve:{alias:{'@':src},dedupe:['react','react-dom','three']},
        define:{__RA2_TAURI_BUILD__:'false','process.env.NODE_ENV':JSON.stringify('production')},
        build:{target:'es2022',outDir:out,minify:false,lib:{entry:path.join(src,'test/helpers/BrowserSidebarPointer.ts'),formats:['es'],fileName:()=> 'sidebar.js'}}});
    server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(req){
        const name=new URL(req.url).pathname;
        if(name==='/') return new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Authored mobile sidebar touch gate</title><body></body>',{headers:{'Content-Type':'text/html','Content-Security-Policy':"connect-src 'self'"}});
        if(!/^\/[a-zA-Z0-9._-]+\.(js|wasm|css)$/.test(name)) return new Response('Not found',{status:404});
        return new Response(Bun.file(path.join(out,name.slice(1))));
    }});
    const origin=server.url.origin;
    browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
    const ctx=await browser.newContext({viewport:{width:875,height:495},isMobile:true,hasTouch:true,deviceScaleFactor:2,serviceWorkers:'block'});
    const errors:string[]=[],external:string[]=[];
    await ctx.route('**/*',route=>{if(new URL(route.request().url()).origin!==origin){external.push(route.request().url());return route.abort();}return route.continue();});
    const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(origin);
    await page.evaluate(async()=>{const load=(p:string)=>import(p);const f=await load('/sidebar.js');f.mount(.66,false);});
    const read=()=>page.evaluate(()=>(window as any).__sidebarFixture.read());
    const point=(i:number)=>page.evaluate(i=>(window as any).__sidebarFixture.point(i),i);
    const cdp=await ctx.newCDPSession(page);
    type P={x:number;y:number;id:number};
    const touch=(type:'touchStart'|'touchMove'|'touchEnd'|'touchCancel',touchPoints:P[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const p=await point(0),q=await point(1);
    const contact=(x:number,y:number,id=1)=>({x,y,id});
    const near=(d:number)=>[contact(p.x,p.y-d,1),contact(p.x,p.y+d,2)];
    const end=()=>touch('touchEnd',[]);
    const held=async(position:{x:number;y:number})=>{
        await touch('touchStart',[contact(position.x,position.y)]);
        await page.waitForTimeout(110);
    };
    assert.ok(p.x<875&&p.y<495&&q.x<875);
    assert.equal(await page.evaluate(()=>navigator.maxTouchPoints)>0,true);

    await held(p);await touch('touchCancel',[]);
    let state=await read();
    assert.deepEqual(state.wire,[],'OS cancellation must not buy the pressed factory');
    assert.deepEqual(state.hits,[]);
    assert.ok(state.gestures.some((e:any)=>e.type==='mouseup'&&e.button===0&&e.cancelled));

    await page.touchscreen.tap(p.x,p.y);state=await read();
    assert.deepEqual(state.hits,['TESTPOWER']);
    assert.deepEqual(state.wire[0].bytes,[0,0,1,0,0,0,2,1,0]);
    assert.equal(state.queue[0].items[0].technoTypeName,'TESTPOWER');
    const originalWire=state.wire;

    // Begin on the existing cameo, let its left-down commit, then upgrade
    // to a pinch. Neither the cancelled left-up nor the right-up may click.
    await held({x:p.x,y:p.y-12});
    await touch('touchStart',near(12));
    await touch('touchMove',near(42));
    await end();
    state=await read();
    assert.deepEqual(state.wire,originalWire,'pinch must not append an item or pause the factory');
    assert.deepEqual(state.hits,['TESTPOWER']);
    assert.ok(state.gestures.some((e:any)=>e.type==='wheel'&&e.delta<0));

    // Explicit two-finger tap is still a deliberate right-click / pause.
    await touch('touchStart',near(8));await end(); state=await read();
    assert.deepEqual(state.hits,['TESTPOWER','TESTPOWER']);
    assert.deepEqual(state.wire[1].bytes,[0,2]);assert.equal(state.queue[0].status,2);

    // A pan that comes back to its origin cannot act on release, even if
    // the rendered frame has not yet processed the last movement.
    const pausedWire=state.wire;
    await touch('touchStart',near(8));await touch('touchMove',near(8).map(t=>({...t,x:t.x-30})));
    await touch('touchMove',near(8));await end();state=await read();
    assert.deepEqual(state.wire,pausedWire);assert.deepEqual(state.hits,['TESTPOWER','TESTPOWER']);
    assert.ok(state.gestures.some((e:any)=>e.type==='mouseup'&&e.button===2&&e.cancelled));

    // Recovery after a cancelled/pinch gesture is practical: another normal
    // touch builds the other type, not the last touched cameo.
    await page.touchscreen.tap(q.x,q.y);state=await read();
    assert.deepEqual(state.hits,['TESTPOWER','TESTPOWER','TESTBARR']);
    assert.deepEqual(state.wire[2].bytes,[1,0,2,0,0,0,2,1,0]);assert.equal(state.queue[1].items[0].technoTypeName,'TESTBARR');
    assert.equal(state.lock,false);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    console.log('PASS Chromium fractional-scale touch: cancel and pinch do not buy/pause; genuine tap builds, genuine two-finger tap pauses, out-and-back pan is not click; further touch builds correct queue.',JSON.stringify(state));
}finally{await browser?.close();server?.stop(true);await rm(out,{recursive:true,force:true});}
