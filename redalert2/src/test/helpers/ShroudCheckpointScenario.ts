import { Replay } from "@/network/gamestate/Replay";
import { radarCheckpointScenario } from "./RadarCheckpointScenario";

/** Two actual competing houses and a drive-locomotor scout. Neither house owns a SpySat. */
export function shroudCheckpointScenario(replay?: Replay) {
    const g = radarCheckpointScenario("jammer", replay);
    const state = () => ({
        tick: g.game.currentTick, hash: g.game.getHash(), shroudHash: g.game.mapShroudTrait.getHash(),
        cell: [g.moveActor.tile.rx, g.moveActor.tile.ry],
        explored: [g.blue, g.amber].map(p => g.game.mapShroudTrait.getPlayerShroud(p).captureState().tiles
            .filter((v:number) => (v & 7) === 2).length),
    });
    const advance = (to:number) => {
        const rows:ReturnType<typeof state>[]=[];
        while(g.game.currentTick < to){g.step(); rows.push(state());}
        return rows;
    };
    return {...g, state, advance, scout:()=>g.move(31,24)};
}
