import {chromium} from "playwright";
import assert from "node:assert/strict";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-campaign-score-background.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=built.outputs.find(x=>x.path.endsWith(".js"));assert(js);
const bundle=await js.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--enable-unsafe-swiftshader"]});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[],blocked:string[]=[],origin="http://127.0.0.1:4447";
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){blocked.push(u.href);return r.abort();}
        if(u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:bundle});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Score background isolation</title><script type="module" src="/bundle.js"></script>'});
    });
    await context.routeWebSocket("**/*",r=>{blocked.push(r.url());r.close();});
    const cases=[["stock","all","match"],["lan","all","match"],["campaign","all","mission"],
        ["campaign","no-mission","match"],["stock","no-match","fallback"],["stock","fallback","fallback"],["stock","none",null],
        ["campaign","no-palette","fallback"],["campaign","mission-only",null],["stock","no-palette","fallback"],
        ["campaign","all","mission","distinct"],["campaign","no-palette","mission","distinct"],
        ["campaign","all","match","missing"],["campaign","no-palette","fallback","missing"],
        ["campaign","mission-only",null,"missing"],["campaign","no-mission","match","distinct"],
        ["stock","all","match","distinct"],["lan","all","match","distinct"]];
    const failures:string[]=[];
    for(const [kind,mode,expected,choice="legacy"] of cases){
        const p=await context.newPage();p.on("pageerror",e=>errors.push(String(e)));
        await p.goto(origin);await p.waitForFunction(()=>typeof(window as any).runCampaignScoreBackground==="function");
        try{
            const r=await p.evaluate(([k,m,p])=>(window as any).runCampaignScoreBackground(k,m,p),[kind,mode,choice]);
            console.log(JSON.stringify({expected,...r}));
            const names:any={match:"authored-match.shp",mission:"authored-mission.shp",fallback:"mpascrnl.shp"};
            assert.equal(r.selected?.image??null,expected?names[expected]:null);
            assert.equal(r.selected?.palette??null,expected==="fallback"?"mpascrn.pal":expected==="mission"&&choice==="distinct"?"authored-campaign.pal":expected?"authored-score.pal":null);
            for(const k of ["match","mission","fallback","wrong"])assert.equal(r.pixels.count[k],expected===k?24*16:0);
            assert.equal(r.pixels.error,0);assert.equal(r.gameCampaign,kind==="campaign");assert.equal(r.text,"Victory!");
            if(kind==="campaign"){
                assert.deepEqual(r.buttons,["GUI:NextMission"]);assert.equal(r.rootDestination.map,"river.map");assert.equal(r.menuDestination,null);
            }else{
                assert.deepEqual(r.buttons,["GUI:Continue"]);assert.deepEqual(r.menuDestination,{screen:1,params:{}});assert.equal(r.rootDestination,null);
            }
            if(kind==="stock")assert.equal(r.roster,"1/1");
            if(kind==="lan")assert.equal(r.roster,"2/0");
            assert.equal(r.actualMetadata.palette,choice==="legacy"?null:"authored-campaign.pal");
            assert.equal(r.left,kind==="lan"?1:0);assert.equal(r.reports,kind==="lan"?1:0);
        }catch(e){failures.push(kind+"/"+mode+"/"+choice+": "+String(e));console.log(JSON.stringify({kind,mode,choice,error:String(e)}));}
        await p.close();
    }
    assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);assert.deepEqual(failures,[]);
    console.log("PASS actual score screen campaign-only background and pixel isolation",browser.version());
}finally{await browser.close();}
