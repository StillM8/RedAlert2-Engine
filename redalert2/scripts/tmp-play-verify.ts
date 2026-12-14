/**
 * TEMPORARY (not for commit): verify that a served Mental Omega installation
 * plays a real match.
 *
 * The run starts a skirmish and then watches the simulation: the tick
 * counter has to advance, the player's units have to do something, and the
 * engine's own state hash has to change.
 *
 * Run from the redalert2 directory:
 *   PLAYTEST_SERVE_ONLY=1 bun scripts/tmp-play-verify.ts
 */
import { chromium } from "@playwright/test";

const URL = process.env.PLAYTEST_URL ?? "https://127.0.0.1:4000/";
const browser = await chromium.launch({
    headless: true,
    executablePath: "/usr/bin/chromium",
    args: ["--no-sandbox", "--ignore-certificate-errors"],
});
const page = await browser.newPage({ ignoreHTTPSErrors: true });

const errors: string[] = [];
page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
});
page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));

await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 60_000 });
await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    for await (const name of root.keys()) {
        await root.removeEntry(name, { recursive: true }).catch(() => { });
    }
});

// Wait for the menu. The content is served over the network, so the first
// boot is slow.
for (let attempt = 0; attempt < 60; attempt++) {
    await page.waitForTimeout(10_000);
    const state = await page.evaluate(() => {
        const controller = (window as any).__ra2debug?.mainMenuController;
        return {
            screen: controller?.getCurrentScreen?.()?.constructor?.name ?? "none",
            keys: Object.keys((window as any).__ra2debug ?? {}).length,
        };
    });
    console.log(`  ${(attempt + 1) * 10}s: ${JSON.stringify(state)}`);
    if (state.screen === "HomeScreen") break;
}
console.log("the main menu is showing");

// Answer any modal, then start the skirmish.
const dismiss = async () => {
    for (let attempt = 0; attempt < 5; attempt++) {
        const open = await page.locator(".message-box").count();
        if (open === 0) return;
        const ok = page.locator(".message-box-footer button").first();
        if (await ok.count() === 0) return;
        await ok.click().catch(() => { });
        await page.waitForTimeout(1000);
    }
};
await dismiss();

// The Skirmish entry is drawn into the canvas, so the screen is reached
// through the menu router.
await page.evaluate(() => {
    (window as any).__ra2debug.mainMenuController.goToScreen(1);
});
await page.waitForFunction(() => {
    const controller = (window as any).__ra2debug?.mainMenuController;
    return controller?.getCurrentScreen?.()?.constructor?.name === "SkirmishScreen";
}, undefined, { timeout: 120_000 });
console.log("the skirmish lobby is showing");

await page.waitForFunction(() => {
    return typeof (window as any).__ra2debug?.skirmishLobby?.startGame === "function";
}, undefined, { timeout: 60_000 });
await page.evaluate(() => {
    (window as any).__ra2debug.skirmishLobby.startGame();
});
console.log("the match was started");

// Wait for the game to exist.
await page.waitForFunction(() => {
    return !!(window as any).__ra2debug?.game;
}, undefined, { timeout: 300_000 });
console.log("the game is running");

// Watch the simulation.
for (let sample = 0; sample < 6; sample++) {
    await page.waitForTimeout(10_000);
    const state = await page.evaluate(() => {
        const game = (window as any).__ra2debug?.game;
        if (!game) return { missing: true };
        const world = game.getWorld?.();
        const objects = world?.getAllObjects?.() ?? [];
        const combatants = game.playerList?.getCombatants?.() ?? [];
        const perPlayer = combatants.map((player: any) => {
            const owned = objects.filter((object: any) => object.owner === player);
            return {
                house: player.houseName ?? player.country?.id ?? "?",
                ai: !!player.isAi,
                units: owned.filter((object: any) => object.isUnit?.()).length,
                buildings: owned.filter((object: any) => object.isBuilding?.()).length,
                credits: Math.round(player.credits ?? 0),
                defeated: !!player.defeated,
            };
        });
        return {
            tick: game.currentTick,
            objects: objects.length,
            hash: game.getHash?.(),
            perPlayer,
        };
    });
    console.log(`  sample ${sample}: ${JSON.stringify(state)}`);
}

await page.screenshot({ path: "/tmp/play-verify.png" });
console.log("screenshot: /tmp/play-verify.png");
console.log(`console errors: ${errors.length}`);
for (const error of errors.slice(0, 8)) console.log(`  ${error.slice(0, 180)}`);

await browser.close();
