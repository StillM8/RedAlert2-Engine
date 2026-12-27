import {Replay} from "@/network/gamestate/Replay";
import {scatterCheckpointScenario} from "./ScatterCheckpointScenario";
import {TurnTask} from "@/game/gameobject/task/TurnTask";
export function scatterTurnCheckpointScenario(resume?:Replay){
    const g=scatterCheckpointScenario("drive",resume);
    const read=()=>{
        const task=g.actor.unitOrderTrait.getCurrentTask(),moveChild=(task?.children?.[0] as any);
        const base=g.read();
        return {...base,direction:g.actor.direction,spin:g.actor.spinVelocity,
            concreteTurn:moveChild?.children?.[0]?.constructor===TurnTask,
            locomotorClass:g.actor.moveTrait.locomotor?.constructor.name??null,
            waypointAlias:!!moveChild?.path&&moveChild.path[base.waypointIndex]===g.actor.moveTrait.currentWaypoint};
    };
    const advance=(tick:number)=>{const records:ReturnType<typeof read>[]=[];while(g.game.currentTick<tick){g.step();records.push(read());}return records;};
    return {...g,read,advance};
}
