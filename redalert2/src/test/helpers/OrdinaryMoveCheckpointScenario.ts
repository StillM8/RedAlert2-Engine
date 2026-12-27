import {radarCheckpointScenario,type GroundMovementFixture} from "./RadarCheckpointScenario";
import {Replay} from "@/network/gamestate/Replay";
import {MoveTask} from "@/game/gameobject/task/move/MoveTask";
export type MoveCheckpointKind=GroundMovementFixture|"original";
export function ordinaryMoveCheckpointScenario(kind:MoveCheckpointKind,resume?:Replay){
    // The original failing radar-VAN scenario remains unchanged. The other
    // authored skirmishes use a genuine SpySat provider for each house: the
    // map is already known, so the independent shroud rollback gap cannot
    // influence this movement/reservation experiment.
    const g=radarCheckpointScenario("jammer",resume,kind==="original"?undefined:kind);
    const a=g.moveActor as any;
    const state=()=>{
        const m=a.moveTrait,t=a.unitOrderTrait.getCurrentTask(),path=t?.path;
        const node=(n:any)=>n?{rx:n.tile.rx,ry:n.tile.ry,ownBridge:Object.prototype.hasOwnProperty.call(n,"onBridge"),bridge:n.onBridge?.id??n.onBridge??null}:null;
        return {tick:g.game.currentTick,hash:g.game.getHash(),objectHash:a.getHash(),radarHash:g.worldRadar.getHash(),
            shroudHash:g.game.mapShroudTrait.getHash(),id:a.id,cell:[a.tile.rx,a.tile.ry],position:a.position.worldPosition.toArray(),
            subCell:a.position.subCell,desiredSubCell:a.position.desiredSubCell,direction:a.direction,zone:a.zone,
            task: t ? JSON.parse(JSON.stringify(t.getDeterministicState())) : null,ordinary:t?.constructor===MoveTask,
            move:JSON.parse(JSON.stringify(m.captureState())),waypoint:node(m.currentWaypoint),reservations:m.reservedPathNodes.map(node),
            waypointIndex:path?.indexOf(m.currentWaypoint)??-1,reservedIndices:m.reservedPathNodes.map((n:any)=>path?.indexOf(n)??-1),
            sharedLinePath:!!path&&t.targetLinesConfig.pathNodes===path,
            occupied:g.game.map.tiles.getAll().filter((tile:any)=>g.game.map.tileOccupation.isTileOccupiedBy(tile,a)).map((tile:any)=>[tile.rx,tile.ry])};
    };
    return {...g,state,actor:a,readReplay:()=>{const r=new Replay();r.unserialize(g.snapshot());return r;}};
}
