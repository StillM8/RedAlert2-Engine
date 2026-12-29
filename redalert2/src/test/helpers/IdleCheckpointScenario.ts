import { Replay } from "@/network/gamestate/Replay";
import { radarCheckpointScenario } from "./RadarCheckpointScenario";

/** A complete authored two-house game. One normal infantryman, no enemy acquisition;
 * IdleActionFrequency=.02 minutes gives a nonzero countdown and repeated PRNG draws. */
export function idleCheckpointScenario(replay?: Replay) {
    const g = radarCheckpointScenario("jammer", replay, "foot", 0.02);
    const actor = g.moveActor;
    const observe = () => ({
        tick: g.game.currentTick, hash: g.game.getHash(), objectHash: actor.getHash(),
        rngHash: g.game.prng.getHash(), rngIndex: g.game.prng.captureState().index,
        cell: [actor.tile.rx, actor.tile.ry], hasTask: actor.unitOrderTrait.hasTasks(),
        idleHash: actor.idleActionTrait.getHash(), due: actor.idleActionTrait.actionDueThisTick(),
    });
    const advance = (tick:number) => {
        const trace:ReturnType<typeof observe>[] = [];
        while (g.game.currentTick < tick) {g.step(); trace.push(observe());}
        return trace;
    };
    return {...g,observe,advance};
}
