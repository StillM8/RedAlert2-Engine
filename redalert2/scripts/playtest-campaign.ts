// An actual campaign route. Only the menu router and ordinary local selection are used for input.
// No scenario flag, object, economy, clock or match result is synthesized.
import type { Page } from "@playwright/test";
import { playBootCamp } from "./playtest-boot-camp";
import { MainMenuScreenType } from "../src/gui/screen/ScreenType";
import { TriggerEventType } from "../src/data/map/trigger/TriggerEventType";
import { TriggerActionType } from "../src/data/map/trigger/TriggerActionType";
import { ObjectType } from "../src/engine/type/ObjectType";
import { EngineType } from "../src/engine/EngineType";
import { GameModeType } from "../src/game/ini/GameModeType";

export async function verifyRetailCampaign(page: Page, profile: "ra2" | "yr", pageErrors: string[]) {
    const scenario = profile === "ra2" ? "trn01t.map" : "all01umd.map";
    await page.evaluate(n => (window as any).__ra2debug.mainMenuController.goToScreen(n), MainMenuScreenType.CampaignSelection);
    const list = page.locator(".campaign-selection-list .list-item");
    await list.first().waitFor({ timeout: 120000 });
    const index = await page.evaluate(filename => (window as any).__ra2debug.mainMenuController.getCurrentScreen()
        .getCatalog().campaigns.findIndex((c: any) => c.mapFile.toLowerCase() === filename), scenario);
    if (index < 0) throw new Error("The real Campaign menu does not list " + scenario);
    // The game owns pointer routing through its canvas. Invoke its bound DOM controls, not the GameScreen constructor.
    await list.nth(index).evaluate((el: HTMLElement) => el.click());
    await page.locator(".campaign-selection-details button").last().evaluate((el: HTMLElement) => el.click());
    await page.waitForFunction(() => {
        const d = (window as any).__ra2debug;
        return d?.game?.currentTick > 0 || document.querySelector(".message-box");
    }, undefined, { timeout: 180000 });
    const expectedDigest = profile === "ra2" ? "4dcec9e12f2541e4c15bf1e7da78c6ff74932c794837c35029a02de5bf43cd71" :
        "dee38769f2247a85908705486c175ef14a4cf90437899defe7c8b4c0d1c51fb0";
    const info = await page.evaluate(async ({ scenario, campaignType, expectedDigest, profile, engine, vehicle }) => {
        const d = (window as any).__ra2debug, g = d.game;
        if (!g?.currentTick) throw new Error("Campaign blocked: " + document.querySelector(".message-box")?.textContent?.slice(0,150));
        const m = g.map.mapFile;
        if (d.matchContent?.profile !== profile || d.matchContent.engine !== engine ||
            (profile === "yr" && !(g.rules.getObject("PCV", vehicle)?.strength > 0)))
            throw new Error("Incorrect live content: " + JSON.stringify(d.matchContent));
        const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", d.gameScreen.debugMapFile.getBytes())),
            (n: number) => n.toString(16).padStart(2, "0")).join("");
        if (digest !== expectedDigest) throw new Error("Unqualified scenario revision: " + digest);
        if (!g.campaignMode || g.gameModeType !== campaignType || g.gameOpts.mapName.toLowerCase() !== scenario ||
            !d.localPlayer || d.localPlayer.isAi || d.localPlayer.houseName.toLowerCase() !== m.player.toLowerCase() ||
            g.getCombatants().filter((p: any) => !p.isAi).length !== 1 ||
            !g.map.getStartingLocation(d.localPlayer.startLocation)) throw new Error("Active map, campaign mode, player house, or home waypoint mismatch");
        return { map: scenario, digest, house: d.localPlayer.houseName, tick: g.currentTick, objects: g.world.getAllObjects().length,
            triggers: m.triggers.length, playerCapableHouses: m.houses.filter((h: any) => h.playerControl).length };
    }, { scenario, campaignType: GameModeType.Campaign, expectedDigest, profile,
        engine: profile === "yr" ? EngineType.YurisRevenge : EngineType.RedAlert2, vehicle: ObjectType.Vehicle });
    console.log("campaign started:", JSON.stringify(info));
    if (profile === "ra2") {
        // No commands yet. An erroneously registered skirmish AI used to resign the prop house on tick 1,
        // destroying all 3 real targets and falsely completing the final lesson before the first input.
        await page.waitForFunction(() => (window as any).__ra2debug?.game?.currentTick >= 45, undefined, { timeout: 90000 });
        const training = await page.evaluate(() => {
            const d = (window as any).__ra2debug, g = d.game, t = g.triggers.triggerInstances;
            const bad = g.world.getAllObjects().filter((o: any) => o.owner?.houseName === "BadGuy1 House" &&
                o.isSpawned && !o.isDestroyed && o.healthTrait?.getHitPoints() > 0);
            const small = bad.filter((o: any) => o.name === "CAMSC12").length, large = bad.filter((o: any) => o.name === "CAMSC13").length;
            const finalText = d.gameScreen.strings.get("MISSION:TRN01k");
            if (small !== 2 || large !== 1 || !t.get("07B72F3C")?.disabled ||
                !t.get("07CFFD8C") || t.get("07CFFD8C").finished ||
                d.gameScreen.playerUi.messageList.getAll().some((v: any) => v.text === finalText))
                throw new Error("The tutorial advanced or lost its live targets before any player command");
            return { tick: g.currentTick, liveTargets: small + large, finalLessonStillLocked: true };
        });
        console.log("Boot Camp before input:", JSON.stringify(training));
        const observed = await page.evaluate(({ select, enable }) => {
            const d = (window as any).__ra2debug, g = d.game, manager = g.triggers;
            const matching = [...manager.triggerInstances.values()].filter((v: any) => !v.disabled && !v.finished &&
                v.trigger.events.some((e: any) => e.type === select));
            if (matching.length !== 1) throw new Error("Could not isolate Boot Camp's live selection objective: " + matching.length);
            const objective: any = matching[0], candidates = objective.targets.filter((o: any) => o.isSpawned && o.owner === d.localPlayer && o.name === "E1");
            if (candidates.length !== 1) throw new Error("Boot Camp does not have one tagged selectable GI: " + candidates.length);
            const branches = objective.trigger.actions.filter((a: any) => a.type === enable).map((a: any) => a.params[1])
                .filter((id: string) => manager.triggerInstances.get(id)?.disabled);
            if (branches.length === 0) throw new Error("No disabled authored follow-up triggers before selection");
            const unit = candidates[0];
            // This is the same selection API that the normal player UI uses; never send a trigger event manually.
            g.getUnitSelection().deselectAll(); g.getUnitSelection().addToSelection(unit);
            if (!g.getUnitSelection().getSelectedUnits().includes(unit)) throw new Error("GI selection failed");
            return { id: objective.trigger.id, branches, tick: g.currentTick, unit: unit.id };
        }, { select: TriggerEventType.ObjectSelected, enable: TriggerActionType.EnableTrigger });
        await page.waitForFunction(({ id, branches, tick }) => {
            const g = (window as any).__ra2debug.game, instances = g.triggers.triggerInstances;
            const source = instances.get(id);
            return g.currentTick > tick && (!source || source.finished) &&
                branches.every((key: string) => { const v = instances.get(key); return v && !v.disabled; });
        }, observed, { timeout: 20000, polling: 25 });
        console.log("Boot Camp selection:", JSON.stringify({ selectedGI: observed.unit, selectionTick: observed.tick, followupsEnabled: observed.branches.length }));
        if (process.env.PLAYTEST_BOOT_CAMP === "1") await playBootCamp(page, observed.unit);
    } else {
        // A version-pinned original YR briefing chain, not a synthetic scenario or an injected event.
        const observed = await page.evaluate(({ elapsed, enable }) => {
            const g = (window as any).__ra2debug.game, tr = g.triggers.triggerInstances;
            // A busy renderer may already have passed the two-second briefing start.
            // In that case require the same LIVE before/after evidence on the 30s reinforcement gate.
            for (const [id, branch, delay, name] of [
                ["0B024E1C", "0B0246CC", 2, "opening briefing"],
                ["0B7D315C", "0B7D4BCC", 30, "first hover reinforcement timer"],
            ] as const) {
                const source = tr.get(id), followup = tr.get(branch);
                if (source && !source.disabled && !source.finished && followup?.disabled &&
                    source.trigger.events.some((e: any) => e.type === elapsed && Number(e.params[1]) === delay) &&
                    source.trigger.actions.some((a: any) => a.type === enable && a.params[1] === branch))
                    return { id, branch, tick: g.currentTick, delay, name };
            }
            throw new Error("No verifiable pending YR opening trigger at tick " + g.currentTick);
        }, { elapsed: TriggerEventType.ElapsedTime, enable: TriggerActionType.EnableTrigger });
        const after = await page.waitForFunction(({ id, branch, tick, delay, name }) => {
            const g = (window as any).__ra2debug.game;
            if (!g) throw new Error("YR mission left unexpectedly during briefing");
            const s = g.triggers.triggerInstances.get(id), f = g.triggers.triggerInstances.get(branch);
            return g.currentTick > tick && g.currentTick >= delay * 15 && (!s || s.finished) && f && !f.disabled &&
                { name, beforeTick: tick, afterTick: g.currentTick, branchEnabled: true };
        }, observed, { timeout: 150000, polling: 25 });
        console.log("YR authored opening trigger:", JSON.stringify(await after.jsonValue()));
    }
    if (pageErrors.length) throw new Error("Campaign browser exception: " + pageErrors[0]);
    console.log("PASS: version-pinned campaign, real mission trigger advanced");
}
