/**
 * Play a match in a browser against a served game installation, and report
 * what happened.
 *
 * The installation is served over HTTP, because a browser cannot store a
 * whole Red Alert 2 or Yuri's Revenge installation locally. The playtest
 * starts a skirmish through the menu router, because the menu entries are
 * drawn into the canvas and cannot be clicked by their text.
 *
 * What it reports is what matters: the tick counter has to advance, the
 * state fingerprint has to change across observations, and the built-in opponent has
 * to build a base and field an army. A screen that renders is not enough.
 *
 * Run from the redalert2 directory:
 *
 *   PLAYTEST_URL="http://127.0.0.1:4000/" bun scripts/playtest-match.ts
 */
import { chromium } from "@playwright/test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { configureRetailCoreEconomyLobby,playRetailCoreEconomy } from "./playtest-core-economy";
import { configureMentalOmegaUnitsLobby, playMentalOmegaUnits, mentalOmegaUnitsScenario } from "./playtest-mo-units";
import { prepareOwnedViewportPointer,observeInitialOwnedViewport } from "./playtest-owned-camera";
import { verifyMentalOmegaCampaign } from "./playtest-mental-omega";
import { verifyRetailCampaign } from "./playtest-campaign";
import { startRetailSource, type RetailProfile } from "./playtest-retail-source";
import { verifySaveResumeAndOutcome } from "./playtest-save-outcome";
import { installReferenceMod, verifyRestoredReference, verifyReferenceInMatch, type Baseline } from "./playtest-reference-mod";
import { EngineType } from "../src/engine/EngineType";
import { ObjectType } from "../src/engine/type/ObjectType";
import { configureOwnedNavalLobby,playOwnedNaval } from "./playtest-owned-naval";
import { assessSkirmish, type SkirmishSample } from "./skirmish-evidence";

const gameUrl = process.env.PLAYTEST_URL ?? "http://127.0.0.1:4000/";
function parseRetailProfile(value:string):RetailProfile {
    if (value !== "ra2" && value !== "yr" && value !== "mo-3.3.6")
        throw new Error("PLAYTEST_RETAIL_PROFILE must be ra2, yr or mo-3.3.6.");
    return value;
}
const retailProfile = parseRetailProfile(process.env.PLAYTEST_RETAIL_PROFILE ?? "ra2");
if (process.env.PLAYTEST_RETAIL_PROFILE && !process.env.PLAYTEST_RETAIL_DIR) throw new Error("An explicit profile requires PLAYTEST_RETAIL_DIR.");
const saveProduction = process.env.PLAYTEST_SAVE_PRODUCTION === "1";
const saveOutcome = process.env.PLAYTEST_SAVE_OUTCOME === "1" || saveProduction;
if (saveOutcome && !process.env.PLAYTEST_RETAIL_DIR) throw new Error("Save/outcome qualification requires an explicitly owned retail source.");
const referenceMod = process.env.PLAYTEST_MOD_FIXTURE === "1";
if (referenceMod && (!process.env.PLAYTEST_RETAIL_DIR || retailProfile === "mo-3.3.6")) throw new Error("PLAYTEST_MOD_FIXTURE requires an explicit owned RA2 or YR installation, not a mod install.");
if (referenceMod && saveOutcome) throw new Error("Run the artwork/AI and save/outcome gates separately.");
const campaign = process.env.PLAYTEST_CAMPAIGN === "1";
const coreEconomy = process.env.PLAYTEST_CORE_ECONOMY === "1";
if(process.env.PLAYTEST_CORE_POWER_HEALTH==="1"&&(!coreEconomy||retailProfile!=="ra2"))
    throw Error("Actual stock power/health qualification requires the separate owned RA2 core economy gate.");
