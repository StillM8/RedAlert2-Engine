import {test,expect} from "bun:test";
import {paidExitScenario as base,type ExitScenarioMode} from "../helpers/PaidInfantryExitScenario";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {ObjectType} from "@/engine/type/ObjectType";
import {ExitFactoryTask} from "@/game/gameobject/task/move/ExitFactoryTask";
const clone=(v:any)=>JSON.parse(JSON.stringify(v));
const scenario=(resume?:Replay,mode:ExitScenarioMode="ordinary",limit?:number)=>base("vehicle",resume,mode,undefined,limit);
type Scenario=ReturnType<typeof scenario>;
function delivered(g:Scenario,number=1){
    if(number===1){g.step(10);g.order();}
    else{g.advance(90);const first=g.units()[0];g.move(first.id,21,24);
        g.until(()=>first.tile.rx===21&&first.tile.ry===24);g.step(20);g.order();}
    g.until(()=>g.units().length===number);return g.game.currentTick;
}
for(const number of [1,2])for(const offset of [2,3,5,8,10]){
    test("actual paid vehicle moving default exit ticket "+number+" offset "+offset,()=>{
        const a=scenario();let b:Scenario|undefined,c:Scenario|undefined;
        try{
            const first=delivered(a),birth=number===1?first:delivered(a,2);
            expect(first).toBe(66);expect(birth).toBe(number===1?66:240);
            a.step(offset);const view=a.view(),world=captureWorldState(a.game),ext=captureExtensionState(a.game),id=a.units().at(-1).id,task=view.unit.task;
            expect(view.credits).toBe(1000-75*number);expect(view.built).toBe(number);expect(view.factory.status).toBe(1);expect(view.factory.delivering).toBe(id);
            expect(view.unit.inside).toBe(true);expect(view.unit.purchaseValue).toBe(75);expect(view.unit.hp).toBe(100);
            expect(view.unit.concrete).toBe("ExitFactoryTask");expect(task.type).toBe("paid-vehicle-default-moving-exit");expect(task.status).toBe(1);
            expect(task.rampWasEmpty).toBe(true);expect(task.rampBlockersPushed).toBe(true);expect(task.checkRampTiles).toBe(null);
            expect(task.cancellable).toBe(false);expect(task.delivery).toEqual({factory:a.host.id,member:id,status:1,retryTicks:90,rally:{rx:25,ry:22},rallyNode:null});
            expect(task.price).toBe(75);expect(task.built).toBe(number);expect(task.queue).toEqual(view.production);expect(view.production.size).toBe(0);
            expect(view.unit.move.locomotorKind).toBe("drive");expect(view.unit.waypoint).toBe(0);expect(view.unit.reservations).toEqual([0]);
            const r=new Replay();r.unserialize(a.save());b=scenario(r);b.step(a.game.currentTick);
            expect(b.view()).toEqual(view);expect(captureWorldState(b.game)).toEqual(world);expect(captureExtensionState(b.game)).toEqual(ext);
            expect(b.repeat(r.worldState)).toBe(0);expect(b.view()).toEqual(view);expect(b.births).toEqual(a.births);
            let clear=0,idle=0,settled=0;
            while(a.game.currentTick<birth+30){a.step();b.step();expect(b.view()).toEqual(a.view());
                const v=a.view();if(!v.unit.inside&&!clear)clear=v.tick;if(!v.factory.status&&!idle)idle=v.tick;if(!v.unit.task&&!settled)settled=v.tick;}
            expect(clear).toBe(birth+11);expect(idle).toBe(birth+12);expect(settled).toBe(birth+21);
            const done=a.view();expect(done.factory.delivering).toBeUndefined();expect(done.factory.status).toBe(0);
            expect(done.unit.tile).toEqual([25,22]);expect(done.unit.hp).toBe(100);expect(done.unit.purchaseValue).toBe(75);
            expect(done.credits).toBe(1000-75*number);expect(done.built).toBe(number);expect(done.all.map(o=>o.id)).toEqual(number===1?[6]:[6,7]);
            expect(a.births).toHaveLength(number);expect(b.births).toEqual(a.births);expect(new Set(a.births.map(o=>o.id)).size).toBe(number);
            const completed=new Replay();completed.unserialize(a.save());c=scenario(completed);c.step(a.game.currentTick);
            expect(c.view()).toEqual(done);expect(c.repeat(completed.worldState)).toBe(0);
            for(const g of [a,b,c])g.move(g.units().at(-1).id,22,24);
            while(a.game.currentTick<birth+150){a.step();b.step();c.step();expect(b.view()).toEqual(a.view());expect(c.view()).toEqual(a.view());}
            expect(a.units().at(-1).tile.rx).toBe(22);expect(a.units().at(-1).tile.ry).toBe(24);
            console.log("actual paid tracked exit",number,offset,"birth",birth,"clear",clear,"idle",idle,"settled",settled,"bank",done.credits,"IDs",done.all.map(o=>o.id));
        }finally{a.dispose();b?.dispose();c?.dispose();}
    },30000);
}
test("malformed paid vehicle world descriptor, ramp, movement rows and live membership refuse before mutation",()=>{
    const a=scenario(undefined,"ordinary",-2);try{
        delivered(a);a.step(2);const good=captureWorldState(a.game),before=a.view(),ext=captureExtensionState(a.game),id=a.units()[0].id;
        const changes:Array<(d:any)=>void>=[
            d=>d.s.tick--,d=>d.a.ownerIndex++,d=>d.h.ownerIndex++,d=>d.a.spawned=false,d=>d.h.spawned=false,
            d=>{d.s.objects=d.s.objects.filter((o:any)=>o!==d.a);d.s.limboObjects.push(d.a);},
            d=>d.a.position.rx++,d=>d.h.position.ry++,d=>d.a.position.tileOffset[0]++,d=>d.a.core.onBridge=true,
            d=>d.a.core.purchaseValue=1,d=>d.a.traits.splice(d.a.traits.indexOf(d.o),1),d=>d.a.traits.push(clone(d.o)),d=>d.o.state.tasks=[],d=>d.o.state.tasks.push(clone(d.p)),
            d=>d.a.traits.splice(d.a.traits.indexOf(d.m),1),d=>d.a.traits.push(clone(d.m)),d=>d.m.state.moveState=0,d=>d.m.state.locomotorState.distanceTravelled++,
            d=>d.p.version=2,d=>d.p.actor=d.h.id,d=>d.p.host=d.a.id,d=>d.p.status=0,d=>d.p.blocking=false,d=>d.p.type="unclassified-move-subclass",
            d=>d.p.children=[{type:"wait-ticks",status:0,children:[],ticks:1}],d=>d.p.cancellable=true,d=>d.p.price=0,d=>d.p.price=76,
            d=>d.p.rampWasEmpty=false,d=>delete d.p.rampWasEmpty,d=>d.p.rampBlockersPushed=false,d=>d.p.checkRampTiles=[],d=>delete d.p.checkRampTiles,
            d=>d.p.delivery.member=d.h.id,d=>d.p.delivery.factory=d.a.id,d=>d.p.delivery.status=0,d=>d.p.delivery.retryTicks=91,d=>d.p.delivery.rally.rx++,d=>d.p.delivery.rallyNode={rx:26,ry:22},
            d=>delete d.p.delivery,d=>d.p.credits++,d=>d.p.built++,d=>d.p.queue.size=1,d=>d.p.queue.items.push({}),
            d=>d.p.targetTile.rx++,d=>d.p.toBridge=true,d=>d.p.pathOnBridge[0]=true,d=>d.p.path[0].rx++,d=>d.p.targetOffset.x++,
            d=>d.p.options.ignoredBlockerIds=[],d=>d.p.options.forceMove=true,d=>d.p.options.strictCloseEnough=false,d=>d.p.options.forceWaitOnPathBlocked=false,
            d=>d.p.plainMoveState.binding.reservedIndices.push(999),d=>d.p.plainMoveState.binding.waypointIndex=-1,d=>d.p.plainMoveState.binding.layers[0]=true,
            d=>d.p.plainMoveState.binding.hasPreviewPlan=true,d=>d.p.currentWaypointLeptons.y++,d=>d.m.state.disabled=true,
            d=>d.house.credits++,d=>d.house.unitsBuilt[String(ObjectType.Vehicle)]++,d=>delete d.house.unitsBuilt[String(ObjectType.Vehicle)],
            d=>delete d.house.buildLimitState,d=>d.house.buildLimitState.limitedUnitsBuiltByFamily={},
            d=>d.other.traits.push({key:"TransportTrait",state:{heldUnitIds:[d.a.id]}}),
            d=>d.other.traits.push({key:"GarrisonTrait",state:{occupantObjectIds:[d.a.id]}}),
            d=>d.other.traits.push({key:"ares-carryall-hold",state:{cargoId:d.a.id}}),
        ];
        for(const change of changes){
            const s=clone(good),obj=(id:number)=>s.objects.find((o:any)=>o.id===id),actor=obj(id),host=obj(a.host.id),
                o=actor.traits.find((t:any)=>Array.isArray(t.state?.orders)&&Array.isArray(t.state?.tasks)),p=o.state.tasks[0],m=actor.traits.find((t:any)=>t.state?.moveState!==undefined);
            change({s,a:actor,h:host,o,p,m,house:s.players.find((p:any)=>p.index===actor.ownerIndex),other:s.objects.find((o:any)=>o.name==="DEPOT"&&o.ownerIndex!==actor.ownerIndex)});
            s.players.find((p:any)=>p.index!==actor.ownerIndex).credits+=73;
            expect(()=>a.restore(s),"corruption "+change.toString()).toThrow();
            expect(a.view()).toEqual(before);expect(captureWorldState(a.game)).toEqual(good);expect(captureExtensionState(a.game)).toEqual(ext);
        }
        console.log("world corruptions",changes.length);
        const ft=a.host.factoryTrait,member=ft.deliveringUnit,point=ft.deliveryRally,status=ft.status,retry=ft.exitRetryTicks,task=a.units()[0].unitOrderTrait.getCurrentTask();
        const corruptions=[()=>ft.deliveringUnit=undefined,()=>ft.status=0,()=>ft.exitRetryTicks=89,()=>ft.deliveryRally={...point,rallyNode:{tile:a.host.tile}},
            ()=>task.checkRampTiles=[],()=>task.rampBlockersPushed=false,()=>task.paidVehicleRampWasEmpty=false];
        for(const change of corruptions){
            change();const displaced=a.view(),snapshot=captureWorldState(a.game);
            try{expect(()=>a.restore(good)).toThrow();expect(a.view()).toEqual(displaced);expect(captureWorldState(a.game)).toEqual(snapshot);}
            finally{ft.deliveringUnit=member;ft.status=status;ft.exitRetryTicks=retry;ft.deliveryRally=point;task.checkRampTiles=undefined;task.rampBlockersPushed=true;task.paidVehicleRampWasEmpty=true;}
        }
        expect(a.view()).toEqual(before);console.log("live identity corruptions",corruptions.length);
    }finally{a.dispose();}
});
test("vehicle movement/production/build-history extension contradictions reject before either envelope mutates",()=>{
    const a=scenario(undefined,"ordinary",-2);try{
        delivered(a);a.step(2);const world=captureWorldState(a.game),ext=captureExtensionState(a.game),before=a.view(),id=a.units()[0].id;
        const mutate:Array<(e:any,p:any,m:any)=>void>=[
            (_e,p)=>delete p.productionState,(_e,p)=>p.productionState.queues.find((q:any)=>q.type===3).size=1,
            (_e,p)=>p.productionState.queues.find((q:any)=>q.type===3).items.push({technoTypeName:"COURIER",quantity:1,creditsEach:75,creditsSpent:75,creditsSpentLeftover:0,progress:1}),
            (_e,p)=>p.productionState.productionEnabled=!p.productionState.productionEnabled,
            (_e,p)=>delete p.buildLimitState,(_e,p)=>p.buildLimitState.limitedUnitsBuiltByFamily={},
            e=>delete e.moveStates,(e,_p,m)=>e.moveStates=e.moveStates.filter((r:any)=>r!==m),
            (e,_p,m)=>e.moveStates.push(clone(m)),(e,_p,m)=>{const dup=clone(m);dup.state.moveState=0;e.moveStates.push(dup);},
            (_e,_p,m)=>m.state.moveState=0,(_e,_p,m)=>m.state.locomotorState.distanceTravelled++,
            (_e,_p,m)=>m.state.currentWaypoint.rx++,(_e,_p,m)=>m.state.reservedPathNodes=[],
        ];
        for(const corruption of mutate){
            const bad=clone(ext);corruption(bad,bad.players.find((p:any)=>p.playerListIndex===a.local.playerListIndex),bad.moveStates.find((m:any)=>m.objectId===id));
            expect(()=>restoreExtensionState(a.game,bad,{strict:true,superWeaponWorld:a.game})).toThrow();
            expect(a.view()).toEqual(before);expect(captureWorldState(a.game)).toEqual(world);expect(captureExtensionState(a.game)).toEqual(ext);
            const r=new Replay();r.unserialize(a.save());r.extensionState=bad;
            const w=clone(world);w.players.find((p:any)=>p.index!==a.local.playerListIndex).credits+=73;r.worldState=w;
            const b=scenario(r,"ordinary",-2);try{
                expect(()=>b.step(a.game.currentTick)).toThrow(/paid vehicle exit/);
                expect(b.view()).toEqual(before);expect(captureWorldState(b.game)).toEqual(world);expect(captureExtensionState(b.game)).toEqual(ext);
            }finally{b.dispose();}
        }
        console.log("extension corruptions",mutate.length);
    }finally{a.dispose();}
});
// The recognized ordinary post-clear frames have their own strict tests.
for(const offset of [0,1]){
    test("unqualified proven paid vehicle boundary "+offset+" rejects even omitted task",()=>{
        const a=scenario();try{delivered(a);a.step(offset);const state=a.view(),world=captureWorldState(a.game),ext=captureExtensionState(a.game);
            expect(state.unit.inside).toBe(offset<11);expect(state.unit.task.type).toBe("unclassified-move-subclass");
            expect(state.factory.status).toBe(offset<12?1:0);
            for(const omit of [false,true]){
                const w=clone(world);
                if(omit){const actor=w.objects.find((o:any)=>o.id===a.units()[0].id);
                    actor.traits.find((t:any)=>Array.isArray(t.state?.orders)&&Array.isArray(t.state?.tasks)).state.tasks=[];
                    w.players.find((p:any)=>p.index!==a.local.playerListIndex).credits+=73;}
                expect(()=>a.restore(w)).toThrow(/unclassified-move-subclass/);
                expect(a.view()).toEqual(state);expect(captureWorldState(a.game)).toEqual(world);expect(captureExtensionState(a.game)).toEqual(ext);
                const r=new Replay();r.unserialize(a.save());r.worldState=w;const b=scenario(r);
                try{expect(()=>b.step(a.game.currentTick)).toThrow(/unclassified-move-subclass/);expect(b.view()).toEqual(state);expect(captureWorldState(b.game)).toEqual(world);}
                finally{b.dispose();}
            }
        }finally{a.dispose();}
    });
}
for(const kind of ["custom","blocker","wide","cloning","quantity"]){
    test("unsupported genuine vehicle delivery "+kind+" stays unclassified",()=>{
        const mode=(["custom","quantity"].includes(kind)?"ordinary":kind) as ExitScenarioMode;
        const a=scenario(undefined,mode);try{
            a.step(10);if(kind==="custom"){a.rally(27,23);a.step();}
            a.order(kind==="quantity"?2:1);a.until(()=>a.units().length>0);
            const paid=a.host.factoryTrait.deliveringUnit,task=paid.unitOrderTrait.getCurrentTask();
            expect(paid.purchaseValue).toBe(75);expect(task.constructor).toBe(ExitFactoryTask);expect(task.getDeterministicState().type).toBe("unclassified-move-subclass");
            if(kind==="quantity")expect(a.queue.currentSize).toBe(1);
            const r=new Replay();r.unserialize(a.save());const b=scenario(r,mode);
            try{expect(()=>b.step(a.game.currentTick)).toThrow(/unclassified-move-subclass/);}finally{b.dispose();}
        }finally{a.dispose();}
    });
}
test("negative-limit paid vehicle family ledger persists on second ticket and denies a third",()=>{
    const a=scenario(undefined,"ordinary",-2);let b:Scenario|undefined;try{
        delivered(a);const second=delivered(a,2);a.step(2);const v=a.view(),ledger=a.local.captureBuildLimitState();
        expect(second).toBe(240);expect(v.unit.task.type).toBe("paid-vehicle-default-moving-exit");
        expect(a.local.getLimitedUnitsBuilt("COURIER")).toBe(2);
        const r=new Replay();r.unserialize(a.save());b=scenario(r,"ordinary",-2);b.step(a.game.currentTick);
        expect(b.view()).toEqual(v);expect(b.local.captureBuildLimitState()).toEqual(ledger);expect(b.repeat(r.worldState)).toBe(0);
        for(const g of [a,b]){g.step(40);g.move(g.units().at(-1).id,22,24);g.step(90);g.order();g.step(100);}
        expect(a.view()).toEqual(b.view());expect(a.local.getLimitedUnitsBuilt("COURIER")).toBe(2);
        expect(a.local.credits).toBe(850);expect(a.queue.currentSize).toBe(0);expect(a.units().map(o=>o.id)).toEqual([6,7]);expect(a.births).toHaveLength(2);
    }finally{a.dispose();b?.dispose();}
});
