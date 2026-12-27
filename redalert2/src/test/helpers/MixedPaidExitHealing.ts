import {paidExitScenario} from "./PaidInfantryExitScenario";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
export function mixedPaidExitHealing(cap:string){
    const a=paidExitScenario("infantry",undefined,"ordinary",cap);let b:typeof a|undefined;
    try{
        a.step(10);a.order();a.until(()=>a.units().length===1);const birth=a.game.currentTick;a.step(8);
        const pending=a.view(),r=new Replay();r.unserialize(a.save());b=paidExitScenario("infantry",r,"ordinary",cap);b.step(a.game.currentTick);
        const initial=JSON.stringify(pending)===JSON.stringify(b.view()),draws=b.repeat(r.worldState);
        let paired=0,equal=true,prev=pending.unit!.hp,clear=0,settled=0;
        const changes:number[][]=[];
        while(a.game.currentTick<480){
            a.step();b.step();const x=a.view(),y=b.view();paired++;
            if(JSON.stringify(x)!==JSON.stringify(y))equal=false;
            if(!x.unit!.inside&&!clear)clear=x.tick;if(!x.unit!.task&&!settled)settled=x.tick;
            if(prev!==x.unit!.hp){changes.push([x.tick,x.unit!.hp]);prev=x.unit!.hp;}
        }
        const world=JSON.stringify(captureWorldState(a.game))===JSON.stringify(captureWorldState(b.game)),ext=JSON.stringify(captureExtensionState(a.game))===JSON.stringify(captureExtensionState(b.game)),end=a.view();
        return {cap,birth,snapshot:pending.tick,pending:pending.unit!.task.type,id:pending.unit!.id,price:pending.unit!.purchaseValue,startingHP:pending.unit!.hp,clear,settled,draws,paired,equal,initial,world,ext,changes,
            end:{id:end.unit!.id,hp:end.unit!.hp,credits:end.credits,built:end.built,location:end.unit!.tile,empty:end.production.size===0,births:end.births.length}};
    }finally{b?.dispose();a.dispose();}
}
