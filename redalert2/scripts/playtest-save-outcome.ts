import { join } from "node:path";
// Opt-in gate for a disposable browser context and a genuine two-player short-game
// skirmish. A deliberate player sale produces a real defeat, not a simulated victory.
// No world mutation, replay editing, synthetic resources, or native DLL calls.
import type { Page } from "@playwright/test";
import { ActionType } from "../src/game/action/ActionType";

import { beginPartialBuild, finishRestoredBuild } from "./playtest-save-production";

type Yard = { id: number; name: string; slot: number; rx: number; ry: number };
type Stamp = { gameId: string; timestamp: number; map: string; identity: string; version: string; slot: number; credits: number; yard: Yard };
export interface SaveOutcomeReport {
    map: string; savedTick: number; resumedTick: number; endedTick: number; checkpointId: string;
    yard: Yard; savedCredits: number; winningAiSlot: number; result: "local-defeat";
    production?: Awaited<ReturnType<typeof finishRestoredBuild>>;
}
const liveTimeout = 65_000;
const loadTimeout = 240_000;

async function openPause(page: Page): Promise<void> {
    // The same view controller is called by the Options hotkey and HUD.
    await page.evaluate(() => (window as any).__ra2debug.gameScreen.menu.open());
    await page.waitForFunction(() => (window as any).__ra2debug?.gameScreen?.menu?.controller
        ?.getCurrentScreen()?.constructor?.name === "GameMenuHomeScreen", undefined, { timeout: 15_000 });
}

/** Select the real menu callback for a localized canvas button, as the menu itself does. */
async function menuButton(page: Page, id: string): Promise<void> {
    await page.waitForFunction(key => {
        const s = (window as any).__ra2debug?.gameScreen;
        return s?.menu?.controller?.sidebarButtons?.some((b: any) => b.label === s.strings.get(key) && !b.disabled);
    }, id, { timeout: 15_000 });
    await page.evaluate(key => {
        const s = (window as any).__ra2debug.gameScreen;
        const b = s.menu.controller.sidebarButtons.find((b: any) => b.label === s.strings.get(key) && !b.disabled);
        if (!b) throw new Error("Missing game menu action " + key);
        b.onClick();
    }, id);
}

