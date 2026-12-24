// A real, partially paid factory item, not a constructed snapshot. Pause through
// the sidebar so the point of comparison is stable even on a busy test machine.
import type { Page } from "@playwright/test";
import { clickLogicalViewportPoint } from "./playtest-pointer";
import { QueueStatus, QueueType, type ProductionQueueState } from "../src/game/player/production/ProductionQueue";
import { ActionType } from "../src/game/action/ActionType";

export interface LiveBuild {
    name: string;
    beforeCredits: number;
    held: ProductionQueueState;
}

async function clickCameo(page: Page, name: string, button: "left" | "right") {
    const point = await page.evaluate(name => (window as any).__ra2debug.helpers.getSidebarTechnoClickPointByName(name), name);
    await clickLogicalViewportPoint(page, point, button);
}

export async function beginPartialBuild(page: Page): Promise<LiveBuild> {
    const start = await page.waitForFunction(() => {
        const d = (window as any).__ra2debug;
        const items = d?.gameScreen?.playerUi?.sidebarModel?.tabs?.flatMap((t: any) => t.items) ?? [];
        const power = items.find((i: any) => !i.disabled && ["GAPOWR", "NAPOWR", "YAPOWR"].includes(i.target?.rules?.name));
        return power && { name: power.target.rules.name, beforeCredits: d.localPlayer.credits };
    }, undefined, { timeout: 45_000 });
    const { name, beforeCredits } = await start.jsonValue() as {name: string; beforeCredits: number};
    await clickCameo(page, name, "left");
    await page.waitForFunction(({ type, name, status }) => {
        const q = (window as any).__ra2debug.localPlayer.production.getQueue(type), item = q.getFirst();
        return q.status === status && item?.rules?.name === name && item.progress > 0 && item.progress < 1 && item.creditsSpent > 0;
    }, { type: QueueType.Structures, status: QueueStatus.Active, name }, { timeout: 40_000, polling: 33 });
    await clickCameo(page, name, "right");
    const heldHandle = await page.waitForFunction(({ type, name, status, beforeCredits, order }) => {
        const d = (window as any).__ra2debug, q = d.localPlayer.production.getQueue(type), item = q.getFirst();
        if (q.status !== status || item?.rules?.name !== name) return false;
        if (!(item.progress > 0 && item.progress < 1 && item.creditsSpent > 0) || d.localPlayer.credits >= beforeCredits ||
            d.gameScreen.replay.actionRecords.filter((r: any) => r.actionType === order).length < 2)
            throw new Error("Production did not record normal start/hold commands and a partially paid item");
        return q.captureState();
    }, { type: QueueType.Structures, status: QueueStatus.OnHold, name, beforeCredits, order: ActionType.UpdateQueue }, { timeout: 40_000 });
    return { name, beforeCredits, held: await heldHandle.jsonValue() as ProductionQueueState };
}

export async function finishRestoredBuild(page: Page, build: LiveBuild, savedCredits: number) {
    const atRestore = await page.evaluate(({ type, build, savedCredits, order }) => {
        const d = (window as any).__ra2debug, q = d.localPlayer.production.getQueue(type);
        if (JSON.stringify(q.captureState()) !== JSON.stringify(build.held) || d.localPlayer.credits !== savedCredits)
            throw new Error("Restored structure queue or funds differ from the exact partially paid, held snapshot");
        return { tick: d.game.currentTick, priorOrders: d.gameScreen.replay.actionRecords.filter((r: any) => r.actionType === order).length };
    }, { type: QueueType.Structures, order: ActionType.UpdateQueue, build, savedCredits });
    await clickCameo(page, build.name, "left");
    const done = await page.waitForFunction(({ type, name, status, order, before, savedCredits }) => {
        const d = (window as any).__ra2debug, q = d.localPlayer.production.getQueue(type), item = q.getFirst();
        if (d.gameScreen.gameTurnMgr?.getErrorState?.()) throw new Error("Resumed production turn failed");
        if (q.status !== status || item?.rules?.name !== name) return false;
        if (item.progress !== 1 || item.creditsSpent !== item.creditsEach || d.localPlayer.credits >= savedCredits ||
            d.game.currentTick <= before.tick ||
            d.gameScreen.replay.actionRecords.filter((r: any) => r.actionType === order).length <= before.priorOrders)
            throw new Error("Resumed queue did not complete through the recorded sidebar order");
        return { tick: d.game.currentTick, credits: d.localPlayer.credits, paid: item.creditsSpent };
    }, { type: QueueType.Structures, status: QueueStatus.Ready, name: build.name, order: ActionType.UpdateQueue,
        before: atRestore, savedCredits }, { timeout: 120_000, polling: 100 });
    return { name: build.name, heldProgress: build.held.items[0].progress, heldPaid: build.held.items[0].creditsSpent,
        restoreTick: atRestore.tick, ready: await done.jsonValue() as { tick: number; credits: number; paid: number } };
}
