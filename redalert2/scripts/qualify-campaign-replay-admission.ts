import {chromium} from "playwright";
import assert from "node:assert/strict";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-replay-admission.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=built.outputs.find(x=>x.path.endsWith(".js"));assert(js);
const bundle=await js.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[],blocked:string[]=[];
    const origin="http://127.0.0.1:4432";
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){blocked.push(u.origin);return r.abort();}
        if(u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:bundle});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Campaign replay admission</title><script type="module" src="/bundle.js"></script>'});
    });
    await context.routeWebSocket("**/*",r=>{blocked.push(r.url());r.close();});
    for(const include of [false,true]){
        const p=await context.newPage();p.on("pageerror",e=>errors.push(String(e)));
        await p.goto(origin);await p.waitForFunction(()=>typeof(window as any).runAdmission==="function");
        const r=await p.evaluate(include=>(window as any).runAdmission(include),include);
        console.log(JSON.stringify(r,null,2));
        assert.equal(r.recordedRaw,r.actualCrc,"GameScreen records actual raw map CRC");
        assert.equal(r.recordedEffective,r.effectiveCrc);
        assert.equal(r.headerOpts,r.actualCrc);
        assert.equal(!!r.effectiveCrc,include,"include path exercised");
        assert.deepEqual(r.errors,[]);
        assert.equal(r.admissions.length,2);assert.equal(r.admissions[1].slot,null);assert.equal(r.admissions[1].solo,true);
        const compare=(viewer:any,live:any)=>{assert.equal(viewer.local,null);assert.deepEqual({...viewer,local:live.local},live);};
        assert.equal(r.viewer.rows.length,6);
        r.rows.forEach((live:any,i:number)=>compare(r.viewer.rows[i],live));
        compare(r.viewer.final,r.rows.at(-1));
        assert.equal(r.viewer.finished,true);
        const selected=r.rows[0].units.filter((u:any)=>[2,3].includes(u[1])).map((u:any)=>u[0]);
        assert.deepEqual(r.viewer.events,selected.map((id:number)=>[3,id,0]));
        assert.deepEqual(r.records,selected.map((id:number)=>{
            const raw=new Uint8Array(4);new DataView(raw.buffer).setUint32(0,id,true);return [3,0,16,[...raw]];
        }));
        assert.deepEqual(r.rows[1].flags,[true,true,false]);assert.deepEqual(r.rows[2].flags,[true,true,true]);
        assert.deepEqual(r.rows.at(-1).units.map((u:any)=>u[2]),[0,0,1,2]);
        for(const k of ["alteredRaw","emptyViewer",...(include?["alteredInclude"]:[])]){
            assert.equal(r.rejects[k].admitted,0);assert.equal(r.rejects[k].errors.length,1);
        }
        for(const k of ["newMismatch","resumeMismatch",...(include?["resumeIncludeMismatch"]:[])]){
            assert.equal(r.rejects[k].admitted,false);assert.equal(r.rejects[k].errors.length,1);
        }
        if(!include){
            for(const [k,digest] of [["legacyResume",""],["legacyAbsentResume",undefined]] as const){
                assert.equal(r.rejects[k].admitted,true);assert.equal(r.rejects[k].raw,digest);
                assert.deepEqual(r.rejects[k].errors,[]);assert.deepEqual(r.rejects[k].world,r.rows.at(-1));
            }
        }
        assert.deepEqual(r.matchingResume,{errors:[],admitted:true,raw:r.actualCrc,world:r.rows.at(-1)});
        if(!include){
            assert.deepEqual(r.outsideScope.networkMarked,{raw:"",actualRaw:r.actualCrc,offlineSkirmishMarker:null,
                networkMarked:true,authoredCampaign:true,singlePlayer:true});
            const skirmish=r.outsideScope.skirmish;
            assert.ok(skirmish.actualRaw);
            assert.notEqual(skirmish.actualRaw,r.actualCrc);
            assert.deepEqual(skirmish,{raw:skirmish.actualRaw,actualRaw:skirmish.actualRaw,offlineSkirmishMarker:"prepared-v1",
                networkMarked:false,authoredCampaign:false,singlePlayer:true});
        }
        await p.close();
    }
    assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
    console.log("PASS stock and included raw CRC recording, real ReplayScreen observer admission and fail-closed changed/missing identity controls",browser.version());
}finally{await browser.close();}