const ownedNaval = process.env.PLAYTEST_OWNED_NAVAL === "1";
const ownedHostile = process.env.PLAYTEST_OWNED_HOSTILE === "1";
const ownedHostileNavalOnly = process.env.PLAYTEST_OWNED_HOSTILE_NAVAL_ONLY === "1";
if(ownedHostileNavalOnly&&!ownedHostile)throw Error("Targeted hostile naval-only requires the separate owned stock hostile gate.");
if(ownedHostile&&(!ownedNaval||retailProfile!=="ra2"))throw Error("Hostile coastal qualification requires its separate owned stock RA2 naval gate.");
const noAudio = coreEconomy || ownedNaval || process.env.PLAYTEST_NO_AUDIO === "1";
if(ownedNaval&&(!process.env.PLAYTEST_RETAIL_DIR||retailProfile==="mo-3.3.6"||coreEconomy||referenceMod||saveOutcome||campaign||process.env.PLAYTEST_STOCK_YR==="1"||process.env.PLAYTEST_MO_UNITS==="1"))
    throw Error("Owned naval qualification requires its separate owned stock RA2 or YR skirmish.");
if(coreEconomy && (!process.env.PLAYTEST_RETAIL_DIR || retailProfile==="mo-3.3.6" || referenceMod || saveOutcome || campaign || process.env.PLAYTEST_STOCK_YR==="1"))
    throw Error("Core economy qualification requires a separate owned stock RA2 or YR skirmish.");
const moUnits = process.env.PLAYTEST_MO_UNITS === "1";
const moViewport=process.env.PLAYTEST_MO_VIEWPORT==="1";
if(process.env.PLAYTEST_MO_SCENARIO&&(!moUnits||!noAudio))throw Error("Named MO scenario selection requires the silent owned unit gate.");
if(moViewport&&(!moUnits||!noAudio))throw Error("MO viewport qualification requires the named silent owned unit gate.");
if ((process.env.PLAYTEST_MO_MAP || process.env.PLAYTEST_MO_GARRISON === "1") && !moUnits)
    throw new Error("MO map/garrison controls require the opt-in MO unit gate.");

if (moUnits && (retailProfile !== "mo-3.3.6" || !process.env.PLAYTEST_RETAIL_DIR || campaign || referenceMod || saveOutcome))
    throw new Error("The MO unit gate requires its explicit, separate owned skirmish installation.");
if (retailProfile === "mo-3.3.6" && !campaign && !moUnits) throw new Error("Select the named MO campaign or opt-in unit skirmish gate.");
if (campaign && (!process.env.PLAYTEST_RETAIL_DIR || referenceMod || saveOutcome)) throw new Error("Campaign qualification needs an explicit retail install and cannot be combined with skirmish fixtures.");
const SAMPLES = Number(process.env.PLAYTEST_SAMPLES ?? 30);
const SAMPLE_INTERVAL_MILLIS = Number(process.env.PLAYTEST_INTERVAL ?? 10_000);

if (!Number.isSafeInteger(SAMPLES) || SAMPLES < 1 || !Number.isFinite(SAMPLE_INTERVAL_MILLIS) || SAMPLE_INTERVAL_MILLIS < 1)
    throw new Error("PLAYTEST_SAMPLES and PLAYTEST_INTERVAL must be positive (integer sample count).");

