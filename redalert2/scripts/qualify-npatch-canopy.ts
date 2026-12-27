import {chromium} from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-canopy.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-gpu-sandbox"]});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>{errors.push(e.message);console.error(e.stack);});
    page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external request");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("unexpected websocket");s.close();});await page.goto(origin);
    await page.waitForFunction(()=>typeof (window as any).mountCanopy==="function");
    const cases:Array<[any[],string|null,number]>=[
        [["extended-169","ParaDrop","PACKER",2],"FREIGHTCANOPY",2],
        [["extended-169","AmerParaDrop","PACKER",1],"FREIGHTCANOPY",1],
        [["extended-169","AmerParaDrop","MECHANIC",1],"FOOTCANOPY",1],
        [["none","AmerParaDrop","MECHANIC",1],"WRONGPARA",1],
        [["none","ParaDrop","PACKER",1],null,0],
        [["extended-169","AmerParaDrop","PACKER",1,""],null,1],
        [["extended-169","AmerParaDrop","MISSING",1],null,0],
    ];
    for(const [args,id,count] of cases){
        await page.evaluate(a=>(window as any).mountCanopy(a),args);
        await page.getByRole("button",{name:"Dispatch paradrop"}).click();
        const s=await page.evaluate(()=>(window as any).readCanopy());
        assert.deepEqual(errors,[]);assert.equal(s.state.launches,1);assert.equal(s.state.passengers.length,count);
        assert.ok(s.state.passengers.every((p:any)=>p.alt===0&&!p.fall));
        const active=s.observation.filter((p:any)=>p.fall),visible=active.flatMap((p:any)=>p.canopies);
        if(id){
            assert.equal(new Set(active.filter((p:any)=>p.canopies.length===1).map((p:any)=>p.id)).size,count);
            assert.ok(visible.length>1);assert.deepEqual([...new Set(visible.map((p:any)=>p.id))],[id]);
            assert.ok(visible.every((p:any)=>p.meshes>0&&p.geometryPoints>=4&&p.height>0));assert.ok(s.lookups.includes(id));
            const sampled=visible.filter((c:any)=>c.hues);assert.equal(sampled.length,count);
            const hue=id==="FOOTCANOPY"?0:id==="FREIGHTCANOPY"?1:2;
            for(const c of sampled){assert.ok(c.hues[hue]>0,JSON.stringify(c));assert.ok(c.hues.every((n:number,k:number)=>k===hue||n===0),JSON.stringify(c));}
            console.log("GPU canopy pixels",id,sampled.map((c:any)=>c.hues));
        }else assert.deepEqual(visible,[]);
        for(const p of s.state.passengers){const last=s.observation.filter((o:any)=>o.id===p.id).at(-1);assert.ok(last&&!last.fall&&!last.canopies.length);}
        console.log("PASS",args,id,count,active.length,visible.length);
    }
    await page.evaluate(()=>(window as any).disposeCanopy());
    console.log("PASS Chromium",browser.version(),"7 authored normal paradrops including live SHP canopy meshes and landing cleanup; no external requests or page errors");
}finally{await browser.close();}