export async function verifySaveResumeAndOutcome(page: Page, withProduction = false): Promise<SaveOutcomeReport> {
    // No inject/spawn/remove/end shortcuts. Selection + deploy use the game's own
    // player order path; the simulated player never constructs a second building.
    console.log("save gate: issuing the human MCV deploy order");
    const seed = await page.evaluate(() => {
        const d = (window as any).__ra2debug, g = d.game, p = d.localPlayer;
        const active = g.playerList.getCombatants();
        const assets = p.getOwnedObjects(true).filter((o: any) =>
            (o.isBuilding() && !o.rules.insignificant) || g.rules.general.baseUnit.includes(o.name));
        const mcv = assets[0];
        if (!d.gameScreen.isSinglePlayer || g.campaignMode || !g.gameOpts.shortGame ||
            active.length !== 2 || active.filter((v: any) => v.isAi).length !== 1 ||
            p.isAi || !active.includes(p) || assets.length !== 1 || !mcv?.isSpawned || mcv.isBuilding()) {
            throw new Error("Save/outcome gate requires a live 1v1 short game with the human's single undeployed MCV.");
        }
        const ai = active.find((v: any) => v.isAi);
        const before = d.gameScreen.replay.actionRecords.length;
        if (d.helpers.selectOwnedUnitByName(mcv.name) !== mcv.id ||
            !d.helpers.deploySelectedUnits().includes(mcv.id)) throw new Error("MCV did not accept the normal Deploy order.");
        return { player: p.playerListIndex, ai: ai.playerListIndex, before, mcv: mcv.name };
    });
    await page.waitForFunction(() => {
        const d = (window as any).__ra2debug;
        const o = d.localPlayer.getOwnedObjects().filter((v: any) => v.isBuilding() && !v.rules.insignificant);
        return o.length === 1 && o[0].isSpawned && d.gameScreen.playerUi.sellMode.isRefundableObject(o[0]);
    }, undefined, { timeout: liveTimeout });
    const yard = await page.evaluate((info): Yard => {
        const d = (window as any).__ra2debug, p = d.localPlayer;
        const o = p.getOwnedObjects().find((v: any) => v.isBuilding() && !v.rules.insignificant);
        if (!d.gameScreen.replay.actionRecords.slice(info.before).some((r: any) => r.actionType === info.order)) {
            throw new Error("MCV changed without a recorded player order.");
        }
        return { id: o.id, name: o.name, slot: p.playerListIndex, rx: o.tile.rx, ry: o.tile.ry };
    }, { before: seed.before, order: ActionType.OrderUnits });
    if (process.env.PLAYTEST_PRIVATE_SHOTS) await page.screenshot({path: join(process.env.PLAYTEST_PRIVATE_SHOTS,"engine-yard.png")});
    const build = withProduction ? await beginPartialBuild(page) : undefined;
    if (process.env.PLAYTEST_PRIVATE_SHOTS) await page.screenshot({path: join(process.env.PLAYTEST_PRIVATE_SHOTS,"engine-hold.png")});
    if (build) console.log("save gate: partially paid sidebar build held: " + JSON.stringify(build));
    // loadList(true) is NOT read-only: it can rebuild _index.json while the writer
    // is still finishing. Observe only the already-open OPFS directory, without
    // creating files, truncating, deleting or attempting to repair its manifest.
    const dir = await page.evaluateHandle((): FileSystemDirectoryHandle => {
        const h = (window as any).__ra2debug.gameScreen.replayManager.storage.dir?.getNativeHandle?.();
        if (!h) throw new Error("A durable browser save requires OPFS.");
        return h;
    });
    const previous = await dir.evaluate(async h => {
        try {
            const index = await h.getFileHandle("_index.json");
            const items = JSON.parse(await (await index.getFile()).text());
            return items.map((e: any) => e.id) as string[];
        } catch (error) {
            if ((error as DOMException).name === "NotFoundError") return [] as string[];
            throw error;
        }
    });
    console.log(`save gate: ${yard.name}#${yard.id} ready, choosing Save Game`);
    await openPause(page);
    await menuButton(page, "GUI:SaveGame");
    // Playwright's page predicate may treat a Promise as truthy before its
    // resolved value; await each file read explicitly in the controller.
    type Entry = { id: string; name: string; keep: boolean; timestamp: number };
    let entry: Entry | null = null;
    try {
        const deadline = Date.now() + 45_000;
        while (!entry && Date.now() < deadline) {
            entry = await dir.evaluate(async (h, ids): Promise<Entry | null> => {
                let entries: Entry[];
                try {
                    const index = await h.getFileHandle("_index.json");
                    entries = JSON.parse(await (await index.getFile()).text());
                } catch (error) {
                    if ((error as DOMException).name === "NotFoundError" || (error as DOMException).name === "NotReadableError" ||
                        error instanceof SyntaxError) return null;
                    throw error;
                }
                if (!Array.isArray(entries)) throw new Error("Replay manifest is not an array: " + typeof entries);
                const records = entries.filter(e => typeof e?.name === "string" && e.name.startsWith("[SAVE] ") && !ids.includes(e.id));
                if (records.length > 1) throw new Error("Manual save created multiple new entries.");
                const record = records[0];
                if (record && (record.keep !== true || typeof record.id !== "string" || !record.id ||
                    !Number.isFinite(record.timestamp))) {
                    const fields = { id: record.id, name: record.name, keep: record.keep, timestamp: record.timestamp };
                    throw new Error("Invalid published replay manifest entry (" + typeof record + "): " + JSON.stringify(fields));
                }
                return record ?? null;
            }, previous);
            if (!entry) await new Promise(resolve => setTimeout(resolve, 200));
        }
    } finally { await dir.dispose(); }
    if (!entry || !entry.keep || !entry.id || !entry.name) throw new Error("Manual save never committed its named manifest entry.");
    console.log("save gate: committed manual entry " + JSON.stringify({ id: entry.id, name: entry.name, keep: entry.keep, timestamp: entry.timestamp }) + "; checking its saved world");
    const stored = await page.evaluate(async ({ entry, yard, build }) => {
        const d = (window as any).__ra2debug, g = d.game, s = d.gameScreen;
        const save = await s.replayManager.loadReplay(entry), w = save.worldState;
        const o = w?.objects?.find((v: any) => v.id === yard.id), p = w?.players?.find((v: any) => v.index === yard.slot);
        if (!p || !o?.spawned || o.name !== yard.name || o.ownerIndex !== yard.slot ||
            o.position?.rx !== yard.rx || o.position?.ry !== yard.ry ||
            !Number.isFinite(p.credits) || !Number.isSafeInteger(save.finishedTick) ||
            save.finishedTick <= 0 || w.tick !== save.finishedTick ||
            !save.modHash || !save.engineVersion || save.modHash !== s.engineModHash ||
            save.engineVersion !== s.engineVersion || save.gameId !== s.replay.gameId ||
            save.gameTimestamp !== s.replay.gameTimestamp || save.gameOpts?.mapName !== g.gameOpts.mapName) {
            throw new Error("Durable save lacks the correct content, tick, player, yard or founding tile.");
        }
        if (build) {
            const onDisk = save.extensionState?.players?.find((v: any) => v.playerListIndex === yard.slot)?.productionState
                ?.queues?.find((q: any) => q.type === build.held.type);
            if (JSON.stringify(onDisk) !== JSON.stringify(build.held)) throw new Error("Saved file lost the partially paid queue");
        }
        const stamp: Stamp = { gameId: save.gameId, timestamp: save.gameTimestamp, map: save.gameOpts.mapName,
            identity: save.modHash, version: save.engineVersion, slot: yard.slot, credits: p.credits, yard };
        return { id: entry.id as string, name: entry.name as string, tick: save.finishedTick as number, stamp };
    }, { entry, yard, build });
    console.log(`saved live ${seed.mcv} → ${yard.name}#${yard.id} at tick ${stored.tick}`);
    // Leave the original session normally before the cold reload so background
    // auto-resume cannot be mistaken for successful Load Game. This quit is
    // NEVER accepted as the game's outcome; the final result must follow sale.
    await openPause(page);
    console.log("save gate: leaving original session before a cold reload");
    await menuButton(page, "GUI:AbortMission");
    await menuButton(page, "GUI:Quit");
    await page.waitForFunction(() => (window as any).__ra2debug?.mainMenuController?.getCurrentScreen?.()?.constructor?.name === "ScoreScreen",
        undefined, { timeout: liveTimeout });
    await page.waitForFunction(() => {
        const screen=(window as any).__ra2debug?.mainMenuController?.getCurrentScreen?.();
        return screen && document.querySelector(".game-result")?.textContent === screen.strings.get("gui:gameresultaborted");
    }, undefined, {timeout:liveTimeout});
    console.log("save gate: original session closed, reloading Home");
    await page.reload({ waitUntil: "domcontentloaded", timeout: loadTimeout });
    await page.waitForFunction(() => (window as any).__ra2debug?.mainMenuController?.getCurrentScreen?.()?.constructor?.name === "HomeScreen",
        undefined, { timeout: loadTimeout });
    await page.evaluate(() => {
        const c = (window as any).__ra2debug.mainMenuController;
        const b = c.mainMenu.sidebarButtonsRawConfigs.find((b: any) => b.label === "Load Game" && !b.disabled);
        if (!b) throw new Error("Home menu lacks Load Game.");
        b.onClick();
    });
    await page.waitForFunction(id => {
        const s = (window as any).__ra2debug?.mainMenuController?.getCurrentScreen?.();
        return s?.constructor?.name === "LoadGameScreen" && s.availableSaves?.some((v: any) => v.id === id);
    }, stored.id, { timeout: liveTimeout });
    // Double-click the exact persisted row, not Replay playback or a freshly
    // spawned match. Refuse ambiguity rather than accepting a different save.
    const byName = page.getByText(stored.name, { exact: true }).and(page.locator(".replay-list .replay-name"));
    if (await byName.count() !== 1) throw new Error("Saved row is missing or ambiguous.");
    console.log("save gate: opening exact persisted row in Load Game");
    await byName.dblclick({ timeout: 15_000 });
    await page.waitForFunction(data => {
        const d = (window as any).__ra2debug, s = d?.gameScreen;
        if (s?.gameTurnMgr?.getErrorState?.()) throw new Error("Restored turn manager entered an error state.");
        return d?.game?.currentTick >= data.tick && s?.replay?.gameTimestamp === data.time &&
            s?.gameTurnMgr?.isResuming?.() === false && d.game.getWorld().hasObjectId(data.id);
    }, { tick: stored.tick, time: stored.stamp.timestamp, id: yard.id }, { timeout: loadTimeout });
    console.log("save gate: fresh game caught up; checking world against disk and selling restored yard");
    const finished = build ? await finishRestoredBuild(page, build, stored.stamp.credits) : undefined;
    if (finished) console.log("production gate: exact held queue restored and completed " + JSON.stringify(finished));
    const expectedFunds = finished?.ready.credits ?? stored.stamp.credits;
    const resumed = await page.evaluate(({ stamp, ai, soldAction, expectedFunds }) => {
        const d = (window as any).__ra2debug, g = d.game, s = d.gameScreen, p = d.localPlayer;
        const o = g.getObjectById(stamp.yard.id), foe = g.playerList.getCombatants().find((p: any) => p.playerListIndex === ai);
        const own = p.getOwnedObjects(true).filter((v: any) => v.isBuilding() && !v.rules.insignificant || g.rules.general.baseUnit.includes(v.name));
        if (String(s.replay.gameId) !== String(stamp.gameId) || s.replay.gameTimestamp !== stamp.timestamp ||
            s.replay.modHash !== stamp.identity || s.replay.engineVersion !== stamp.version ||
            g.gameOpts.mapName !== stamp.map || p.playerListIndex !== stamp.slot || p.credits !== expectedFunds ||
            !foe?.isAi || foe.defeated || own.length !== 1 || own[0] !== o || !o?.isSpawned ||
            o.name !== stamp.yard.name || o.owner !== p || o.tile.rx !== stamp.yard.rx || o.tile.ry !== stamp.yard.ry ||
            !s.playerUi.sellMode.isRefundableObject(o)) throw new Error("Restored match disagrees with the persisted yard/house/credits/content.");
        const tick = g.currentTick;
        const sales = s.replay.actionRecords.filter((r: any) => r.actionType === soldAction).length;
        if (sales !== 0) throw new Error("Starting disposable match already contained a sell order.");
        // This is the *actual HUD* sell-mode click handler and emits its normal
        // event to CombatantUi, which queues ActionType.SellObject. No direct
        // action.process(), hit-point edits, asset removal, or game.end().
        d.helpers.activateSellMode();
        if (!d.helpers.isSellModeActive()) throw new Error("Normal sell mode did not activate.");
        s.playerUi.sellMode.execute({ tile: o.tile, gameObject: o }, false);
        return { tick };
    }, { stamp: stored.stamp, ai: seed.ai, soldAction: ActionType.SellObject, expectedFunds });
    console.log("outcome gate: recorded HUD input submitted; waiting for actual defeat");
    const outcome = await page.waitForFunction(({ human, ai, order, after, yardId }) => {
        const d = (window as any).__ra2debug, g = d?.game, s = d?.gameScreen;
        if (!g || g.status !== 2) return false; // GameStatus.Ended; not a score screen reached by Quit
        const players = g.playerList.getAll(), p = players.find((v: any) => v.playerListIndex === human);
        const foe = players.find((v: any) => v.playerListIndex === ai);
        const recorded = s.replay?.actionRecords?.some((r: any) => r.actionType === order && r.tick >= after);
        if (!p?.defeated || !foe?.isAi || foe.defeated || !recorded || g.getWorld().hasObjectId(yardId) ||
            g.playerList.getCombatants().length !== 1 || g.playerList.getCombatants()[0] !== foe ||
            g.alliances.getHostilePlayers().length !== 0) throw new Error("Ended without the restored player's recorded sale and sole surviving AI.");
        return g.currentTick;
    }, { human: seed.player, ai: seed.ai, order: ActionType.SellObject, after: resumed.tick, yardId: yard.id }, { timeout: liveTimeout });
    const endedTick = await outcome.jsonValue() as number;
    console.log("outcome gate: game ended; waiting for normal score screen");
    await page.waitForFunction(() => (window as any).__ra2debug?.mainMenuController?.getCurrentScreen?.()?.constructor?.name === "ScoreScreen",
        undefined, { timeout: liveTimeout });
    await page.waitForFunction(() => {
        const screen=(window as any).__ra2debug?.mainMenuController?.getCurrentScreen?.();
        return screen && document.querySelector(".game-result")?.textContent === screen.strings.get("gui:gameresultdefeat");
    }, undefined, {timeout:liveTimeout});
    const report: SaveOutcomeReport = { map: stored.stamp.map, checkpointId: stored.id, savedTick: stored.tick,
        resumedTick: finished?.restoreTick ?? resumed.tick, endedTick, yard, savedCredits: stored.stamp.credits,
        winningAiSlot: seed.ai, result: "local-defeat", ...(finished ? { production: finished } : {}) };
    console.log("PASS: saved skirmish, cold-loaded its yard, resumed play and reached the real local-defeat score screen: " + JSON.stringify(report));
    return report;
}
