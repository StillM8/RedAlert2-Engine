import {test,expect} from "bun:test";
import {paidExitScenario as scenario,type ExitScenarioMode} from "../helpers/PaidInfantryExitScenario";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {ObjectType} from "@/engine/type/ObjectType";
import {ExitFactoryTask} from "@/game/gameobject/task/move/ExitFactoryTask";
const clone=(v:any)=>JSON.parse(JSON.stringify(v));
type Scenario=ReturnType<typeof scenario>;
function delivered(g:Scenario,number=1){
    if(number===1){g.step(10);g.order();}
    else{
        g.advance(84);const first=g.units()[0];g.move(first.id,21,24);
        g.until(()=>first.tile.rx===21&&first.tile.ry===24);g.step(20);g.order();
    }
    g.until(()=>g.units().length===number);return g.game.currentTick;
}
for(const number of [1,2])for(const offset of [0,1,2,8,11]){
    test("actual paid infantry default exit cold ticket "+number+" offset "+offset,()=>{
        const a=scenario();let b:Scenario|undefined,c:Scenario|undefined;
        try{
            const first=delivered(a),birth=number===1?first:delivered(a,2);
            expect(first).toBe(66);expect(birth).toBe(number===1?66:210);
            a.step(offset);const view=a.view(),world=captureWorldState(a.game),ext=captureExtensionState(a.game),id=a.units().at(-1).id;
            expect(view.credits).toBe(1000-75*number);expect(view.built).toBe(number);expect(view.factory.status).toBe(1);expect(view.factory.delivering).toBe(id);
            expect(view.unit.inside).toBe(true);expect(view.unit.purchaseValue).toBe(75);expect(view.unit.hp).toBe(100);
            expect(view.unit.concrete).toBe("ExitFactoryTask");expect(view.unit.task.type).toBe("paid-infantry-default-factory-exit");expect(view.unit.task.status).toBe(offset===0?0:1);
            expect(view.unit.task.cancellable).toBe(false);expect(view.unit.task.delivery).toEqual({factory:a.host.id,member:id,status:1,retryTicks:90,rally:{rx:24,ry:23},rallyNode:null});
            expect(view.unit.task.price).toBe(75);expect(view.unit.task.built).toBe(number);
            expect(view.unit.task.queue).toEqual(view.production);expect(view.production.size).toBe(0);
            if(offset!==0){expect(view.unit.waypoint).toBe(0);expect(view.unit.reservations).toEqual([0]);}
            const r=new Replay();r.unserialize(a.save());b=scenario("infantry",r);b.step(a.game.currentTick);
            expect(b.view()).toEqual(view);expect(captureWorldState(b.game)).toEqual(world);expect(captureExtensionState(b.game)).toEqual(ext);
            expect(b.repeat(r.worldState)).toBe(0);expect(b.view()).toEqual(view);expect(b.births).toEqual(a.births);
            let clear=0,idle=0,settled=0;
            while(a.game.currentTick<birth+30){a.step();b.step();expect(b.view()).toEqual(a.view());
                const v=a.view();if(!v.unit.inside&&!clear)clear=v.tick;if(!v.factory.status&&!idle)idle=v.tick;if(!v.unit.task&&!settled)settled=v.tick;}
            expect(clear).toBe(birth+12);expect(idle).toBe(birth+13);expect(settled).toBe(birth+18);
            const done=a.view();expect(done.factory.delivering).toBeUndefined();expect(done.factory.status).toBe(0);
            expect(done.unit.tile).toEqual([24,23]);expect(done.unit.hp).toBe(100);expect(done.unit.purchaseValue).toBe(75);
            expect(done.credits).toBe(1000-75*number);expect(done.built).toBe(number);expect(done.all.map(o=>o.id)).toEqual(number===1?[6]:[6,7]);
            expect(a.births).toHaveLength(number);expect(b.births).toEqual(a.births);expect(new Set(a.births.map(o=>o.id)).size).toBe(number);
            const completed=new Replay();completed.unserialize(a.save());c=scenario("infantry",completed);c.step(a.game.currentTick);
            expect(c.view()).toEqual(done);expect(c.repeat(completed.worldState)).toBe(0);
            for(const g of [a,b,c]){const unit=g.units().at(-1);g.move(unit.id,22,24);}
            while(a.game.currentTick<birth+110){a.step();b.step();c.step();expect(b.view()).toEqual(a.view());expect(c.view()).toEqual(a.view());}
            expect(a.units().at(-1).tile.rx).toBe(22);expect(a.units().at(-1).tile.ry).toBe(24);
            console.log("actual paid foot exit",number,offset,"birth",birth,"clear",clear,"idle",idle,"settled",settled,"bank",done.credits,"IDs",done.all.map(o=>o.id));
        }finally{a.dispose();b?.dispose();c?.dispose();}
    },30000);
}
test("malformed paid world descriptor and live factory membership refuse before mutation",()=>{
    const a=scenario();try{
        delivered(a);a.step(2);const good=captureWorldState(a.game),before=a.view(),ext=captureExtensionState(a.game),id=a.units()[0].id;
        const changes:Array<(d:any)=>void>=[
            d=>d.s.tick--,d=>d.a.ownerIndex++,d=>d.h.ownerIndex++,d=>d.a.spawned=false,d=>d.h.spawned=false,
            d=>{d.s.objects=d.s.objects.filter((o:any)=>o!==d.a);d.s.limboObjects.push(d.a);},
            d=>d.a.position.rx++,d=>d.h.position.ry++,d=>d.a.position.tileOffset[0]++,d=>d.a.core.onBridge=true,
            d=>d.a.core.purchaseValue=1,d=>d.a.traits.splice(d.a.traits.indexOf(d.o),1),d=>d.a.traits.push(clone(d.o)),d=>d.o.state.tasks=[],d=>d.o.state.tasks.push(clone(d.p)),
            d=>d.p.version=2,d=>d.p.actor=d.h.id,d=>d.p.host=d.a.id,d=>d.p.status=0,d=>d.p.blocking=false,d=>d.p.type="unclassified-move-subclass",
            d=>d.p.children=[{type:"wait-ticks",status:0,children:[],ticks:1}],d=>d.p.cancellable=true,d=>d.p.price=0,d=>d.p.price=76,
            d=>d.p.delivery.member=d.h.id,d=>d.p.delivery.factory=d.a.id,d=>d.p.delivery.status=0,d=>d.p.delivery.retryTicks=91,d=>d.p.delivery.rally.rx++,d=>d.p.delivery.rallyNode={rx:26,ry:22},
            d=>delete d.p.delivery,d=>d.p.credits++,d=>d.p.built++,d=>d.p.queue.size=1,d=>d.p.queue.items.push({}),
            d=>d.p.targetTile.rx++,d=>d.p.toBridge=true,d=>d.p.pathOnBridge[0]=true,d=>d.p.path[0].rx++,d=>d.p.targetOffset.x++,
            d=>d.p.options.ignoredBlockerIds=[],d=>d.p.options.forceMove=true,d=>d.p.options.strictCloseEnough=false,d=>d.p.plainMoveState.binding.reservedIndices.push(999),
            d=>d.p.plainMoveState.binding.waypointIndex=-1,d=>d.p.plainMoveState.binding.layers[0]=true,
            d=>d.p.plainMoveState.binding.hasPreviewPlan=true,d=>d.p.currentWaypointLeptons.y++,d=>d.am.disabled=true,
            d=>d.house.credits++,d=>d.house.unitsBuilt[String(ObjectType.Infantry)]++,d=>delete d.house.unitsBuilt[String(ObjectType.Infantry)],
            d=>d.other.traits.push({key:"TransportTrait",state:{heldUnitIds:[d.a.id]}}),
            d=>d.other.traits.push({key:"GarrisonTrait",state:{occupantObjectIds:[d.a.id]}}),
            d=>d.other.traits.push({key:"ares-carryall-hold",state:{cargoId:d.a.id}}),
        ];
        for(const change of changes){
            const s=clone(good),obj=(id:number)=>s.objects.find((o:any)=>o.id===id),actor=obj(id),host=obj(a.host.id),
                o=actor.traits.find((t:any)=>Array.isArray(t.state?.orders)&&Array.isArray(t.state?.tasks)),p=o.state.tasks[0];
            change({s,a:actor,h:host,o,p,house:s.players.find((p:any)=>p.index===actor.ownerIndex),
                am:actor.traits.find((t:any)=>t.state?.moveState!==undefined).state,other:s.objects.find((o:any)=>o.name==="DEPOT"&&o.ownerIndex!==actor.ownerIndex)});
            s.players.find((p:any)=>p.index!==actor.ownerIndex).credits+=73;
            expect(()=>a.restore(s),"corruption "+change.toString()).toThrow();
            expect(a.view()).toEqual(before);expect(captureWorldState(a.game)).toEqual(good);expect(captureExtensionState(a.game)).toEqual(ext);
        }
        console.log("world corruptions",changes.length);
        const ft=a.host.factoryTrait,member=ft.deliveringUnit,point=ft.deliveryRally,status=ft.status,retry=ft.exitRetryTicks;
        const liveCorruptions=[()=>ft.deliveringUnit=undefined,()=>ft.status=0,()=>ft.exitRetryTicks=89,()=>ft.deliveryRally={...point,rallyNode:{tile:a.host.tile}}];
        for(const change of liveCorruptions){
            change();const displaced=a.view(),displacedWorld=captureWorldState(a.game);
            try{expect(()=>a.restore(good)).toThrow();expect(a.view()).toEqual(displaced);expect(captureWorldState(a.game)).toEqual(displacedWorld);}
            finally{ft.deliveringUnit=member;ft.status=status;ft.exitRetryTicks=retry;ft.deliveryRally=point;}
        }
        expect(a.view()).toEqual(before);
    }finally{a.dispose();}
});
test("invalid paid extension production snapshots reject before extension/world restoration",()=>{
    const a=scenario();try{
        delivered(a);a.step(2);const world=captureWorldState(a.game),ext=captureExtensionState(a.game),before=a.view();
        const mutate=[(e:any)=>delete e.productionState,(e:any)=>e.productionState.queues.find((q:any)=>q.type===2).size=1,
            (e:any)=>e.productionState.queues.find((q:any)=>q.type===2).items.push({technoTypeName:"SCOUT",quantity:1,creditsEach:75,creditsSpent:75,creditsSpentLeftover:0,progress:1}),
            (e:any)=>e.productionState.queues.find((q:any)=>q.type===2).maxSize++,
            (e:any)=>e.productionState.productionEnabled=!e.productionState.productionEnabled];
        for(const corruption of mutate){
            const bad=clone(ext);corruption(bad.players.find((p:any)=>p.playerListIndex===a.local.playerListIndex));
            expect(()=>restoreExtensionState(a.game,bad,{strict:true,superWeaponWorld:a.game})).toThrow(/paid infantry exit production/);
            expect(a.view()).toEqual(before);expect(captureWorldState(a.game)).toEqual(world);expect(captureExtensionState(a.game)).toEqual(ext);
            const r=new Replay();r.unserialize(a.save());r.extensionState=bad;
            const w=clone(world);w.players.find((p:any)=>p.index!==a.local.playerListIndex).credits+=73;r.worldState=w;
            const b=scenario("infantry",r);try{
                expect(()=>b.step(a.game.currentTick)).toThrow(/paid infantry exit production/);
                expect(b.view()).toEqual(before);expect(captureWorldState(b.game)).toEqual(world);expect(captureExtensionState(b.game)).toEqual(ext);
            }finally{b.dispose();}
        }
        console.log("extension corruptions",mutate.length);
    }finally{a.dispose();}
});
for(const offset of [12,13,17]){
    test("post footprint paid exit with a queued next ticket "+offset+" stays unclassified",()=>{
        const a=scenario();try{delivered(a);a.step(11);a.order();a.step(offset-11);const state=a.view();
            expect(state.production.size).toBe(1);
            expect(state.unit.inside).toBe(false);expect(state.unit.task.type).toBe("unclassified-move-subclass");
            expect(state.factory.status).toBe(offset===12?1:0);
            const r=new Replay();r.unserialize(a.save());const b=scenario("infantry",r);try{expect(()=>b.step(a.game.currentTick)).toThrow(/unclassified-move-subclass/);}finally{b.dispose();}
        }finally{a.dispose();}
    });
}
for(const kind of ["vehicle","custom","blocker","wide","cloning","quantity"]){
    test("unsupported genuine paid delivery "+kind+" stays unclassified",()=>{
        const mode=(["custom","quantity","vehicle"].includes(kind)?"ordinary":kind) as ExitScenarioMode;
        const a=scenario(kind==="vehicle"?"vehicle":"infantry",undefined,mode);try{
            a.step(10);if(kind==="custom"){a.rally(26,23);a.step();}
            a.order(kind==="quantity"?2:1);a.until(()=>a.units().length>0);
            const paid=a.host.factoryTrait.deliveringUnit,task=paid.unitOrderTrait.getCurrentTask();
            expect(paid.purchaseValue).toBe(75);expect(task.constructor).toBe(ExitFactoryTask);expect(task.getDeterministicState().type).toBe("unclassified-move-subclass");
            if(kind==="cloning")expect(a.units().length).toBe(2);
            if(kind==="quantity")expect(a.queue.currentSize).toBe(1);
            const r=new Replay();r.unserialize(a.save());const b=scenario(kind==="vehicle"?"vehicle":"infantry",r,mode);
            try{expect(()=>b.step(a.game.currentTick)).toThrow(/unclassified-move-subclass/);}finally{b.dispose();}
        }finally{a.dispose();}
    });
}

