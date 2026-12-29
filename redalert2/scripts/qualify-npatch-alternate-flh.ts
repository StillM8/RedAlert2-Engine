import { chromium } from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-alternate-flh.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,
    args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-gpu-sandbox"]});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{
        const url=new URL(r.request().url());
        if(url.origin!==origin){errors.push("external");return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});
    });
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);
    await page.waitForFunction(()=>typeof(window as any).mountAlternateFlh==="function");
    const bases={primary:[64,48,28],elite:[78,-20,71],secondary:[-12,35,42]};
    const offsets=[[18,10,4],[45,-75,14],[-8,31,26],[30,-50,-10],[0,99,50]];
    function expected(o:any,slot:keyof typeof bases,ordinal:number,enabled:boolean,missing:boolean){
        const [f,l,h]=bases[slot];
        const offset=enabled&&(!missing||ordinal%5!==2)?offsets[ordinal%5]:[0,0,0];
        const F=f+offset[0],L=l*(enabled?1:ordinal%2?-1:1)+offset[1],H=h+offset[2];
        const angle=Math.floor(o.facing)*Math.PI/180;
        return [o.source[0]+L*Math.cos(angle)-F*Math.sin(angle),
            o.source[1]+H,o.source[2]-L*Math.sin(angle)-F*Math.cos(angle)];
    }
    const run=async(args:readonly any[])=>{
        const before=await page.evaluate(a=>(window as any).mountAlternateFlh(a),args);
        assert.equal(before.hp,10000);assert.deepEqual(before.origins,[]);
        if(args[2]==="aircraft"){
            await page.getByRole("button",{name:"Take off",exact:true}).click();
            assert.equal((await page.evaluate(()=>(window as any).readAlternateFlh())).air,true);
        }
        await page.getByRole("button",{name:"Attack target with burst",exact:true}).click();
        const after=await page.evaluate(()=>(window as any).readAlternateFlh());
        assert.equal(after.origins.length,9);assert.equal(after.shots.length,9);assert.equal(after.hp,9991);
        assert.equal(after.visuals.length,9);
        const burst=args[4]??8,enabled=args[0]==="extended-169"&&args[1]===true&&burst>1;
        for(let i=0;i<after.origins.length;i++){
            const o=after.origins[i],v=after.visuals[i];
            const want=expected(o,args[3]??"primary",i%burst,enabled,args[6]??false);
            assert.equal(v.id,o.id);
            o.origin.forEach((actual:number,axis:number)=>{
                assert.ok(Math.abs(actual-want[axis])<0.75,`actual FLH ${args}: ${i}/${axis}: ${actual} expected ${want[axis]}`);
                assert.ok(Math.abs(actual-v.start[axis])<0.002,"rendered mesh start does not match projectile");
                assert.ok(Math.abs(o.target[axis]-v.end[axis])<0.002,"rendered mesh end does not match target");
            });
            assert.ok(v.redPixels>40&&v.redNearStart>0&&v.redNearMid>0,
                "GPU pixels did not show red beam along its projected firing origin and path: "+JSON.stringify(v));
        }
        return after;
    };
    const n=await run(["extended-169",true]);
    assert.deepEqual(n.origins[0].origin,n.origins[5].origin);
    assert.deepEqual(n.origins[0].origin,n.origins[8].origin);
    assert.equal(new Set(n.visuals.slice(0,5).map((v:any)=>v.startPixel.join(","))).size,5);
    console.log("PASS five authored origins and wrap/reset in actual laser mesh and WebGL pixels",
        JSON.stringify(n.visuals.map((v:any)=>({start:v.start,pixel:v.startPixel,red:v.redPixels,nearStart:v.redNearStart}))));
    for(const args of [["none",true],["extended-169",false],["extended-169",undefined],
        ["extended-169",true,"vehicle","primary",1],["extended-169",true,"vehicle","primary",8,true,true],
        ["extended-169",true,"vehicle","primary",8,true,"non-finite"],
        ["extended-169",true,"vehicle","secondary"],["extended-169",true,"vehicle","elite"],
        ["extended-169",true,"vehicle","primary",8,false,false,true],
        ["extended-169",true,"infantry"],["extended-169",true,"building"],["extended-169",true,"aircraft"]] as const){
        const state=await run(args);
        console.log("PASS actual authored shots and render controls",JSON.stringify({args,weapon:state.origins[0].weapon,
            first:state.visuals[0].start,last:state.visuals[8].start,red:state.visuals[8].redPixels,hp:state.hp}));
    }
    await page.evaluate(()=>(window as any).shutdownAlternateFlh());
    assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"13 matches, 117 live emitted laser meshes and GPU readbacks; zero page/console errors or external requests.");
}finally{await browser.close();}
