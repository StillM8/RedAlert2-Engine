import {buildLimitGroupBattle as make} from "./PhobosBuildLimitGroup";
import {Replay} from "@/network/gamestate/Replay";
import {OrderType} from "@/game/order/OrderType";
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
export function mixedVehicleTailGroup(profile:string,offset:number){
    const cfg={smallFactory:true,cap:3,enemyTruck:true,stock:profile==="stock"||profile==="npatch",npatch:profile==="npatch"||profile==="combined"};
    const a=make(cfg);let b:ReturnType<typeof make>|undefined;
    try{
        a.step(5);a.orderBuy("SCOUT");a.wait(()=>a.owned("SCOUT").length===1);const born=a.game.currentTick,id=a.owned("SCOUT")[0].id;
        a.step(offset);const first=a.read(),actor=a.owned("SCOUT")[0],task=actor.unitOrderTrait.getCurrentTask()?.getDeterministicState() as any;
        const r=new Replay();r.unserialize(a.snap());b=make(cfg,r);b.step(a.game.currentTick);
        const initial=same(a.state(),b.state())&&same(a.read(),b.read());let equal=true,paired=0,settle=0;
        const step=()=>{a.step();b!.step();paired++;if(!same(a.read(),b!.read()))equal=false;};
        while(actor.unitOrderTrait.hasTasks())step();settle=a.game.currentTick;
        for(const g of [a,b])g.orderBuy("TRUCK");for(let n=0;n<10;n++)step();
        const partial=a.read(),spent=partial.items[0]?.paid??null;
        for(const g of [a,b])g.actions.orderUnits([g.controller!.id],OrderType.Attack,g.enemy!.id);
        let afterCapture=0;for(let n=0;n<40&&!afterCapture;n++){step();if(a.enemy?.owner===a.local)afterCapture=a.game.currentTick;}
        step();step();const captured=a.read();
        while(a.game.currentTick<born+140)step();
        const end=a.read(),live=end.units.find(o=>o.id===id);
        return {profile,offset,born,begin:{tick:first.tick,id,kind:task.type,phase:task.phase,price:task.price,wallet:first.wallet},initial,paired,equal,settle,
            partial:{tick:partial.tick,wallet:partial.wallet,spent,items:partial.items.length},captured:{tick:afterCapture,wallet:captured.wallet,queue:captured.queue,weight:captured.liveWeight,units:captured.units.length},
            end:{wallet:end.wallet,queue:end.queue,weight:end.liveWeight,units:end.units.length,paid:live?.paid,actorId:live?.id,actorHP:live?.hp},state:same(a.state(),b.state())};
    }finally{b?.dispose();a.dispose();}
}
