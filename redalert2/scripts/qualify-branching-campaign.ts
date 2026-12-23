// Authored, asset-free Chromium acceptance. Use a running loopback Vite server.
// RA2_HTTP=1 bun run dev --host 127.0.0.1
// RA2_PLAYTEST_URL=http://127.0.0.1:4000 bun scripts/qualify-branching-campaign.ts
// Optional RA2_CHROMIUM. Uses real game selection, scripted victory, GameScreen save,
// binary Replay, OPFS storage, solo resume and ScoreScreen Next Mission. The small
// control strip supplies input without rendering proprietary Westwood scenery.
import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";

const url = new URL(process.env.RA2_PLAYTEST_URL ?? "http://127.0.0.1:4000");
if (!["http:", "https:"].includes(url.protocol) || !["127.0.0.1","localhost","[::1]"].includes(url.hostname))
    throw new Error("The campaign gate requires a loopback Vite server");
const browser = await chromium.launch({executablePath:process.env.RA2_CHROMIUM || undefined});
const evidence: unknown[] = [];
try {
    const context = await browser.newContext({serviceWorkers:"block", ignoreHTTPSErrors:true});
    const blocked: string[] = [];
    await context.route("**/*", route => {
        const u = new URL(route.request().url());
        if (u.origin !== url.origin) { blocked.push(u.origin); return route.abort(); }
        if (u.pathname === "/__branching_campaign") return route.fulfill({contentType:"text/html",
            body:"<!doctype html><title>Relay beacon | Campaign acceptance</title><h1>Relay beacon</h1><p>Select a courier to start the four-second beacon.</p><main></main><nav></nav><output></output>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        if (new URL(socket.url()).host !== url.host) { blocked.push(socket.url()); socket.close(); }
        else socket.connectToServer();
    });
    const pageErrors:string[] = [];
    async function mount(page: Page) {
        page.on("pageerror", e => pageErrors.push(e.message));
        await page.goto(url.origin+"/__branching_campaign");
        await page.evaluate(async () => {
            const load = (path:string) => import(path);
            const w:any = window;
            (await load("/@react-refresh")).injectIntoGlobalHook(window);
            Object.assign(w, {$RefreshReg$:()=>{}, $RefreshSig$:()=>(x:unknown)=>x});
            await load("/src/setupThreeGlobal.ts");
            const [{startBranchingCampaign, campaignCatalog},{Replay},{GameScreen},{ScoreScreen},{createCampaignLaunch}] = await Promise.all([
                load("/src/test/helpers/BranchingCampaign.ts"), load("/src/network/gamestate/Replay.ts"),
                load("/src/gui/screen/game/GameScreen.ts"), load("/src/gui/screen/mainMenu/score/ScoreScreen.ts"),
                load("/src/campaign/CampaignSession.ts"),
            ]);
            const launch = createCampaignLaunch(campaignCatalog.campaigns[0], {difficulty:"hard"});
            const dir = await navigator.storage.getDirectory();
            let m = startBranchingCampaign();
            const main = document.querySelector("main")!, nav = document.querySelector("nav")!;
            const output = document.querySelector("output")!;
            const draw = () => output.value = JSON.stringify(m.status());
            function button(parent:Element, text:string, fn:()=>void|Promise<void>) {
                const b = document.createElement("button"); b.textContent=text; b.onclick=async()=>{
                    await fn(); draw(); }; parent.append(b);
            }
            button(main,"Ridge courier",()=>m.select("primary"));
            button(main,"River courier",()=>m.select("alternate"));
            button(main,"Save mission",async()=>{
                const screen:any = Object.create(GameScreen.prototype);
                Object.assign(screen, {isSinglePlayer:true, replay:m.replay, replayManager:{
                    async saveReplay(save:any) {
                        const file=await dir.getFileHandle("beacon.ra2r",{create:true});
                        const writer=await file.createWritable(); const data=save.serialize();
                        await writer.write(data); await writer.close();
                        w.saved = {tick:save.finishedTick, bytes:atob(data).length, world:!!save.worldState, extension:!!save.extensionState};
                    },
                }});
                await screen.saveGame(m.game);
            });
            button(main,"Load mission",async()=>{
                const file=await (await dir.getFileHandle("beacon.ra2r")).getFile();
                const replay = new Replay(); replay.unserialize(await file.text());
                m.dispose(); m=startBranchingCampaign(replay); m.step(replay.finishedTick);
                w.loaded = replay.finishedTick;
            });
            button(main,"Mission results",async()=>{
                if (!m.status().victory) throw Error("Score requires a real scripted victory");
                const score = new ScoreScreen({get:(k:string)=>k},{render:()=>[{}]},undefined,undefined,
                    {goToScreen:(_screen:unknown,params:any)=>w.continuation = {file:params.campaignLaunch?.mapFile, difficulty:params.campaignLaunch?.difficulty}},
                    {catalog:campaignCatalog});
                score.setController({toggleMainVideo(){}, setMainComponent(){}, showSidebarButtons(){}, hideSidebarButtons(){},
                    setSidebarButtons(buttons:any[]) { nav.replaceChildren(); for (const b of buttons) button(nav,b.label,b.onClick); }});
                await score.onEnter({game:m.game,localPlayer:m.local,singlePlayer:true,tournament:false,
                    returnTo:{screenType:"Home"},campaignLaunch:launch,result:m.game.campaignResult});
            });
            w.step = (n:number)=>{ m.step(n); draw(); return m.status(); };
            draw();
        });
    }
    for (const [selection,file] of [["Ridge courier","ridge.map"],["River courier","river.map"]]) {
        const p=await context.newPage(); await mount(p);
        await p.evaluate(()=>(window as any).step(23));
        await p.getByRole("button",{name:selection}).click();
        const mid=await p.evaluate(()=>(window as any).step(20));
        assert.equal(mid.armed,true); assert.equal(mid.alternate,file==="river.map");
        await p.getByRole("button",{name:"Save mission"}).click();
        await p.waitForFunction(()=>(window as any).saved);
        const saved=await p.evaluate(()=>(window as any).saved);
        assert.equal(saved.tick,43); assert.ok(saved.bytes>0 && saved.world && saved.extension);
        const cold=await context.newPage(); await mount(cold);
        await cold.getByRole("button",{name:"Load mission"}).click();
        await cold.waitForFunction(()=>(window as any).loaded===43);
        assert.deepEqual(await cold.evaluate(()=>(window as any).step(0)),mid);
        const trajectory=(page:Page)=>page.evaluate(()=>Array.from({length:41},()=>(window as any).step(1)));
        const uninterrupted=await trajectory(p), resumed=await trajectory(cold);
        assert.deepEqual(resumed,uninterrupted);
        assert.deepEqual(resumed.at(-1),{tick:84,armed:false,alternate:file==="river.map",ended:true,victory:true,next:file});
        for (const stream of [p,cold]) {
            await stream.getByRole("button",{name:"Mission results"}).click();
            await stream.getByRole("button",{name:"GUI:NextMission"}).click();
            assert.deepEqual(await stream.evaluate(()=>(window as any).continuation),{file,difficulty:"hard"});
        }
        evidence.push({selection,file,...saved,victoryTick:84,matchingRemainingTicks:41,scoreContinues:true});
        await p.close(); await cold.close();
    }
    assert.deepEqual(pageErrors,[]); assert.deepEqual(blocked,[]);
    console.log(JSON.stringify({test:"authored branching campaign",routes:evidence,externalRequests:blocked.length,pageErrors:pageErrors.length},null,2));
} finally { await browser.close(); }
