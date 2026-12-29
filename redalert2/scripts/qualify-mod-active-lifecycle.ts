import assert from "node:assert/strict";
import {chromium} from "playwright";
import {fileURLToPath} from "node:url";
const here=(relative:string)=>fileURLToPath(new URL(relative,import.meta.url));
const build=await Bun.build({entrypoints:[here("fixtures/mod-active-lifecycle.browser.ts")],target:"browser",format:"esm",
    define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!build.success)throw Error(build.logs.join("\n"));
const js=await build.outputs[0].text(),origin="http://127.0.0.1:19878";
const html='<!doctype html><div id="actions"></div><div id="list"></div><script type="module" src="/fixture.js"></script>';
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try{
    const context=await browser.newContext({serviceWorkers:"block",viewport:{width:800,height:600}});
    const external:string[]=[],errors:string[]=[];
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());
        if(u.origin!==origin){external.push(u.href);return r.abort();}
        if(u.pathname==="/fixture.js")return r.fulfill({contentType:"text/javascript",body:js});
        if(u.pathname==="/7zz.wasm")return r.fulfill({contentType:"application/wasm",path:here("../public/7zz.wasm")});
        if(u.pathname==="/config.ini")return r.fulfill({status:404,body:""});
        if(u.pathname==="/")return r.fulfill({contentType:"text/html",body:html});
        external.push(u.href);return r.abort();
    });
    await context.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});
    const page=await context.newPage();page.setDefaultTimeout(15000);page.on("pageerror",e=>errors.push(e.message));
    const ready=async()=>{await page.waitForFunction(()=>!!(window as any).lifecycleReady);assert.equal(await page.locator("body").getAttribute("data-error"),null);};
    const state=()=>page.evaluate(()=>(window as any).lifecycleState());
    const settings=["fixture-options","fixture-mixer","fixture-country","Fixture commander"];
    const assertMounted=async(id:string,profile:string,owner:string,installed:string[])=>{
        const s=await state();assert.equal(s.selected,id);assert.equal(s.active,id.startsWith("mod:")?id.slice(4):null);
        assert.equal(s.profile,profile);assert.equal(s.marker,"[General]\nOwner="+owner);
        assert.deepEqual(s.installed,installed);assert.deepEqual(s.settings,settings);assert.deepEqual(s.errors,[]);
        console.log("MOUNT "+JSON.stringify(s));
    };
    const row=(name:string)=>page.locator(".mod-name").filter({hasText:name});
    const button=(label:string)=>page.getByRole("button",{name:label,exact:true});
    const select=async(name:string)=>{await row(name).click();await page.waitForTimeout(40);};
    const importOne=async(id:"a"|"b",version="1")=>{
        await page.evaluate(([id,v])=>(window as any).prepareImport(id,v),[id,version]);
        await button("GUI:ImportMod").click();
        await page.waitForFunction(()=>document.body.dataset.completed==="GUI:ImportMod"||document.body.dataset.error);
        assert.equal(await page.locator("body").getAttribute("data-error"),null);
        await row("Lifecycle "+id.toUpperCase()).waitFor();
    };
    const navigate=async(label:string,id:string)=>{await Promise.all([page.waitForURL(u=>u.searchParams.get("content")===id),button(label).click()]);await ready();};
    await page.goto(origin);await ready();await assertMounted("builtin:yr","yr","BASE",[]);
    await importOne("a");await importOne("b");
    await select("Lifecycle A");await navigate("GUI:LoadMod","mod:lifecycle-a");
    await assertMounted("mod:lifecycle-a","yr","A1",["lifecycle-a","lifecycle-b"]);
    assert.equal(await row("Lifecycle A").textContent(),"✔ Lifecycle A");

    // The actual inactive deletion reloads entirely new Mod instances. A
    // previously mounted row must remain canonical, visibly active, and
    // protected; fail early here on the original buggy source, before ever
    // attempting its unsafe active-uninstall callback.
    await select("Lifecycle B");await button("GUI:UninstallMod").click();
    await page.waitForFunction(()=>document.body.dataset.completed==="GUI:UninstallMod");
    await row("Lifecycle B").waitFor({state:"detached"});
    await assertMounted("mod:lifecycle-a","yr","A1",["lifecycle-a"]);
    assert.equal(await row("Lifecycle A").textContent(),"✔ Lifecycle A");
    await select("Lifecycle A");
    assert.equal(await button("GUI:UninstallMod").isDisabled(),true);
    assert.equal(await button("GUI:UnloadMod").count(),1);
    await page.waitForSelector(".mod-details");
    assert.ok((await page.locator(".mod-details").textContent())!.includes("GUI:ModLoaded"));
    let before=await state();await page.evaluate(()=>(window as any).invokeAction("GUI:UninstallMod"));
    assert.equal((await state()).confirmations,before.confirmations);
    await assertMounted("mod:lifecycle-a","yr","A1",["lifecycle-a"]);

    // A callback retained from a stale row (and an in-flight confirmed
    // callback whose selection changed) cannot delete any other package.
    await importOne("b");await select("Lifecycle B");
    await page.evaluate(()=>(window as any).captureAction("GUI:UninstallMod"));
    await select("Lifecycle A");before=await state();
    await page.evaluate(()=>(window as any).invokeCaptured());
    assert.equal((await state()).confirmations,before.confirmations);
    await assertMounted("mod:lifecycle-a","yr","A1",["lifecycle-a","lifecycle-b"]);
    await select("Lifecycle B");
    await page.evaluate(()=>{(window as any).startDeferredConfirm();void (window as any).invokeAction("GUI:UninstallMod");});
    await page.waitForFunction(()=>(window as any).hasDeferredConfirm());
    await select("Lifecycle A");await page.evaluate(()=>(window as any).approveDeferred());await page.waitForTimeout(50);
    await assertMounted("mod:lifecycle-a","yr","A1",["lifecycle-a","lifecycle-b"]);
    await select("Yuri's Revenge");before=await state();
    assert.equal(await button("GUI:UninstallMod").isDisabled(),true);
    await page.evaluate(()=>(window as any).invokeAction("GUI:UninstallMod"));
    assert.equal((await state()).confirmations,before.confirmations);
    await button("GUI:BrowseMod").click();
    assert.equal(await page.locator("body").getAttribute("data-browse"),"mods");

    // Same package-ID overwrite uses the actual importer/refresh from the
    // update workflow. The mounted resource remains the old snapshot until
    // a real content switch/reload, and the active row/action remain stable.
    await page.evaluate(()=>(window as any).overwriteActive());
    await row("Lifecycle A").waitFor();
    assert.equal(await row("Lifecycle A").textContent(),"✔ Lifecycle A");
    assert.equal(await button("GUI:UnloadMod").count(),1);
    assert.equal(await button("GUI:UninstallMod").isDisabled(),true);
    await assertMounted("mod:lifecycle-a","yr","A1",["lifecycle-a","lifecycle-b"]);
    await navigate("GUI:UnloadMod","builtin:yr");
    await assertMounted("builtin:yr","yr","BASE",["lifecycle-a","lifecycle-b"]);
    assert.equal((await state()).persisted,"builtin:yr");
    await select("Lifecycle B");await navigate("GUI:LoadMod","mod:lifecycle-b");
    await assertMounted("mod:lifecycle-b","ra2","B1",["lifecycle-a","lifecycle-b"]);
    await navigate("GUI:UnloadMod","builtin:ra2");
    await assertMounted("builtin:ra2","ra2","BASE",["lifecycle-a","lifecycle-b"]);
    await select("Lifecycle A");await navigate("GUI:LoadMod","mod:lifecycle-a");
    await assertMounted("mod:lifecycle-a","yr","A2",["lifecycle-a","lifecycle-b"]);
    assert.equal((await state()).persisted,"mod:lifecycle-a");
    assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
    console.log("PASS actual OPFS imported package lifecycle, stable mounted ID, guarded uninstall/overwrite, profile reloads and preferences");
}finally{await browser.close();}
