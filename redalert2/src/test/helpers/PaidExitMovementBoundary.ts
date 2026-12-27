import {paidExitScenario as scenario} from "./PaidInfantryExitScenario";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {Replay} from "@/network/gamestate/Replay";
const clone=(v:any)=>JSON.parse(JSON.stringify(v));
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
export function paidMovementBoundary(){
    const a=scenario();try{
        a.step(10);a.order();a.until(()=>a.units().length===1);a.step(8);
        const id=a.units()[0].id,world=captureWorldState(a.game),ext=captureExtensionState(a.game),serialized=a.save();
        const variants=["omitted set","omitted row","duplicate","disabled","velocity","waypoint","reservation layer","both production and move"],rows=[];
        for(const name of variants){
            const bad=clone(ext),target=bad.moveStates.find((r:any)=>r.objectId===id);
            if(name==="omitted set")delete bad.moveStates;
            if(name==="omitted row")bad.moveStates=bad.moveStates.filter((r:any)=>r!==target);
            if(name==="duplicate")bad.moveStates.push(clone(target));
            if(name==="disabled"||name==="both production and move")target.state.disabled=true;
            if(name==="velocity")target.state.velocity.z++;
            if(name==="waypoint")target.state.currentWaypoint.ry++;
            if(name==="reservation layer")target.state.pathIdentity.reservationLayers[0]="false";
            if(name==="both production and move")bad.players.find((p:any)=>p.playerListIndex===a.local.playerListIndex).productionState.productionEnabled=false;
            let direct="";try{restoreExtensionState(a.game,bad,{strict:true,superWeaponWorld:a.game});}catch(e){direct=String(e);}
            const directSame=same(world,captureWorldState(a.game))&&same(ext,captureExtensionState(a.game));
            const r=new Replay();r.unserialize(serialized);r.extensionState=bad;const w=clone(world);w.players.find((p:any)=>p.index!==a.local.playerListIndex).credits+=73;r.worldState=w;
            const cold=scenario("infantry",r);let coldError="",coldSame=false;
            try{try{cold.step(a.game.currentTick);}catch(e){coldError=String(e);}coldSame=same(captureWorldState(cold.game),world)&&same(captureExtensionState(cold.game),ext);}finally{cold.dispose();}
            rows.push({name,direct,coldError,directSame,coldSame});
        }
        const r=new Replay();r.unserialize(serialized);const good=scenario("infantry",r);try{good.step(a.game.currentTick);const matched=same(captureWorldState(good.game),world)&&same(captureExtensionState(good.game),ext);a.step(30);good.step(30);return {rows,matched,continuation:same(a.view(),good.view()),id,tick:r.finishedTick,credits:good.local.credits};}finally{good.dispose();}
    }finally{a.dispose();}
}

export function paidBuildHistoryBoundary(){
    const make=(r?:Replay)=>scenario("infantry",r,"ordinary",undefined,-2),a=make();
    try{
        a.step(10);a.order();a.until(()=>a.units().length===1);a.step(8);
        const id=a.units()[0].id,world=captureWorldState(a.game),ext=captureExtensionState(a.game),sr=a.save(),slot=a.local.playerListIndex;
        const rows=[];
        for(const target of ["world","extension","both"] as const)for(const missing of [false,true]){
            const w=clone(world),e=clone(ext);w.players.find((p:any)=>p.index!==slot).credits+=73;
            const tamper=(p:any)=>{if(missing)delete p.buildLimitState;else p.buildLimitState.limitedUnitsBuiltByFamily={};};
            if(target!=="extension")tamper(w.players.find((p:any)=>p.index===slot));
            if(target!=="world")tamper(e.players.find((p:any)=>p.playerListIndex===slot));
            let direct="";try{if(target==="world")a.restore(w);else restoreExtensionState(a.game,e,{strict:true,superWeaponWorld:a.game});}catch(err){direct=String(err);}
            const retained=same(world,captureWorldState(a.game))&&same(ext,captureExtensionState(a.game));
            const r=new Replay();r.unserialize(sr);r.worldState=w;r.extensionState=e;const c=make(r);let cold="",coldSame=false;
            try{try{c.step(a.game.currentTick);}catch(err){cold=String(err);}coldSame=same(world,captureWorldState(c.game))&&same(ext,captureExtensionState(c.game));}finally{c.dispose();}
            rows.push({target,missing,direct,cold,retained,coldSame});
        }
        const r=new Replay();r.unserialize(sr);const c=make(r);try{c.step(a.game.currentTick);const initial=same(a.view(),c.view());a.step(30);c.step(30);
        const continuation=same(a.view(),c.view()),history=a.local.captureBuildLimitState(),bank=a.local.credits;
        for(const g of [a,c]){g.move(id,21,24);g.until(()=>g.units()[0].tile.rx===21&&g.units()[0].tile.ry===24);g.step(20);g.order();g.until(()=>g.units().length===2);g.step(2);}
        const secondIdentity=a.units().map(o=>o.id),secondTicket=a.view(),r2=new Replay();r2.unserialize(a.save());
        const fresh=make(r2);try{fresh.step(a.game.currentTick);const secondReplay=same(a.view(),fresh.view()),secondDraws=fresh.repeat(r2.worldState),secondLedger=fresh.local.captureBuildLimitState();
            for(const g of [a,fresh]){g.step(40);g.order();g.step(100);}
            return {id,rows,initial,continuation,history,bank,secondIdentity,secondReplay,secondDraws,secondLedger,secondPrice:secondTicket.unit!.purchaseValue,
                afterThird:{bank:a.local.credits,built:a.view().built,queue:a.queue.currentSize,ids:a.units().map(o=>o.id),equal:same(a.view(),fresh.view())}};
        }finally{fresh.dispose();}}finally{c.dispose();}
    }finally{a.dispose();}
}

export function paidPostClearBoundary(){
    const rows=[];
    for(const offset of [12,13,17]){
        const a=scenario();try{a.step(10);a.rally(26,23);a.step();a.order();a.until(()=>a.units().length===1);a.step(offset);
            const before=a.view(),world=captureWorldState(a.game),ext=captureExtensionState(a.game);
            for(const missing of [false,true]){
                const r=new Replay();r.unserialize(a.save());const w=clone(world),actor=w.objects.find((o:any)=>o.id===before.unit!.id),orders=actor.traits.find((t:any)=>Array.isArray(t.state?.tasks));
                if(missing){orders.state.orders=[];orders.state.tasks=[];}w.players.find((p:any)=>p.index!==a.local.playerListIndex).credits+=73;
                let direct="",extension="",cold="";
                try{a.restore(w);}catch(e){direct=String(e);}
                try{restoreExtensionState(a.game,ext,{strict:true,superWeaponWorld:a.game});}catch(e){extension=String(e);}
                const retained=same(world,captureWorldState(a.game))&&same(ext,captureExtensionState(a.game));
                r.worldState=w;const b=scenario("infantry",r);let coldSame=false;try{try{b.step(a.game.currentTick);}catch(e){cold=String(e);}
                    coldSame=same(world,captureWorldState(b.game))&&same(ext,captureExtensionState(b.game));}finally{b.dispose();}
                rows.push({offset,missing,direct,extension,cold,retained,coldSame});
            }
            a.until(()=>!a.view().unit?.task);const end=a.view();if(end.unit?.task||end.credits!==925||end.built!==1)throw Error("Live custom-rally paid exit failed to settle normally");
            if(a.repeat(captureWorldState(a.game))!==0)throw Error("Settled paid restore drew random values");
        }finally{a.dispose();}
    }
    return rows;
}