import {paidMovementBoundary} from "../helpers/PaidExitMovementBoundary";
test("active paid exit independently validates the duplicate extension movement member before both snapshots mutate",()=>{
    const r=paidMovementBoundary();expect(r.matched&&r.continuation).toBe(true);expect(r.credits).toBe(925);expect(r.rows).toHaveLength(8);
    for(const row of r.rows){expect(row.direct).toMatch(/paid infantry exit movement|duplicate/i);expect(row.coldError).toMatch(/paid infantry exit movement/);expect(row.directSame).toBe(true);expect(row.coldSame).toBe(true);}
},30000);

import {paidBuildHistoryBoundary} from "../helpers/PaidExitMovementBoundary";
test("real negative-limit paid infantry retains its purchased family count in both snapshots",()=>{
    const r=paidBuildHistoryBoundary();expect(r.history.limitedUnitsBuiltByFamily).toEqual({scout:1});expect(r.bank).toBe(925);expect(r.initial&&r.continuation).toBe(true);expect(r.rows).toHaveLength(6);
    expect(r.secondIdentity).toHaveLength(2);expect(new Set(r.secondIdentity).size).toBe(2);expect(r.secondPrice).toBe(75);
    expect(r.secondLedger.limitedUnitsBuiltByFamily).toEqual({scout:2});expect(r.secondReplay).toBe(true);expect(r.secondDraws).toBe(0);
    expect(r.afterThird).toEqual({bank:850,built:2,queue:0,ids:r.secondIdentity,equal:true});
    for(const row of r.rows){expect(row.cold).toMatch(/paid infantry exit owner build history/);expect(row.direct).toMatch(/paid infantry exit owner build history/);expect(row.retained&&row.coldSame).toBe(true);}
},30000);

import {paidPostClearBoundary} from "../helpers/PaidExitMovementBoundary";
test("unsupported custom-rally post-clear member cannot be restored or dropped before actual task settles",()=>{
    const rows=paidPostClearBoundary();expect(rows).toHaveLength(6);for(const r of rows){expect(r.direct).toMatch(/post-clear paid infantry/);expect(r.extension).toMatch(/post-clear paid infantry/);expect(r.cold).toMatch(/post-clear paid infantry/);expect(r.retained&&r.coldSame).toBe(true);}
},30000);
