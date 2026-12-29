// This gate reads an authorized local Mental Omega 3.3.6 installation. Never
// include game assets/native modules in CI fixtures; do not fake campaign state.
import type { Page } from "@playwright/test";
import { MainMenuScreenType } from "../src/gui/screen/ScreenType";
import { EngineType } from "../src/engine/EngineType";
import { GameModeType } from "../src/game/ini/GameModeType";
import { TriggerActionType } from "../src/data/map/trigger/TriggerActionType";

export async function verifyMentalOmegaCampaign(page: Page, pageErrors: string[]) {
    const scenario = "areddawn.map";
    const expected = "e911e2bde0d52dafa9cf37abae01146752f572734b325519e9fee16aeeb0b182";
    await page.evaluate(n => (window as any).__ra2debug.mainMenuController.goToScreen(n), MainMenuScreenType.CampaignSelection);
    const entries = page.locator(".campaign-selection-list .list-item");
    await entries.first().waitFor({ timeout: 120000 });
    const index = await page.evaluate(name => {
        const catalog = (window as any).__ra2debug.mainMenuController.getCurrentScreen().getCatalog();
        if (!catalog.sourceFiles.battle.some((n: string) => n.toLowerCase().endsWith("battlemo.ini")))
            throw new Error("The mission list was not loaded from the MO campaign profile");
        return catalog.campaigns.findIndex((c: any) => c.mapFile?.toLowerCase() === name);
    }, scenario);
    if (index < 0) throw new Error("Mental Omega 3.3.6 campaign menu did not list Red Dawn Rising");
    await entries.nth(index).evaluate((el: HTMLElement) => el.click());
    await page.locator(".campaign-selection-details button").last().evaluate((el: HTMLElement) => el.click());
    await page.waitForFunction(() => (window as any).__ra2debug?.game?.currentTick > 0 || !!document.querySelector(".message-box"),
        undefined, { timeout: 240000 });
    const start = await page.evaluate(async ({ scenario, expected, campaign, expansion }) => {
        const d = (window as any).__ra2debug, g = d.game;
        if (!g?.currentTick) throw new Error("Mental Omega campaign blocked before tick 1: " +
            (document.querySelector(".message-box")?.textContent ?? "unknown reason").slice(0, 200));
        const m = g.map.mapFile, raw = d.gameScreen.debugMapFile;
        if (d.matchContent?.profile !== "mental-omega" || d.matchContent?.engine !== expansion ||
            !raw || g.gameOpts.mapName.toLowerCase() !== scenario || !g.campaignMode || g.gameModeType !== campaign ||
            m.player?.toLowerCase() !== "unitedstates house" || d.localPlayer?.houseName !== m.player || d.localPlayer?.isAi)
            throw new Error("Loaded the wrong mission, control house or runtime");
        const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", raw.getBytes())),
            b => b.toString(16).padStart(2, "0")).join("");
        if (digest !== expected) throw new Error("Unexpected Red Dawn Rising scenario revision " + digest);
        return { map: scenario, digest, theater: m.theaterType, largestTile: m.maxTileNum,
            triggerCount: m.triggers.length, house: d.localPlayer.houseName, tick: g.currentTick, world: g.world.getAllObjects().length };
    }, { scenario, expected, campaign: GameModeType.Campaign, expansion: EngineType.YurisRevenge });
    console.log("Mental Omega 3.3.6 started:", JSON.stringify(start));
    const observed = await page.waitForFunction(({ initialTick, textAction }) => {
        const d = (window as any).__ra2debug, g = d?.game;
        if (!(g?.currentTick > initialTick) || g.world.getAllObjects().length === 0) return false;
        // This is a mod-authored one-second briefing; it exists for each of the three
        // difficulty branches in this exact revision. UI/incoming chat is not proof.
        const label = "MISSION:RISINGP";
        const source = g.map.getTriggers().some((t: any) =>
            t.events.some((e: any) => e.type === 13 && Number(e.params[1]) === 1) &&
            t.actions.some((a: any) => a.type === textAction && a.params[1] === label));
        const strings = d.gameScreen.strings, hud = d.gameScreen.playerUi.messageList.getAll();
        if (source && strings.has(label)) {
            const localized = strings.get(label);
            if (localized && localized !== label && hud.some((m: any) => m.text === localized))
                return { tick: g.currentTick, textLength: localized.length, briefing: label };
        }
        return false;
    }, { initialTick: start.tick, textAction: TriggerActionType.TextTrigger }, { polling: 100, timeout: 120000 });
    console.log("Mental Omega authored briefing displayed:", JSON.stringify(await observed.jsonValue()));
    // The authored loss path used to activate even with all four protected map objects
    // present (named event 61), ending the mission by tick 155 without player action.
    const horizon = await page.waitForFunction(() => {
        const d = (window as any).__ra2debug, g = d?.game;
        if (!g?.campaignMode || d.localPlayer?.defeated || g.campaignOutcome)
            throw new Error("Red Dawn Rising ended before its opening playability gate");
        if (g.currentTick < 240) return false;
        const world = g.world.getAllObjects();
        const protectedCounts = ["CAWA2A","CAWA2B","CAWA2C","CAWA2D"]
            .map(id => world.filter((o: any) => o.rules?.name?.toUpperCase() === id).length);
        const loss = g.triggers.triggerInstances.get("01000467");
        if (protectedCounts.some(n => n !== 1) || !loss?.disabled)
            throw new Error("The protected buildings or the authored loss gate changed unexpectedly during the opening");
        return { tick: g.currentTick, world: world.length, protectedCounts, lossGateDisabled: true };
    }, undefined, { polling: 200, timeout: 150000 });
    if (pageErrors.length) throw new Error("Mental Omega browser exception: " + pageErrors[0]);
    console.log("PASS: Mental Omega 3.3.6 Red Dawn Rising showed its own briefing and continued:",
        JSON.stringify({ message: await observed.jsonValue(), continued: await horizon.jsonValue() }));
}