const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLAYTEST_CHROME ?? "/usr/bin/chromium",
    args: [
        "--no-sandbox",
        ...(noAudio ? ["--mute-audio"] : []),
        "--ignore-certificate-errors",
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
    ],
});
let retail: Awaited<ReturnType<typeof startRetailSource>> | undefined;
async function playtest() {
    const context = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: "block" });
    const blockedExternal: string[] = [];
    let silentMusicRouteHits = 0;
    const verifyIsolation = () => {
        if (blockedExternal.length) throw Error("Unexpected attempted off-origin traffic: " + blockedExternal.join(", "));
    };
    if(noAudio)await context.addInitScript(()=>{
        // No actual media/audio playback in this simulation qualification.
        HTMLMediaElement.prototype.play=()=>Promise.resolve();
        AudioBufferSourceNode.prototype.start=()=>{};
        AudioBufferSourceNode.prototype.stop=()=>{};
        OscillatorNode.prototype.start=()=>{};
        OscillatorNode.prototype.stop=()=>{};
    });
    if (process.env.PLAYTEST_RETAIL_DIR) {
        const origin = new URL(gameUrl).origin;
        retail = await startRetailSource(process.env.PLAYTEST_RETAIL_DIR, origin, retailProfile, { moSkirmish:moUnits,noAudio });
        const source = retail.url;
        await context.route("**/*", async route => {
            const url = new URL(route.request().url());
            if (url.origin !== origin && url.origin !== new URL(source).origin) {
                blockedExternal.push(url.origin + url.pathname);
                return route.abort();
            }
            if (noAudio && url.origin === origin && url.pathname === "/src/engine/sound/GameMusic.ts") {
                // Dev-harness-only presentation seam. Do not even create the
                // music source/player or access soundtrack files.
                silentMusicRouteHits++;
                return route.fulfill({ contentType: "text/javascript", body: "export function createGameMusic(){return undefined;}" });
            }
            if (url.origin === origin && url.pathname === "/config.ini") {
                const response = await route.fetch({ maxRedirects: 0 });
                if (!response.ok()) return route.abort();
                const ini = await response.text();
                if (!/^gameResHttpBaseUrl=.*$/m.test(ini)) throw new Error("Missing gameResHttpBaseUrl in dev config.");
                return route.fulfill({ status: response.status(), contentType: "text/plain; charset=utf-8", body: ini.replace(/^gameResHttpBaseUrl=.*$/m, `gameResHttpBaseUrl=${source}`) });
            }
            return route.continue();
        });
        await context.routeWebSocket("**/*", socket => {
            const url = new URL(socket.url());
            const socketHttpOrigin = (url.protocol === "wss:" ? "https:" : "http:") + "//" + url.host;
            // Development HMR is confined to the same local application.
            if (socketHttpOrigin === origin) socket.connectToServer();
            else {
                blockedExternal.push(url.origin + url.pathname);
                socket.close();
            }
        });
    }
    const page = await context.newPage();

    const errors: string[] = [];
    page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
        // Only the actual MO qualification records timing metadata, never
        // console arguments containing private paths or match-file contents.
        if (moUnits && /^(?:Load (?:sounds|textures|voxels):|\[GameLoader\] Deferring texture warm-up)/.test(message.text()))
            console.log("MO actual loader timing",message.text());
    });
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => { pageErrors.push(error.message); errors.push(`pageerror: ${error.message}`); });

    const openedAt=Date.now();
    console.log(`opening ${gameUrl}`);
    await page.goto(gameUrl, { waitUntil: "domcontentloaded", timeout: 60_000 });

    // The fresh nonpersistent browser context has an empty storage sandbox.
    // Do not clear OPFS while the application is already starting.

    /** Wait for the main menu, which takes a while when the content is served. */
    async function waitForScreen(name: string, timeout = 240_000): Promise<boolean> {
        try {
            await page.waitForFunction((expected) => {
                const controller = (window as any).__ra2debug?.mainMenuController;
                return controller?.getCurrentScreen?.()?.constructor?.name === expected;
            }, name, { timeout });
            return true;
        }
        catch {
            return false;
        }
    }

    /** Answer any modal dialog, because a modal blocks the canvas. */
    async function dismissDialogs(): Promise<void> {
        for (let attempt = 0; attempt < 5; attempt++) {
            const open = await page.locator(".message-box").count();
            if (open === 0) return;
            const ok = page.locator(".message-box-footer button").first();
            if (await ok.count() === 0) return;
            await ok.click().catch(() => { });
            await page.waitForTimeout(1000);
        }
    }

    if (!await waitForScreen("HomeScreen")) {
        console.error("The main menu never appeared.");
        for (const error of errors.slice(0, 8)) console.error(`  ${error.slice(0, 200)}`);
        throw new Error("Playtest stopped before match observation.");
    }
    console.log("the main menu is showing");
    if(noAudio){
        if(!silentMusicRouteHits)throw Error("Silent playtest requires the dev GameMusic module seam; no music reads may be qualified from a bundled app.");
        console.log("Silent qualification: GameMusic source/player disabled, theme archives excluded, playback suppressed.");
    }
    await dismissDialogs();

    if (campaign) {
        try {
            if (retailProfile === "mo-3.3.6") await verifyMentalOmegaCampaign(page, pageErrors);
            else await verifyRetailCampaign(page, retailProfile, pageErrors);
        } catch (error) {
            for (const message of errors.slice(-6)) console.error("  " + message.slice(0, 180));
            throw error;
        }
        verifyIsolation();
        return;
    }
    // The Skirmish entry is drawn into the canvas, so the screen is reached
    // through the menu router.
    await page.evaluate(() => {
        (window as any).__ra2debug.mainMenuController.goToScreen(1);
    });
    if (!await waitForScreen("SkirmishScreen")) {
        console.error("The skirmish lobby never appeared.");
        throw new Error("Playtest stopped before match observation.");
    }
    console.log("the skirmish lobby is showing");

    // The lobby keeps its own start handler for the automated playtests.
    await page.waitForFunction(() => {
        return typeof (window as any).__ra2debug?.skirmishLobby?.startGame === "function";
    }, undefined, { timeout: Number(process.env.PLAYTEST_LOBBY_TIMEOUT ?? 300_000) });
    let referenceBaseline: Baseline | undefined;
    if (referenceMod && retailProfile !== "mo-3.3.6") {
        referenceBaseline = await installReferenceMod(page, retailProfile);
        if (!await waitForScreen("HomeScreen")) throw new Error("Mod selection did not return to main menu.");
        // Remove the explicit ?content route. The mod must survive an independent cold start.
        const clean = new URL(gameUrl); clean.searchParams.delete("content"); clean.searchParams.delete("mod");
        await page.goto(clean.href, { waitUntil: "domcontentloaded" });
        if (!await waitForScreen("HomeScreen")) throw new Error("Cold restart of imported mod did not reach Home.");
        await verifyRestoredReference(page, referenceBaseline);
        await dismissDialogs();
        await page.evaluate(() => (window as any).__ra2debug.mainMenuController.goToScreen(1));
        if (!await waitForScreen("SkirmishScreen")) throw new Error("Modded skirmish lobby did not open.");
        await page.waitForFunction(() => typeof (window as any).__ra2debug?.skirmishLobby?.startGame === "function",
            undefined, { timeout: Number(process.env.PLAYTEST_LOBBY_TIMEOUT ?? 300_000) });
        const mode = await page.evaluate(() => (window as any).__ra2debug.skirmishLobby.gameOpts.gameMode);
        if (mode !== referenceBaseline.mode) throw new Error("Game mode changed during cold restore.");
    }
    if (process.env.PLAYTEST_STOCK_YR === "1") {
        if (retailProfile !== "yr" || !process.env.PLAYTEST_RETAIL_DIR || referenceMod) throw new Error("Matched stock fixture needs original YR without a mod overlay.");
        const matched = await page.evaluate(() => {
            const d = (window as any).__ra2debug, lobby = d.mainMenuController.getCurrentScreen();
            const props = () => lobby.buildFormProps();
            const before = {unitCount: props().unitCount, gameSpeed: props().gameSpeed, credits: props().credits, crates:props().cratesAppear, superWeapons:props().superWeapons};
            if(before.unitCount!==10 || before.gameSpeed!==5 || before.credits!==10000 || !before.crates || !before.superWeapons)
                throw Error("Clean YR retail lobby does not match the stock defaults: " + JSON.stringify(before));
            const yuri = props().availablePlayerCountries.find((n: string) => n.toLowerCase() === "yuricountry");
            const amer = props().availablePlayerCountries.find((n: string) => n.toLowerCase() === "americans");
            if (!yuri || !amer) throw Error("Missing original country names: " + props().availablePlayerCountries.join());
            props().onSlotChange(3, 1, 2); // occupied, easy AI; same callbacks as lobby controls
            props().onCountrySelect(yuri,0); props().onCountrySelect(amer,1);
            props().onStartPosSelect(0,0); props().onStartPosSelect(1,1);
            props().onChangeCredits(10000); props().onChangeUnitCount(0); props().onChangeGameSpeed(5);
            props().onToggleShortGame(true); props().onToggleMcvRepacks(true); props().onToggleCratesAppear(true);
            props().onToggleSuperWeapons(true); props().onToggleBuildOffAlly(true);
            const l = d.skirmishLobby, form = props(); const g = lobby.pregameController.getGameOpts();
            if (g.mapName.toLowerCase() !== "xmp29u2.map" || g.unitCount !== 0 || g.credits !== 10000 ||
                form.playerSlots[0].country !== yuri || form.playerSlots[1].country !== amer ||
                g.aiPlayers[1].difficulty !== 2 || g.humanPlayers[0].startPos !== 0 || g.aiPlayers[1].startPos !== 1)
                throw Error("Original lobby condition did not stick");
            return {before, map:g.mapName, gameSpeed:g.gameSpeed, unitCount:g.unitCount,credits:g.credits,
                human:form.playerSlots[0].country, ai:form.playerSlots[1].country, startPositions:[0,1], easy:true};
        });
        console.log("Matched original YR retail lobby: " + JSON.stringify(matched));
        if (process.env.PLAYTEST_PRIVATE_SHOTS) await page.screenshot({path: join(process.env.PLAYTEST_PRIVATE_SHOTS,"engine-lobby.png")});
    }
    if (moUnits) await configureMentalOmegaUnitsLobby(page);
    if (coreEconomy) await configureRetailCoreEconomyLobby(page);
    if (ownedNaval) await configureOwnedNavalLobby(page,retailProfile as "ra2"|"yr",ownedHostile);
    const selectedMap = await page.evaluate(() => (window as any).__ra2debug.skirmishLobby.gameOpts?.mapName);
    console.log(`selected map: ${selectedMap ?? "unknown"}`);
    if(moViewport)await prepareOwnedViewportPointer(page);
    const matchRequestedAt=Date.now();
    await page.evaluate(() => {
        (window as any).__ra2debug.skirmishLobby.startGame();
    });
    console.log("requested match start");

    await page.waitForFunction(() => {
        const game = (window as any).__ra2debug?.game;
        return game?.getWorld?.()?.getAllObjects?.().length > 0 && game.playerList.getCombatants().length > 1;
    }, undefined, { timeout: Number(process.env.PLAYTEST_GAME_TIMEOUT ?? 300_000) }).catch((error) => {
        for (const message of errors.slice(-8)) console.error(`  ${message.slice(0, 200)}`);
        throw error;
    });
    console.log("the game is running");
    if (moUnits) {
        console.log("MO actual elapsed startup timing",JSON.stringify({appToLiveMs:Date.now()-openedAt,matchRequestToLiveMs:Date.now()-matchRequestedAt}));
        await page.waitForFunction(() => {
            const d=(window as any).__ra2debug;
            return d?.game?.currentTick>5 && d?.helpers && d?.localPlayer?.getOwnedObjects().length;
        }, undefined, {timeout:65_000});
        try {
            if(moViewport){
                const mcvId=await page.evaluate(spec=>{
                    const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer;
                    const m=p.getOwnedObjects().find((o:any)=>o.isSpawned&&!o.isDestroyed&&
                        g.rules.general.baseUnit.includes(o.name)&&o.name===spec.mcv&&o.rules.deploysInto?.toUpperCase()===spec.yard);
                    if(!m)throw Error("No actual initial named MCV for ordinary camera qualification");return m.id;
                },mentalOmegaUnitsScenario);
                await observeInitialOwnedViewport(page,mcvId);
            }
            await playMentalOmegaUnits(page,pageErrors);
        }
        catch(error){ for(const message of errors.slice(-6)) console.error("  "+message.slice(0,180)); throw error; }
        finally { verifyIsolation(); if(pageErrors.length)throw Error("MO qualification observed uncaught page error: "+pageErrors[0]);
            console.log("MO qualification isolation checked: zero off-origin HTTP/WebSocket attempts and uncaught page errors"); }
        return;
    }
    if (process.env.PLAYTEST_RETAIL_DIR) {
        const runtime = await page.evaluate(async ({ type, yr }) => {
            const path = "/src/engine/Engine.ts";
            const { Engine } = await import(path);
            const game = (window as any).__ra2debug.game;
            // PCV is the Yuri MCV. A base RA2 match mislabeled as YR must not pass.
            return { profile: Engine.getActiveProfile().id, engine: Engine.getActiveEngine(),
                yuriMcvStrength: yr ? game.rules.getObject("PCV", type)?.strength : undefined };
        }, { type: ObjectType.Vehicle, yr: retailProfile === "yr" });
        const expectedEngine = retailProfile === "yr" ? EngineType.YurisRevenge : EngineType.RedAlert2;
        if (runtime.profile !== retailProfile || runtime.engine !== expectedEngine ||
            (retailProfile === "yr" && !(runtime.yuriMcvStrength > 0))) {
            throw new Error("Wrong retail simulation profile: " + JSON.stringify(runtime));
        }
        console.log("retail runtime: " + JSON.stringify(runtime));
    }
    if (referenceBaseline) await verifyReferenceInMatch(page, referenceBaseline);
    if(ownedNaval){
        try {await playOwnedNaval(page,pageErrors,retailProfile as "ra2"|"yr",ownedHostile,ownedHostileNavalOnly);verifyIsolation();}
        catch(error){
            const state=await page.evaluate(()=>{
                const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;
                if(!g||!p)return {live:false,outcome:(window as any).__ra2OwnedNavalOutcome};
                return {tick:g.currentTick,status:g.status,credits:p.credits,defeated:p.defeated,objects:p.getOwnedObjects(true).map((o:any)=>({
                    id:o.id,name:o.name,spawned:o.isSpawned,destroyed:o.isDestroyed,point:o.tile?[o.tile.rx,o.tile.ry]:null,
                    hp:o.healthTrait?.getHitPoints(),terrain:o.tile?.terrainType,task:o.unitOrderTrait?.getCurrentTask()?.constructor.name})),
                    records:d.gameScreen?.replay?.actionRecords?.length,outcome:(window as any).__ra2OwnedNavalOutcome};
            }).catch(()=>({live:false}));
            console.error("NAVAL failed live state: "+JSON.stringify(state));
            for(const text of errors.slice(-8))console.error(text.slice(0,300));throw error;
        }return;
    }
    if(coreEconomy){
        try { await playRetailCoreEconomy(page,pageErrors);verifyIsolation(); }
        catch(error){
            const state=await page.evaluate(()=>{
                const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;
                if(!g||!p)return {live:false,screen:d?.mainMenuController?.getCurrentScreen?.()?.constructor?.name,
                    score:document.querySelector(".game-result")?.textContent};
                return {tick:g.currentTick,status:g.status,credits:p.credits,defeated:p.defeated,
                    objects:p.getOwnedObjects(true).map((o:any)=>({id:o.id,name:o.name,spawned:o.isSpawned,destroyed:o.isDestroyed,
                        point:o.tile?[o.tile.rx,o.tile.ry]:null,hp:o.healthTrait?.getHitPoints(),
                        tasks:o.unitOrderTrait?.getTasks().map((t:any)=>t.constructor.name),
                        cargo:o.harvesterTrait?.getStoredTiberium()})),
                    records:d.gameScreen?.replay?.actionRecords?.slice(-12).map((r:any)=>({type:r.actionType,tick:r.tick,player:r.playerId})),
                    queues:p.production.getAllQueues().map((q:any)=>{const i=q?.getFirst?.();return {type:q.type,status:q?.status,
                        item:i&&{name:i.rules?.name,progress:i.progress,paid:i.creditsSpent,price:i.creditsEach}};}),
                    sidebar:d.gameScreen?.playerUi?.sidebarModel?.tabs?.flatMap((t:any)=>t.items).map((i:any)=>({name:i.target?.rules?.name,disabled:i.disabled}))};
            }).catch(()=>({live:false}));
            console.error("CORE failed live state: "+JSON.stringify(state));
            for(const text of errors.slice(-8))console.error(text.slice(0,300));
            throw error;
        }
        return;
    }

    if (saveOutcome) {
        // Separate acceptance criterion: do not spend two minutes re-proving AI
        // production on every save/restore diagnosis. Enter once real actors exist.
        await page.waitForFunction(() => {
            const d = (window as any).__ra2debug;
            return d?.game?.currentTick > 5 && d?.helpers && d?.localPlayer?.getOwnedObjects().length;
        }, undefined, { timeout: 65000 });
        await verifySaveResumeAndOutcome(page, saveProduction);
        if (pageErrors.length) throw new Error("Uncaught error during save/outcome gate: " + pageErrors.join("; "));
    } else {
        // Snapshot immediately, then observe without injecting resources, spawning
        // units or running debug simulation steps. The first snapshot is the baseline.
        const samples: SkirmishSample[] = [];
        for (let sample = 0; sample <= SAMPLES; sample++) {
            if (sample) await page.waitForTimeout(SAMPLE_INTERVAL_MILLIS);
            const state = await page.evaluate((types): SkirmishSample => {
                const game = (window as any).__ra2debug?.game;
                if (!game) return { missing: true };
                const objects = game.getWorld?.().getAllObjects?.() ?? [];
                const combatants = game.playerList?.getCombatants?.() ?? [];
                return {
                    tick: game.currentTick,
                    objects: objects.length,
                    hash: game.getHash?.(),
                    perPlayer: combatants.map((player: any) => ({
                        slot: player.playerListIndex,
                        buildingsBuilt: player.getUnitsBuilt?.(types.building) ?? NaN,
                        unitsBuilt: types.mobile.reduce((n, type) => n + (player.getUnitsBuilt?.(type) ?? NaN), 0),
                        house: player.houseName ?? player.country?.id ?? "?",
                        ai: !!player.isAi,
                        units: objects.filter((object: any) => object.owner === player && object.isUnit?.()).length,
                        buildings: objects.filter((object: any) => object.owner === player && object.isBuilding?.()).length,
                        credits: Math.round(player.credits ?? 0),
                    })),
                };
            }, { building: ObjectType.Building, mobile: [ObjectType.Infantry, ObjectType.Vehicle, ObjectType.Aircraft] });
            samples.push(state);
            console.log(`  sample ${sample}: ${JSON.stringify(state)}`);
            if (sample && !assessSkirmish(samples, pageErrors).length) break;
        }

        const screenshot = process.env.PLAYTEST_SCREENSHOT || join(await mkdtemp(join(tmpdir(), "ra2-skirmish-")), "match.png");
        await page.screenshot({ path: screenshot });
        console.log(`screenshot: ${screenshot}`);
        console.log(`console errors: ${errors.length}`);
        for (const error of errors.slice(0, 8)) console.log(`  ${error.slice(0, 200)}`);

        const failures = assessSkirmish(samples, pageErrors);
        if (failures.length) throw new Error("Skirmish did not qualify: " + failures.join(" "));
        console.log("PASS: live simulation advanced and one AI both constructed and produced a unit.");
    }
    verifyIsolation();
}
try {
    await playtest();
} finally {
    try { await browser.close(); } finally { await retail?.close(); }
}
