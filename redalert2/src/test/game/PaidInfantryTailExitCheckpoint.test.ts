import {test,expect} from "bun:test";
import {paidExitScenario as base} from "../helpers/PaidInfantryExitScenario";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {ObjectType} from "@/engine/type/ObjectType";
const scenario=(resume?:Replay,limit?:number)=>base("infantry",resume,"ordinary",undefined,limit);
type Scenario=ReturnType<typeof scenario>;
const clone=(v:any)=>JSON.parse(JSON.stringify(v));
function delivered(g:Scenario,number=1){
    if(number===1){g.step(10);g.order();}
    else{g.advance(84);const first=g.units()[0];g.move(first.id,21,24);
        g.until(()=>first.tile.rx===21&&first.tile.ry===24);g.step(20);g.order();}
    g.until(()=>g.units().length===number);return g.game.currentTick;
}
const compareStep=(a:Scenario,b:Scenario)=>{a.step();b.step();expect(b.view()).toEqual(a.view());};
function pairedUntil(a:Scenario,b:Scenario,pred:()=>boolean,max=500){
    for(let i=0;i<max&&!pred();i++)compareStep(a,b);
    expect(pred()).toBe(true);
}
for(const number of [1,2])for(const offset of [12,13,14,15,16,17]){
    test("actual paid infantry post-clear ticket "+number+" offset "+offset,()=>{
        const a=scenario();let b:Scenario|undefined,c:Scenario|undefined;
        try{
            delivered(a);if(number===2)delivered(a,2);
            const birth=a.game.currentTick,id=a.units().at(-1).id;
            expect(birth).toBe(number===1?66:210);
            a.step(offset);const view=a.view(),world=captureWorldState(a.game),ext=captureExtensionState(a.game),task=view.unit.task;
            expect(view.unit.inside).toBe(false);expect(view.unit.tile).toEqual([24,23]);expect(view.unit.concrete).toBe("ExitFactoryTask");
            expect(task.type).toBe("paid-infantry-default-postclear-exit");expect(task.status).toBe(1);expect(task.cancellable).toBe(false);
            expect(view.unit.move.locomotorKind).toBe("foot");expect(view.unit.waypoint).toBe(0);expect(view.unit.reservations).toEqual([]);
            expect(task.plainMoveState.binding.reservedIndices).toEqual([]);
            expect(task.phase).toBe(offset===12?"held-outside":"released-idle");
            expect(view.factory.status).toBe(offset===12?1:0);
            expect(view.factory.delivering).toBe(offset===12?id:undefined);
            expect(task.delivery.member).toBe(offset===12?id:null);expect(task.delivery.status).toBe(offset===12?1:0);
            expect(task.delivery.deliveryRally).toEqual(offset===12?{point:{rx:24,ry:23},node:null}:null);
            const receipt={version:1,factory:a.host.id,member:id,price:75,tick:birth+12,rally:{rx:24,ry:23}};
            expect(task.releaseReceipt).toEqual(offset===12?null:receipt);
            expect(view.credits).toBe(1000-75*number);expect(view.built).toBe(number);expect(task.price).toBe(75);
            expect(view.production.size).toBe(0);expect(task.queue).toEqual(view.production);
            if(offset===17){expect(view.unit.move.velocity).toEqual({x:0,y:0,z:0});expect(view.unit.move.locomotorState.endPauseFrames).toBe(0);}
            const r=new Replay();r.unserialize(a.save());b=scenario(r);b.step(a.game.currentTick);
            expect(b.view()).toEqual(view);expect(captureWorldState(b.game)).toEqual(world);expect(captureExtensionState(b.game)).toEqual(ext);
            expect(b.repeat(r.worldState)).toBe(0);expect(b.view()).toEqual(view);
            if(offset===12){
                compareStep(a,b);const released=a.view();expect(released.tick).toBe(birth+13);
                expect(released.factory.status).toBe(0);expect(released.factory.delivering).toBeUndefined();expect(released.unit.task.releaseReceipt).toEqual(receipt);
            }
            while(a.game.currentTick<birth+18){
                compareStep(a,b);const now=a.view();expect(now.factory.status).toBe(0);expect(now.factory.delivering).toBeUndefined();
                if(now.unit.task)expect(now.unit.task.releaseReceipt).toEqual(receipt);
            }
            const settled=a.view();expect(settled.unit.task).toBeUndefined();expect(settled.unit.move.moveState).toBe(0);
            expect(settled.unit.hp).toBe(100);expect(settled.factory.status).toBe(0);expect(settled.credits).toBe(1000-75*number);
            const done=new Replay();done.unserialize(a.save());c=scenario(done);c.step(a.game.currentTick);expect(c.view()).toEqual(settled);expect(c.repeat(done.worldState)).toBe(0);
            const xy=number===1?[21,24]:[22,24];
            a.move(id,xy[0],xy[1]);b.move(id,xy[0],xy[1]);
            pairedUntil(a,b,()=>a.units().at(-1).tile.rx===xy[0]&&a.units().at(-1).tile.ry===xy[1]);
            for(let n=0;n<20;n++)compareStep(a,b);
            a.order();b.order();pairedUntil(a,b,()=>a.units().length===number+1);
            const next=a.game.currentTick;expect(a.view().unit.task.type).toBe("paid-infantry-default-factory-exit");
            expect(a.view().unit.id).toBe(id+1);expect(a.local.credits).toBe(1000-75*(number+1));expect(a.view().built).toBe(number+1);
            while(a.game.currentTick<next+18)compareStep(a,b);
            expect(a.view().unit.task).toBeUndefined();expect(a.view().factory.status).toBe(0);expect(a.births).toHaveLength(number+1);
            expect(new Set(a.births.map(o=>o.id)).size).toBe(number+1);expect(a.births).toEqual(b.births);
            console.log("actual paid infantry tail",number,offset,"birth",birth,"receipt",birth+12,"settled",birth+18,"future ticket",next,"IDs",a.births.map(o=>o.id),"bank",a.local.credits);
        }finally{a.dispose();b?.dispose();c?.dispose();}
    },30000);
}
for(const offset of [12,13])test("malformed tail phase/receipt/owner/paid member "+offset+" refuses transactionally",()=>{
    const a=scenario(undefined,-2);try{
        delivered(a);a.step(offset);const world=captureWorldState(a.game),ext=captureExtensionState(a.game),before=a.view(),id=a.units()[0].id;
        const changes:Array<(d:any)=>void>=[
            d=>d.s.tick--,d=>d.a.ownerIndex++,d=>d.h.ownerIndex++,d=>d.a.spawned=false,d=>d.h.spawned=false,
            d=>{d.s.objects=d.s.objects.filter((o:any)=>o!==d.a);d.s.limboObjects.push(d.a);},
            d=>d.a.position.rx++,d=>d.h.position.ry++,d=>d.a.position.tileOffset[0]++,d=>d.a.core.onBridge=true,
            d=>d.a.core.purchaseValue=1,d=>d.a.traits.splice(d.a.traits.indexOf(d.o),1),d=>d.a.traits.push(clone(d.o)),d=>d.o.state.tasks=[],d=>d.o.state.tasks.push(clone(d.p)),
            d=>d.a.traits.splice(d.a.traits.indexOf(d.m),1),d=>d.a.traits.push(clone(d.m)),d=>d.m.state.moveState=0,d=>d.m.state.velocity.z++,
            d=>d.p.version=2,d=>d.p.actor=d.h.id,d=>d.p.host=d.a.id,d=>d.p.status=0,d=>d.p.blocking=false,d=>d.p.type="unclassified-move-subclass",
            d=>d.p.children=[{type:"wait-ticks",status:0,children:[],ticks:1}],d=>d.p.cancellable=true,d=>d.p.price=0,d=>d.p.price=76,
            d=>d.p.phase=offset===12?"released-idle":"held-outside",d=>delete d.p.phase,
            d=>d.p.delivery.member=offset===12?null:d.a.id,d=>d.p.delivery.factory=d.a.id,d=>d.p.delivery.status=offset===12?0:1,
            d=>d.p.delivery.retryTicks=91,d=>d.p.delivery.rally.rx++,d=>d.p.delivery.rallyNode={rx:26,ry:22},
            d=>d.p.delivery.deliveryRally=offset===12?null:{point:{rx:24,ry:23},node:null},
            d=>delete d.p.delivery,d=>d.p.credits++,d=>d.p.built++,d=>d.p.queue.size=1,d=>d.p.queue.items.push({}),
            d=>d.p.targetTile.rx++,d=>d.p.toBridge=true,d=>d.p.pathOnBridge[0]=true,d=>d.p.path[0].rx++,d=>d.p.targetOffset.x++,
            d=>d.p.options.ignoredBlockerIds=[],d=>d.p.options.forceMove=true,d=>d.p.options.strictCloseEnough=false,
            d=>d.p.plainMoveState.binding.reservedIndices.push(0),d=>d.p.plainMoveState.binding.waypointIndex=-1,d=>d.p.plainMoveState.binding.layers[0]=true,
            d=>d.p.plainMoveState.binding.hasPreviewPlan=true,d=>d.p.currentWaypointLeptons.y++,d=>d.m.state.disabled=true,
            d=>d.house.credits++,d=>d.house.unitsBuilt[String(ObjectType.Infantry)]++,d=>delete d.house.unitsBuilt[String(ObjectType.Infantry)],
            d=>delete d.house.buildLimitState,d=>d.house.buildLimitState.limitedUnitsBuiltByFamily={},
            d=>d.other.traits.push({key:"TransportTrait",state:{heldUnitIds:[d.a.id]}}),d=>d.other.traits.push({key:"GarrisonTrait",state:{occupantObjectIds:[d.a.id]}}),
            d=>d.other.traits.push({key:"ares-carryall-hold",state:{cargoId:d.a.id}}),d=>delete d.p.releaseReceipt,
        ];
        if(offset===12)changes.push(d=>d.p.releaseReceipt={version:1,factory:d.h.id,member:d.a.id,price:75,tick:78,rally:{rx:24,ry:23}});
        else changes.push(d=>d.p.releaseReceipt=null,d=>d.p.releaseReceipt.tick--,d=>d.p.releaseReceipt.tick=999,d=>d.p.releaseReceipt.member=d.h.id,
            d=>d.p.releaseReceipt.factory=d.a.id,d=>d.p.releaseReceipt.price=76,d=>d.p.releaseReceipt.rally.rx++,d=>d.p.releaseReceipt.version=2);
        for(const change of changes){
            const s=clone(world),obj=(id:number)=>s.objects.find((o:any)=>o.id===id),actor=obj(id),host=obj(a.host.id),
                o=actor.traits.find((t:any)=>Array.isArray(t.state?.orders)&&Array.isArray(t.state?.tasks)),p=o.state.tasks[0],m=actor.traits.find((t:any)=>t.state?.moveState!==undefined);
            change({s,a:actor,h:host,o,p,m,house:s.players.find((p:any)=>p.index===actor.ownerIndex),other:s.objects.find((o:any)=>o.name==="DEPOT"&&o.ownerIndex!==actor.ownerIndex)});
            s.players.find((p:any)=>p.index!==actor.ownerIndex).credits+=73;
            expect(()=>a.restore(s),"corruption "+change.toString()).toThrow();expect(a.view()).toEqual(before);
            expect(captureWorldState(a.game)).toEqual(world);expect(captureExtensionState(a.game)).toEqual(ext);
        }
        const ft=a.host.factoryTrait,member=ft.deliveringUnit,point=ft.deliveryRally,status=ft.status,retry=ft.exitRetryTicks,task=a.units()[0].unitOrderTrait.getCurrentTask(),receipt=task.paidInfantryTailRelease;
        const corruptions=offset===12?[()=>ft.deliveringUnit=undefined,()=>ft.status=0,()=>ft.exitRetryTicks=89,
            ()=>task.paidInfantryTailRelease={version:1,factory:a.host.id,member:id,price:75,tick:77,rally:{rx:24,ry:23}}]:
            [()=>ft.deliveringUnit=a.units()[0],()=>ft.status=1,()=>ft.exitRetryTicks=89,()=>ft.deliveryRally={rallyPoint:a.host.rallyTrait.getRallyPoint()},
                ()=>task.paidInfantryTailRelease=undefined,()=>task.paidInfantryTailRelease={...receipt,tick:receipt.tick-1}];
        for(const change of corruptions){
            change();const displaced=a.view(),snapshot=captureWorldState(a.game);
            try{expect(()=>a.restore(world)).toThrow();expect(a.view()).toEqual(displaced);expect(captureWorldState(a.game)).toEqual(snapshot);}
            finally{ft.deliveringUnit=member;ft.status=status;ft.exitRetryTicks=retry;ft.deliveryRally=point;task.paidInfantryTailRelease=receipt;}
        }
        expect(a.view()).toEqual(before);console.log("tail world/live corruptions",offset,changes.length,corruptions.length);
    }finally{a.dispose();}
});
for(const offset of [12,13])test("tail duplicate or omitted movement/production/build history "+offset+" rejected before either envelope",()=>{
    const a=scenario(undefined,-2);try{
        delivered(a);a.step(offset);const world=captureWorldState(a.game),ext=captureExtensionState(a.game),before=a.view(),id=a.units()[0].id;
        const mutate:Array<(e:any,p:any,m:any)=>void>=[
            (_e,p)=>delete p.productionState,(_e,p)=>p.productionState.queues.find((q:any)=>q.type===2).size=1,
            (_e,p)=>p.productionState.queues.find((q:any)=>q.type===2).items.push({technoTypeName:"SCOUT",quantity:1,creditsEach:75,creditsSpent:75,creditsSpentLeftover:0,progress:1}),
            (_e,p)=>p.productionState.productionEnabled=!p.productionState.productionEnabled,
            (_e,p)=>delete p.buildLimitState,(_e,p)=>p.buildLimitState.limitedUnitsBuiltByFamily={},
            e=>delete e.moveStates,(e,_p,m)=>e.moveStates=e.moveStates.filter((r:any)=>r!==m),
            (e,_p,m)=>e.moveStates.push(clone(m)),(e,_p,m)=>{const dup=clone(m);dup.state.moveState=0;e.moveStates.push(dup);},
            (_e,_p,m)=>m.state.moveState=0,(_e,_p,m)=>m.state.velocity.z++,
            (_e,_p,m)=>m.state.currentWaypoint.rx++,(_e,_p,m)=>m.state.locomotorState.endPauseFrames++,
        ];
        for(const corruption of mutate){
            const bad=clone(ext);corruption(bad,bad.players.find((p:any)=>p.playerListIndex===a.local.playerListIndex),bad.moveStates.find((m:any)=>m.objectId===id));
            expect(()=>restoreExtensionState(a.game,bad,{strict:true,superWeaponWorld:a.game})).toThrow();
            expect(a.view()).toEqual(before);expect(captureWorldState(a.game)).toEqual(world);expect(captureExtensionState(a.game)).toEqual(ext);
            const r=new Replay();r.unserialize(a.save());r.extensionState=bad;
            const w=clone(world);w.players.find((p:any)=>p.index!==a.local.playerListIndex).credits+=73;r.worldState=w;
            const b=scenario(r,-2);try{expect(()=>b.step(a.game.currentTick)).toThrow(/paid infantry exit/);
                expect(b.view()).toEqual(before);expect(captureWorldState(b.game)).toEqual(world);expect(captureExtensionState(b.game)).toEqual(ext);}
            finally{b.dispose();}
        }
        console.log("tail extension corruptions",offset,mutate.length);
    }finally{a.dispose();}
});
test("actual second negative lifetime paid tail retains ledger and denies a third purchase",()=>{
    const a=scenario(undefined,-2);let b:Scenario|undefined;try{
        delivered(a);const second=delivered(a,2);a.step(13);const v=a.view(),ledger=a.local.captureBuildLimitState();
        expect(second).toBe(210);expect(v.unit.task.type).toBe("paid-infantry-default-postclear-exit");
        expect(v.unit.task.phase).toBe("released-idle");expect(v.unit.task.releaseReceipt.member).toBe(7);
        expect(a.local.getLimitedUnitsBuilt("SCOUT")).toBe(2);
        const r=new Replay();r.unserialize(a.save());b=scenario(r,-2);b.step(a.game.currentTick);
        expect(b.view()).toEqual(v);expect(b.local.captureBuildLimitState()).toEqual(ledger);expect(b.repeat(r.worldState)).toBe(0);
        for(const g of [a,b]){g.step(40);g.move(g.units().at(-1).id,22,24);g.step(90);g.order();g.step(100);}
        expect(a.view()).toEqual(b.view());expect(a.local.getLimitedUnitsBuilt("SCOUT")).toBe(2);
        expect(a.local.credits).toBe(850);expect(a.queue.currentSize).toBe(0);expect(a.units().map(o=>o.id)).toEqual([6,7]);expect(a.births).toHaveLength(2);
    }finally{a.dispose();b?.dispose();}
});
