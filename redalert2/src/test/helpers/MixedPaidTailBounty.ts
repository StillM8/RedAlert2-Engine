import {paidExitScenario} from "./PaidInfantryExitScenario";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {OrderType} from "@/game/order/OrderType";
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
export function mixedPaidTailBounty(eligible:boolean,offset:number){
    const make=(resume?:Replay)=>paidExitScenario("infantry",resume,"ordinary",undefined,undefined,eligible),a=make();
    let b:ReturnType<typeof make>|undefined;
    try{
        a.step(10);a.order();a.until(()=>a.units().length===1);const born=a.game.currentTick;a.step(offset);
        const start=a.view(),r=new Replay();r.unserialize(a.save());b=make(r);b.step(a.game.currentTick);
        const initial=same(start,b.view())&&same(captureWorldState(a.game),captureWorldState(b.game))&&same(captureExtensionState(a.game),captureExtensionState(b.game));
        const draws=b.repeat(r.worldState);let all=true,paired=0,release:number|null=null,settle:number|null=null;const end=born+18;
        const step=()=>{a.step();b!.step();paired++;if(!same(a.view(),b!.view()))all=false;const v=a.view();if(!v.factory.delivering&&release===null)release=v.tick;if(!v.unit?.task&&settle===null)settle=v.tick;};
        if(!start.factory.delivering)release=start.tick;
        while(a.game.currentTick<end)step();
        const target=a.game.getPlayerByName("Amber").getOwnedObjects().find(o=>o.name==="DEPOT"&&o.tile.rx===27)!;
        for(const g of [a,b])g.api.orderUnits([g.units()[0].id],OrderType.Attack,target.id);
        let removed=0,credit=0;
        while(a.game.currentTick<end+120){step();if(!a.game.world.hasObjectId(target.id)&&!removed)removed=a.game.currentTick;if(a.local.credits!==925&&!credit)credit=a.game.currentTick;}
        const done=a.view(),after={wallet:done.credits,built:done.built,id:done.unit?.id,price:done.unit?.purchaseValue,births:a.births.length,kills:a.local.getUnitsKilled(),targetGone:!a.game.world.hasObjectId(target.id)};
        return {eligible,offset,born,start:{tick:start.tick,id:start.unit?.id,price:start.unit?.purchaseValue,wallet:start.credits,phase:(start.unit?.task as any)?.phase,kind:start.unit?.task?.type},paired,release,settle,removed,credit,
            initial,all,draws,after,world:same(captureWorldState(a.game),captureWorldState(b.game)),ext:same(captureExtensionState(a.game),captureExtensionState(b.game))};
    }finally{b?.dispose();a.dispose();}
}
