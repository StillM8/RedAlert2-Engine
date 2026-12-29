import { expect, test } from "bun:test";
import { BotManager } from "@/game/BotManager";
import { GameEventBus } from "@/game/GameEventBus";
import { ActionQueue } from "@/game/action/ActionQueue";
import { BoxedVar } from "@/util/BoxedVar";

// An authored prop-only house and a real match AI are both isAi. Only the latter
// is a lobby bot. A bot allowed to resign can destroy a mission's tagged targets.
function exercise(campaignMode: boolean) {
    const actors = [{ name: "Targets", isAi: true, country: { name: "Observer" }, production: {} }];
    const trace: string[] = [];
    const queue = new ActionQueue();
    const factory = { create: (actor: typeof actors[number]) => {
        trace.push("created");
        return {
            name: actor.name, setDebugMode() {}, setGameApi() {}, setActionsApi() {}, setProductionApi() {}, setLogger() {},
            onGameStart() { trace.push("started"); },
            onGameEvent() {},
            onGameTick() {
                if (trace.includes("resignation queued")) return;
                trace.push("resignation queued");
                queue.push({ process: () => trace.push("assets removed"), print: () => "" } as any);
            },
        };
    } };
    const game = { campaignMode, currentTick: 0, getCombatants: () => actors, getPlayerByName: () => actors[0],
        events: new GameEventBus(), map: {}, rules: {} };
    const bots = new BotManager({}, queue, factory, new BoxedVar(0), undefined);
    try {
        bots.init(game);
        bots.update(game); game.currentTick++; bots.update(game);
        return trace;
    } finally { bots.dispose(); }
}
test("campaign houses never receive skirmish bots or their resignation orders", () => {
    expect(exercise(true)).toEqual([]);
});
test("ordinary skirmish AI still starts and processes queued actions on the next tick", () => {
    expect(exercise(false)).toEqual(["created", "started", "resignation queued", "assets removed"]);
});
