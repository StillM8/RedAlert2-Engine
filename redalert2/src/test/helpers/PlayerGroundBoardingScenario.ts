import {hiddenAreaBattle} from "./AresTunnelContainmentBattle";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {EventType} from "@/game/event/EventType";
import {EnterTransportTask} from "@/game/gameobject/task/EnterTransportTask";
import {MoveInsideTask} from "@/game/gameobject/task/move/MoveInsideTask";
export function playerGroundBoarding(stock:boolean,resume?:Replay,lift=false){
    const b=hiddenAreaBattle({stock,lift},resume);
    const id=b.cargoRead().rider.id,hostId=b.cargoRead().carrier.id;
    const rider=b.game.world.getObjectById(id) as any, host=b.game.world.getObjectById(hostId) as any;
    const boarded:number[]=[];
    b.game.events.subscribe(EventType.EnterTransport,e=>{if(e.target===host)boarded.push(b.game.currentTick);});
    function read(){
        const task=rider.unitOrderTrait.getCurrentTask(),child=task?.children?.[0],move=rider.moveTrait;
        return {tick:b.game.currentTick,hash:b.game.getHash(),rng:b.game.prng.getHash(),rngIndex:b.game.prng.captureState().index,
            cargo:b.cargoRead(),task:task?.getDeterministicState?.()?.type??null,child:child?.constructor===MoveInsideTask,
            parent:task?.constructor===EnterTransportTask,waypoint:move.currentWaypoint?child?.path?.indexOf(move.currentWaypoint)??-1:null,
            reservations:(move.reservedPathNodes??[]).map((node:any)=>child?.path?.indexOf(node)??-1)};
    }
    return {...b,rider,host,read,boarded,
        begin:()=>b.actions.orderUnits([id],OrderType.EnterTransport,hostId),
        release:()=>b.actions.orderUnits([hostId],OrderType.DeploySelected),
        advance(tick:number){const a:ReturnType<typeof read>[]=[];while(b.game.currentTick<tick){b.step();a.push(read());}return a;},
        repeat(s:unknown){const game=b.game as any,random=game.generateRandom,int=game.generateRandomInt;let draws=0;
            game.generateRandom=function(...args:any[]){draws++;return random.apply(this,args);};
            game.generateRandomInt=function(...args:any[]){draws++;return int.apply(this,args);};
            try{b.restore(s);b.restore(s);return draws;}finally{game.generateRandom=random;game.generateRandomInt=int;}}
    };
}
