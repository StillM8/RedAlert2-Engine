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
 * state fingerprint has to change every tick, and the built-in opponent has
 * to build a base and field an army. A screen that renders is not enough.
 *
 * Run from the redalert2 directory:
 *
 *   PLAYTEST_URL="http://127.0.0.1:4000/" bun scripts/playtest-match.ts
 */
import { chromium } from "@playwright/test";

const URL = process.env.PLAYTEST_URL ?? "http://127.0.0.1:4000/";
const SAMPLES = Number(process.env.PLAYTEST_SAMPLES ?? 6);
const SAMPLE_INTERVAL_MILLIS = Number(process.env.PLAYTEST_INTERVAL ?? 10_000);

const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLAYTEST_CHROME ?? "/usr/bin/chromium",
    args: [
        "--no-sandbox",
        "--ignore-certificate-errors",
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
    ],
});
const page = await browser.newPage({ ignoreHTTPSErrors: true });

const errors: string[] = [];
page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
});
page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));

console.log(`opening ${URL}`);
await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 60_000 });

// The playtest starts from an empty storage, so a run is not affected by the
// remains of an earlier one.
await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    for await (const name of root.keys()) {
        await root.removeEntry(name, { recursive: true }).catch(() => { });
    }
});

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
    await browser.close();
    process.exit(1);
}
console.log("the main menu is showing");
await dismissDialogs();

// The Skirmish entry is drawn into the canvas, so the screen is reached
// through the menu router.
await page.evaluate(() => {
    (window as any).__ra2debug.mainMenuController.goToScreen(1);
});
if (!await waitForScreen("SkirmishScreen")) {
    console.error("The skirmish lobby never appeared.");
    await browser.close();
    process.exit(1);
}
console.log("the skirmish lobby is showing");

// The lobby keeps its own start handler for the automated playtests.
await page.waitForFunction(() => {
    return typeof (window as any).__ra2debug?.skirmishLobby?.startGame === "function";
}, undefined, { timeout: Number(process.env.PLAYTEST_LOBBY_TIMEOUT ?? 300_000) });
await page.evaluate(() => {
    (window as any).__ra2debug.skirmishLobby.startGame();
});
console.log("the match was started");

if (!await page.waitForFunction(() => {
    return !!(window as any).__ra2debug?.game;
}, undefined, { timeout: 300_000 })) {
    console.error("The game never started.");
    for (const error of errors.slice(0, 8)) console.error(`  ${error.slice(0, 200)}`);
    await browser.close();
    process.exit(1);
}
console.log("the game is running");

/** Report what the simulation is doing. */
for (let sample = 0; sample < SAMPLES; sample++) {
    await page.waitForTimeout(SAMPLE_INTERVAL_MILLIS);
    const state = await page.evaluate(() => {
        const game = (window as any).__ra2debug?.game;
        if (!game) return { missing: true };
        const objects = game.getWorld?.().getAllObjects?.() ?? [];
        const combatants = game.playerList?.getCombatants?.() ?? [];
        return {
            tick: game.currentTick,
            objects: objects.length,
            hash: game.getHash?.(),
            perPlayer: combatants.map((player: any) => ({
                house: player.houseName ?? player.country?.id ?? "?",
                ai: !!player.isAi,
                units: objects.filter((object: any) => object.owner === player && object.isUnit?.()).length,
                buildings: objects.filter((object: any) => object.owner === player && object.isBuilding?.()).length,
                credits: Math.round(player.credits ?? 0),
            })),
        };
    });
    console.log(`  sample ${sample}: ${JSON.stringify(state)}`);
}

await page.screenshot({ path: "/tmp/playtest-match.png" });
console.log("screenshot: /tmp/playtest-match.png");
console.log(`console errors: ${errors.length}`);
for (const error of errors.slice(0, 8)) console.log(`  ${error.slice(0, 200)}`);

await browser.close();
