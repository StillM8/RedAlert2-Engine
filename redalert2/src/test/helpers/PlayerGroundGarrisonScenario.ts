import {occupiedGarrisonCheckpoint} from "./OccupiedGarrisonCheckpoint";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {GarrisonBuildingTask} from "@/game/gameobject/task/GarrisonBuildingTask";
import {MoveInsideTask} from "@/game/gameobject/task/move/MoveInsideTask";
import {EventType} from "@/game/event/EventType";

export function playerGroundGarrison(elite=false,resume?:Replay,neutral=false,mixedCrate?:"ordinary"|"special"){
    const b=occupiedGarrisonCheckpoint(neutral,resume,elite,mixedCrate),actor=b.entrants[0],rival=b.entrants[1],host=b.host;
    const entered:number[]=[];
    b.game.events.subscribe(EventType.EnterObject,e=>{if(e.target===host)entered.push(b.game.currentTick);});
    function view(){
        const task=actor.unitOrderTrait.getCurrentTask(),desc=task?.getDeterministicState(),child=task?.children?.[0],move=actor.moveTrait;
        return {battle:b.read(),rng:b.game.prng.getHash(),rngIndex:b.game.prng.captureState().index,
            actor:{id:actor.id,tile:[actor.tile.rx,actor.tile.ry],limbo:!!actor.limboData,inTransport:actor.limboData?.inTransport===true,occupied:b.game.map.getObjectsOnTile(actor.tile).includes(actor)},
            order:desc?.type??null,parent:task?.constructor===GarrisonBuildingTask,child:child?.constructor===MoveInsideTask,
            last:desc?.lastOutsideTile??null,path:desc?.children?.[0]?.path??null,
            waypoint:move.currentWaypoint?child?.path?.indexOf(move.currentWaypoint)??-1:null,
            reservations:(move.reservedPathNodes??[]).map((node:any)=>child?.path?.indexOf(node)??-1)};
    }
    return {...b,actor,rival,entered,view,
        begin:()=>b.actions.orderUnits([actor.id],OrderType.Occupy,host.id),
        release:()=>b.actions.orderUnits([host.id],OrderType.Deploy,host.id),
        advance(tick:number){const rows:ReturnType<typeof view>[]=[];while(b.game.currentTick<tick){b.step();rows.push(view());}return rows;},
        repeat(s:unknown){const game=b.game as any,random=game.generateRandom,int=game.generateRandomInt;let draws=0;
            game.generateRandom=function(...args:any[]){draws++;return random.apply(this,args);};game.generateRandomInt=function(...args:any[]){draws++;return int.apply(this,args);};
            try{b.restore(s);b.restore(s);return draws;}finally{game.generateRandom=random;game.generateRandomInt=int;}}
    };
}
