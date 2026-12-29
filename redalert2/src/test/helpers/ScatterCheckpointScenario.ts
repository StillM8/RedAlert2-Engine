import {radarCheckpointScenario} from "./RadarCheckpointScenario";
import {Replay} from "@/network/gamestate/Replay";
import {ScatterTask} from "@/game/gameobject/task/ScatterTask";
import {MoveTask} from "@/game/gameobject/task/move/MoveTask";

export type ScatterCheckpointKind="drive"|"foot";
export function scatterCheckpointScenario(kind:ScatterCheckpointKind,resume?:Replay,autonomous=false) {
    const g=radarCheckpointScenario("jammer",resume,kind,autonomous?0.02:undefined,autonomous);
    const actor=g.moveActor,clone=(v:any)=>JSON.parse(JSON.stringify(v));
    const read=()=>{
        const m=actor.moveTrait,t=actor.unitOrderTrait.getCurrentTask(),child=t?.children?.[0] as any;
        const path=child?.path;
        return {tick:g.game.currentTick,hash:g.game.getHash(),objectHash:actor.getHash(),
            rng:g.game.prng.getHash(),rngIndex:g.game.prng.captureState().index,actor:actor.id,
            position:actor.position.worldPosition.toArray(),cell:[actor.tile.rx,actor.tile.ry],
            subCell:actor.position.subCell,desiredSubCell:actor.position.desiredSubCell,owner:actor.owner.name,
            task:t?clone(t.getDeterministicState()):null,order:clone(actor.unitOrderTrait.captureState()),
            concrete:t?.constructor===ScatterTask&&child?.constructor===MoveTask,
            move:clone(m.captureState()),waypointIndex:path?.indexOf(m.currentWaypoint)??-1,
            reservedIndices:m.reservedPathNodes.map((n:any)=>path?.indexOf(n)??-1),
            sharedLinePath:!!path&&child.targetLinesConfig.pathNodes===path,
            occupied:g.game.map.tiles.getAll().filter((tile:any)=>g.game.map.tileOccupation.isTileOccupiedBy(tile,actor)).map((tile:any)=>[tile.rx,tile.ry])};
    };
    const advance=(tick:number)=>{const rows:ReturnType<typeof read>[]=[];while(g.game.currentTick<tick){g.step();rows.push(read());}return rows;};
    return {...g,actor,read,advance,readReplay:()=>{const r=new Replay();r.unserialize(g.snapshot());return r;}};
}
