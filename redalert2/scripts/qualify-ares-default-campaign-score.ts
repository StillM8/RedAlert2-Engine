import {chromium} from "playwright";
import assert from "node:assert/strict";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-campaign-score-background.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=built.outputs.find(x=>x.path.endsWith(".js"));assert(js);
const bundle=await js.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--enable-unsafe-swiftshader"]});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[],blocked:string[]=[],origin="http://127.0.0.1:4451";
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){blocked.push(u.href);return r.abort();}
        if(u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:bundle});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Campaign default score art</title><script type="module" src="/bundle.js"></script>'});
    });
    await context.routeWebSocket("**/*",r=>{blocked.push(r.url());r.close();});
    const A="ascrbkmd.shp",AP="ascore.pal",M="authored-match.shp",MP="authored-score.pal",C="authored-mission.shp";
    const cases=[
        ["campaign","allied","defaults",A,AP,"mission"],
        ["campaign","soviet","defaults","sscrbkmd.shp","sscore.pal","fallback"],
        ["campaign","other","defaults","sycrbkmd.shp","yscore.pal","wrong"],
        ["campaign","allied","palette-only",A,"authored-campaign.pal","customMission"],
        ["campaign","allied","palette-only-missing",M,MP,"match"],
        ["campaign","allied","palette-only-no-image",M,MP,"match"],
        ["campaign","allied","default-image-missing",M,MP,"match"],
        ["campaign","allied","default-palette-missing",M,MP,"match"],
        ["campaign","allied","explicit-image-only",C,AP,"mission"],
        ["campaign","allied","explicit-image-only-no-default",C,MP,"wrong"],
        ["campaign","allied","explicit-image-missing",M,MP,"match"],
        ["campaign","allied","no-pair",null,null,null],
        ["stock","allied","defaults",M,MP,"match"],
        ["lan","allied","defaults",M,MP,"match"],
    ];
    const failures:string[]=[];
    for(const [kind,side,mode,image,palette,color] of cases){
        const p=await context.newPage();p.on("pageerror",e=>errors.push(String(e)));
        await p.goto(origin);await p.waitForFunction(()=>typeof(window as any).runCampaignDefaultScoreBackground==="function");
        try{
            const r=await p.evaluate(([k,s,m])=>(window as any).runCampaignDefaultScoreBackground(k,s,m),[kind,side,mode]);
            console.log(JSON.stringify({expected:{image,palette,color},...r}));
            assert.equal(r.selected?.image??null,image);assert.equal(r.selected?.palette??null,palette);
            for(const k of ["match","mission","fallback","wrong","customMission"])assert.equal(r.pixels.count[k],color===k?24*16:0);
            assert.equal(r.pixels.error,0);assert.equal(r.text,"Victory!");assert.equal(r.gameCampaign,kind==="campaign");
            assert.equal(r.actualMetadata.side,side==="allied"?"GDI":side==="soviet"?"Nod":"FourthSide");
            assert.equal(r.actualMetadata.order,side==="allied"?0:side==="soviet"?1:3);
            if(kind==="campaign"){
                assert.deepEqual(r.buttons,["GUI:NextMission"]);assert.equal(r.rootDestination.map,"river.map");
            }else{
                assert.deepEqual(r.buttons,["GUI:Continue"]);assert.deepEqual(r.menuDestination,{screen:1,params:{}});
            }
            assert.equal(r.reports,kind==="lan"?1:0);assert.equal(r.left,kind==="lan"?1:0);
        }catch(e){failures.push(kind+"/"+side+"/"+mode+": "+String(e));console.log(JSON.stringify({kind,side,mode,error:String(e)}));}
        await p.close();
    }
    assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);assert.deepEqual(failures,[]);
    console.log("PASS documented campaign default score artwork",browser.version());
}finally{await browser.close();}
