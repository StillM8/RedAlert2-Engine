// Real campaign selection DOM -> GameScreen and authored condition masks ->
// actual binary save/cold restore -> score -> distinct next mission.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-difficulty-mask.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(x=>x.message).join("\n"));
const js=await built.outputs.find(x=>x.path.endsWith(".js"))!.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4494",failures:string[]=[];
try{
    for(const c of [{difficulty:"easy",mod:false,flags:[true,false,false]},{difficulty:"normal",mod:false,flags:[false,true,false]},
        {difficulty:"hard",mod:true,flags:[false,false,true]}]){
        const ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
        ctx.on("page",p=>p.on("pageerror",e=>errors.push(String(e))));
        await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push(u.origin);return r.abort();}
            return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><title>Campaign difficulty</title><script type="module" src="/bundle.js"></script>'});});
        await ctx.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
        try{
            const page=await ctx.newPage();await page.goto(origin);
            const catalog=await page.evaluate(mod=>(window as any).openDifficultyMenu(mod),c.mod);
            await page.locator("select").selectOption(c.difficulty);
            assert.equal(await page.locator("select").inputValue(),c.difficulty);
            await page.getByRole("button",{name:"GUI:StartGame",exact:true}).click();
            const saved=await page.evaluate(()=>(window as any).playSelectedDifficulty());await page.close();
            const cold=await ctx.newPage();await cold.goto(origin);
            const result=await cold.evaluate(mod=>(window as any).restoreDifficulty(mod),c.mod);
            await cold.getByRole("button",{name:"GUI:NextMission",exact:true}).click();
            const following=await cold.evaluate(()=>(window as any).continueDifficulty());
            console.log(JSON.stringify({c,catalog,saved,result,following}));
            assert.equal(catalog.catalog,c.mod?"Mod Relay":"Base Relay");assert.equal(catalog.winning,c.mod?"mod-catalog":"base-catalog");
            assert.equal(saved.tick,23);assert.equal(saved.selected,c.difficulty);assert.equal(saved.effective,c.difficulty);
            assert.deepEqual(saved.flags,c.flags);assert.deepEqual(result.restored,saved);assert.equal(result.victory,true);
            assert.deepEqual(result.finished.flags,c.flags);assert.deepEqual(following.flags,c.flags);
            assert.equal(following.map,"ridge.map");assert.equal(following.credits,17);
            assert.equal(following.tick,40);assert.equal(following.effective,c.difficulty);assert.deepEqual(errors,[]);
        }catch(e){failures.push(JSON.stringify(c)+": "+String(e));}
        finally{await ctx.close();}
    }
    assert.deepEqual(failures,[]);console.log("PASS campaign menu difficulty reaches actual authored flags, manual cold resume, and next mission",browser.version());
}finally{await browser.close();}
