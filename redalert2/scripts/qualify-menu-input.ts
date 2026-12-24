// No retail assets: test the real HomeScreen menu model, MenuButton DOM, and
// route requests using a recording controller. This is NOT a playable match.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const url = new URL(process.env.RA2_PLAYTEST_URL ?? "http://127.0.0.1:4000");
if (!["127.0.0.1","[::1]","localhost"].includes(url.hostname) || !["http:","https:"].includes(url.protocol))
    throw new Error("Use a loopback Vite dev server");
const browser = await chromium.launch({executablePath:process.env.RA2_CHROMIUM || undefined});
try {
    const context = await browser.newContext({serviceWorkers:"block",ignoreHTTPSErrors:true,viewport:{width:1024,height:768}});
    const external: string[] = [];
    await context.route("**/*", route => {
        const req = new URL(route.request().url());
        if (req.origin !== url.origin) {external.push(req.origin); return route.abort();}
        if (req.pathname === "/__menu_input_qualification") return route.fulfill({contentType:"text/html",body:
            '<!doctype html><link rel="stylesheet" href="/css/main-legacy.css"><main id="ra2web-root"><nav></nav><output></output></main>'});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        const req = new URL(socket.url());
        if (req.host === url.host && req.protocol === (url.protocol === "https:" ? "wss:" : "ws:")) socket.connectToServer();
        else {external.push(req.origin); socket.close();}
    });
    const p = await context.newPage(), errors: string[] = [];
    let pageErrorCount = 0;
    p.on("pageerror", e => {
        ++pageErrorCount;
        if (errors.length < 3) errors.push(e.stack || e.message);
    });
    await p.goto(url.origin + "/__menu_input_qualification");
    await p.evaluate(async () => {
        const load = (name: string) => import(name);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window, { $RefreshReg$: () => {}, $RefreshSig$: () => (x: unknown) => x });
        const [{HomeScreen},{MenuButton},{HtmlReactElement},{MainMenuScreenType}] = await Promise.all([
            load("/src/gui/screen/mainMenu/main/HomeScreen.ts"), load("/src/gui/component/MenuButton.tsx"),
            load("/src/gui/HtmlReactElement.ts"), load("/src/gui/screen/ScreenType.ts")]);
        const root = document.querySelector<HTMLElement>("main")!, nav = document.querySelector("nav")!;
        root.style.cssText = "width:300px;height:550px";
        const strings = { get: (id:string) => ({"GUI:Fullscreen":"Fullscreen","GUI:Options":"Options","GUI:Campaign":"Campaign","GUI:Mods":"Mods"} as Record<string,string>)[id] ?? "" };
        const home = new HomeScreen(strings, {}, "qualification", true, false, {isAvailable:()=>false});
        const write = (type:number) => { document.querySelector("output")!.textContent = MainMenuScreenType[type]; };
        home.setController({ goToScreen:write, pushScreen:write, showSidebarButtons(){}, toggleMainVideo(){}, showVersion(){},
            setSidebarButtons(buttons:{label:string;disabled?:boolean;onClick:()=>void}[]){
                buttons.forEach((button,index)=>{
                    const node=HtmlReactElement.factory(MenuButton,{buttonConfig:button,box:{x:0,y:0,width:220,height:32},onClick:button.onClick});
                    node.setPosition(0,index*36); node.setSize(220,32); node.render(); nav.appendChild(node.getElement());
                });
            }});
        home.onEnter();
    });
    const skirmish = p.getByRole("button",{name:"Skirmish",exact:true}); await skirmish.waitFor();
    await p.keyboard.press("Tab");
    assert.equal(await p.evaluate(() => document.activeElement?.textContent), "Skirmish");
    await p.keyboard.press("Enter");
    await p.waitForFunction(()=>document.querySelector("output")?.textContent==="Skirmish");
    await p.keyboard.press("Tab"); await p.keyboard.press("Space");
    await p.waitForFunction(()=>document.querySelector("output")?.textContent==="CampaignSelection");
    await p.getByRole("button",{name:"Load Game",exact:true}).click();
    await p.waitForFunction(()=>document.querySelector("output")?.textContent==="LoadGame");
    await p.getByRole("button",{name:"Options",exact:true}).click();
    await p.waitForFunction(()=>document.querySelector("output")?.textContent==="Options");
    assert.equal(await p.getByRole("button",{name:"Fullscreen",exact:true}).isDisabled(),true);
    assert.equal(pageErrorCount, 0, errors.join("\n")); assert.deepEqual(external,[]);
    console.log("OK HomeScreen + real sidebar buttons: Tab/Enter → Skirmish, Tab/Space → Campaign, mouse → Load Game / Options, unavailable Fullscreen disabled. No retail scene loaded.");
} finally { await browser.close(); }
