import {test,expect} from "bun:test";
import {resolve} from "node:path";
import {paidHarvestScenario as scenario} from "../helpers/OrdinaryPaidHarvestScenario";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {ObjectType} from "@/engine/type/ObjectType";
import {ORDINARY_PAID_ORE_UNLOAD_TASK,ORDINARY_PAID_ORE_UNLOAD_CHILD} from "@/game/gameobject/task/harvester/OrdinaryPaidOreUnloadType";
const clone=(v:any)=>JSON.parse(JSON.stringify(v));
type Scenario=ReturnType<typeof scenario>;
const snap=(g:Scenario)=>clone({view:g.view(),world:captureWorldState(g.game),extension:captureExtensionState(g.game)});
const replay=(g:Scenario)=>{const r=new Replay();r.unserialize(g.save());return r;};
function paid(g:Scenario,tick:number){
    expect(g.units()).toHaveLength(0);g.step(10);g.order();g.until(()=>g.units().length===1);
    expect(g.game.currentTick).toBe(65);expect(g.births).toEqual([{tick:64,id:9,value:125}]);expect(g.local.credits).toBe(875);
    g.step(tick-g.game.currentTick);
}
function links(g:Scenario,held:boolean){
    const u=g.units()[0],link=u.traits.get(DockableTrait);
    expect(link.dock).toBe(held?g.ref:undefined);expect(link.reservedDock).toBe(held?g.ref:undefined);
    expect(g.ref.dockTrait.captureState()).toEqual({version:1,docked:[held?u.id:null],reserved:[held?u.id:null]});
}
function phase(g:Scenario,start:number,tick:number){
    const v=g.view(),d=v.unit!.descriptor as any,t=g.units()[0].unitOrderTrait.getCurrentTask();
    expect(v.unit!.task).toBe("ReturnOreTask");expect(v.unit!.children).toEqual(["WaitMinutesTask"]);
    expect(d.type).toBe(ORDINARY_PAID_ORE_UNLOAD_TASK);expect(d.children[0].type).toBe(ORDINARY_PAID_ORE_UNLOAD_CHILD);
    expect(d.children[0].ticks).toBe(30-(tick-start));expect(d.children[0].status).toBe(start===tick?0:1);
    expect(d.receipt).toEqual({version:1,actor:9,refinery:3,slot:0,tick:start-1});
    expect(d.origin).toEqual({version:1,paid:{version:1,actor:9,owner:0,factory:6,price:125,tick:64},oreId:2,cell:{rx:31,ry:25},bails:start===324?7:5,cargo:2,tick:start===324?185:500});
    expect(d.actor).toBe(9);expect(d.host).toBe(3);expect(d.factory).toBe(6);expect(d.ore).toBe(2);
    expect(Object.isFrozen(t.paidHarvestOrigin)).toBe(true);expect(Object.isFrozen(t.paidHarvestOrigin.cell)).toBe(true);expect(Object.isFrozen(t.paidOreDockReceipt)).toBe(true);
    expect(v.unit!.tile).toEqual([28,29]);expect(v.unit!.direction).toBe(270);expect(v.unit!.harvest.ore).toBe(2);expect(v.unit!.harvest.gems).toBe(0);
    expect(v.credits).toBe(start===324?875:925);expect(v.built).toBe(1);expect(v.queue.items).toEqual([]);
    expect(v.factory).toEqual({id:6,status:0,member:undefined});expect(v.ore.bails).toBe(start===324?7:5);links(g,true);
}
function sameTick(a:Scenario,b:Scenario){a.step();b.step();expect(snap(b)).toEqual(snap(a));}
for(const start of [324,644])for(const offset of [0,1,5,15,29,30])test(`actual paid ore unload ${start}+${offset} retains exact receipt and consumes lease once`,()=>{
    const a=scenario();let b:Scenario|undefined,c:Scenario|undefined;
    try{
        const tick=start+offset;paid(a,tick);phase(a,start,tick);const anchor=snap(a),r=replay(a);
        b=scenario(r);b.step(tick);expect(snap(b)).toEqual(anchor);phase(b,start,tick);
        const actor=b.units()[0],host=b.ref,ore=b.ore,factory=b.shop;
        // Repeated strict same-world restore neither redraws RNG nor credits nor
        // detaches an already present lease. It restores a concrete new task.
        for(let i=0;i<2;i++){
            const old=actor.unitOrderTrait.getCurrentTask();b.restore(r.worldState);restoreExtensionState(b.game,r.extensionState,{strict:true,superWeaponWorld:b.game});
            expect(actor.unitOrderTrait.getCurrentTask()).not.toBe(old);expect(snap(b)).toEqual(anchor);links(b,true);
            expect(b.units()[0]).toBe(actor);expect(b.ref).toBe(host);expect(b.ore).toBe(ore);expect(b.shop).toBe(factory);
        }
        while(a.game.currentTick<675){sameTick(a,b);const t=a.game.currentTick;
            if(t===355||t===675){expect(a.local.credits).toBe(t===355?925:975);expect(a.view().unit!.harvest.ore).toBe(0);links(a,false);links(b,false);}
            if(t===644)phase(a,644,644);
        }
        expect(a.local.credits).toBe(975);expect(a.view().ore.bails).toBe(5);links(a,false);links(b,false);
        a.stop(9);b.stop(9);while(a.game.currentTick<809)sameTick(a,b);
        expect(a.units()[0].unitOrderTrait.isIdle()).toBe(true);expect(a.local.credits).toBe(975);links(a,false);links(b,false);
        c=scenario(replay(a));c.step(809);expect(snap(c)).toEqual(snap(a));expect(c.units()[0].unitOrderTrait.isIdle()).toBe(true);
        console.log("actual paid ore wait",tick,"payout",start+31,"settled",809,"bank",a.local.credits,"matched",809-tick);
    }finally{a.dispose();b?.dispose();c?.dispose();}
},60000);
function data(w:any,g:Scenario){
    const a=w.objects.find((o:any)=>o.id===9),h=w.objects.find((o:any)=>o.id===3),f=w.objects.find((o:any)=>o.id===6),ore=w.objects.find((o:any)=>o.id===2),
        other=w.objects.find((o:any)=>o.ownerIndex!==g.local.playerListIndex&&o.type===ObjectType.Building),
        wallet=w.players.find((p:any)=>p.index!==g.local.playerListIndex),house=w.players.find((p:any)=>p.index===g.local.playerListIndex),
        ord=a.traits.find((t:any)=>Array.isArray(t.state?.orders)&&Array.isArray(t.state?.tasks)),
        mv=a.traits.find((t:any)=>t.state?.pathIdentity&&"moveState" in t.state),
        harvest=a.traits.find((t:any)=>t.state?.lastGatherExplicit!==undefined),dock=h.traits.find((t:any)=>Array.isArray(t.state?.docked));
    return {w,a,h,f,ore,other,wallet,house,ord,mv,harvest,dock,p:ord.state.tasks[0],c:ord.state.tasks[0]?.children[0]};
}
const badWorld:Array<(d:ReturnType<typeof data>)=>void>=[
    d=>d.w.tick--,d=>d.a.ownerIndex++,d=>d.h.ownerIndex++,d=>d.f.ownerIndex++,d=>d.a.spawned=false,
    d=>d.w.objects.push(clone(d.a)),d=>d.w.objects.push(clone(d.h)),d=>d.w.objects.push(clone(d.ore)),
    d=>d.w.objects=d.w.objects.filter((o:any)=>o!==d.a),d=>d.w.objects=d.w.objects.filter((o:any)=>o!==d.h),d=>d.w.objects=d.w.objects.filter((o:any)=>o!==d.f),d=>d.w.objects=d.w.objects.filter((o:any)=>o!==d.ore),
    d=>{d.w.objects=d.w.objects.filter((o:any)=>o!==d.a);d.w.limboObjects.push(d.a);},
    d=>d.a.position.rx++,d=>d.h.position.ry++,d=>d.f.position.rx++,d=>d.ore.position.rx++,d=>d.a.core.onBridge=true,
    d=>d.a.core.purchaseValue=1,d=>d.a.traits.splice(d.a.traits.indexOf(d.ord),1),d=>d.a.traits.push(clone(d.ord)),d=>d.ord.state.tasks=[],d=>d.ord.state.tasks.push(clone(d.p)),
    d=>d.a.traits.splice(d.a.traits.indexOf(d.mv),1),d=>d.a.traits.push(clone(d.mv)),d=>d.mv.state.moveState=1,d=>d.mv.state.velocity.z++,d=>d.mv.state.disabled=true,
    d=>d.harvest.state.ore=1,d=>d.harvest.state.gems=1,d=>d.harvest.state.status=7,d=>d.harvest.state.lastOreSite.x++,d=>d.harvest.state.lastGatherExplicit=true,
    d=>d.h.traits.splice(d.h.traits.indexOf(d.dock),1),d=>d.h.traits.push(clone(d.dock)),d=>d.dock.state.docked[0]=null,d=>d.dock.state.reserved[0]=null,
    d=>d.dock.state.docked[0]=d.h.id,d=>d.dock.state.reserved[0]=d.f.id,d=>d.dock.state.docked.push(d.a.id),d=>d.dock.state.reserved.push(d.a.id),
    d=>d.p.type="unclassified-task",d=>d.p.version=2,d=>d.p.actor=d.h.id,d=>d.p.host=d.f.id,d=>d.p.factory=d.h.id,d=>d.p.ore=d.a.id,
    d=>d.p.status=0,d=>d.p.cancellable=false,d=>d.p.preventOpportunityFire=false,d=>d.p.cargo=1,d=>d.p.credits++,d=>d.p.built++,d=>d.p.queue.size=1,
    d=>d.p.origin.paid.price=1,d=>d.p.origin.paid.actor=d.h.id,d=>d.p.origin.paid.owner++,d=>d.p.origin.paid.tick--,d=>d.p.origin.paid.factory=d.h.id,
    d=>d.p.origin.oreId=d.a.id,d=>d.p.origin.cell.rx++,d=>d.p.origin.bails--,d=>d.p.origin.cargo=1,d=>d.p.origin.tick--,d=>delete d.p.origin,
    d=>d.p.receipt.refinery=d.f.id,d=>d.p.receipt.actor=d.h.id,d=>d.p.receipt.slot=1,d=>d.p.receipt.tick--,d=>delete d.p.receipt,
    d=>d.p.dock.docked[0]=null,d=>d.p.dock.reserved[0]=null,d=>d.p.children=[],d=>d.p.children.push(clone(d.c)),d=>d.c.type="wait-ticks",d=>d.c.version=2,
    d=>d.c.actor=d.h.id,d=>d.c.host=d.f.id,d=>d.c.ticks++,d=>d.c.status=4,d=>d.c.blocking=false,d=>d.c.children.push(clone(d.c)),
    d=>d.house.credits++,d=>d.house.unitsBuilt[String(ObjectType.Vehicle)]++,d=>delete d.house.unitsBuilt[String(ObjectType.Vehicle)],d=>delete d.house.buildLimitState,d=>d.house.buildLimitState.limitedUnitsBuiltByFamily={},
    d=>{d.other.position.rx=d.a.position.rx;d.other.position.ry=d.a.position.ry;},d=>{d.other.position.rx=d.ore.position.rx;d.other.position.ry=d.ore.position.ry;},
    d=>d.other.traits.push({key:"DockTrait",state:{version:1,docked:[d.a.id],reserved:[null]}}),
    d=>d.other.traits.push({key:"DockTrait",state:{version:1,docked:[null],reserved:[d.a.id]}}),
    d=>d.other.traits.push({key:"TransportTrait",state:{heldUnitIds:[d.a.id]}}),d=>d.other.traits.push({key:"TransportTrait",state:{loadQueueUnitIds:[d.a.id]}}),
    d=>d.other.traits.push({key:"GarrisonTrait",state:{occupantObjectIds:[d.a.id]}}),d=>d.other.traits.push({key:"ares-carryall-hold",state:{cargoId:d.a.id}}),
];
for(const tick of [324,674])test(`ordinary paid ore malformed source/lease/timer/ledger ${tick} rejects before any mutable wallet`,()=>{
    const a=scenario(undefined,"ordinary",-1);try{
        paid(a,tick);const before=snap(a),r=replay(a);expect(a.local.getLimitedUnitsBuilt("MINER")).toBe(1);
        for(const [i,mutate] of badWorld.entries()){
            const w=clone(r.worldState),d=data(w,a);d.wallet.credits+=73;mutate(d);
            expect(()=>a.restore(w),`bad world ${i}`).toThrow();expect(snap(a),`unchanged bad world ${i}`).toEqual(before);links(a,true);
        }
        // Cold combined probes use actual malformed envelopes, including sole
        // world omissions; direct probes above cover every individual field.
        for(const i of [2,21,33,36,37,54,66,73,80,89]){
            const mutate=badWorld[i];if(!mutate)continue;
            const bad=replay(a),w=clone(bad.worldState),d=data(w,a);d.wallet.credits+=73;mutate(d);bad.worldState=w;
            const b=scenario(bad,"ordinary",-1);try{expect(()=>b.step(tick),`cold bad world ${i}`).toThrow();expect(snap(b)).toEqual(before);links(b,true);}finally{b.dispose();}
        }
        console.log("ordinary paid ore malformed world",tick,badWorld.length);
    }finally{a.dispose();}
},90000);
const badExtension:Array<(e:any,g:Scenario)=>void>=[
    e=>delete e.moveStates,e=>e.moveStates=e.moveStates.filter((r:any)=>r.objectId!==9),
    e=>e.moveStates.push(clone(e.moveStates.find((r:any)=>r.objectId===9))),e=>e.moveStates.find((r:any)=>r.objectId===9).state.velocity.z++,
    e=>e.moveStates.find((r:any)=>r.objectId===9).state.moveState=1,e=>e.moveStates.find((r:any)=>r.objectId===9).state.currentWaypoint={rx:30,ry:29},
    e=>e.players=e.players.filter((r:any)=>r.playerListIndex!==0),e=>e.players.push(clone(e.players.find((r:any)=>r.playerListIndex===0))),
    e=>delete e.players.find((r:any)=>r.playerListIndex===0).productionState,e=>e.players.find((r:any)=>r.playerListIndex===0).productionState.queues=[],
    e=>delete e.players.find((r:any)=>r.playerListIndex===0).buildLimitState,e=>e.players.find((r:any)=>r.playerListIndex===0).buildLimitState.limitedUnitsBuiltByFamily={},
];
for(const tick of [329,674])test(`ordinary paid ore cross-envelope duplicate/omitted movement and production ledger ${tick} reject before world writes`,()=>{
    const a=scenario(undefined,"ordinary",-1);try{
        paid(a,tick);const before=snap(a),r=replay(a);
        for(const [i,mutate] of [...badExtension,undefined].entries()){
            const e=mutate?clone(r.extensionState):undefined;mutate?.(e,a);
            expect(()=>restoreExtensionState(a.game,e,{strict:true,superWeaponWorld:a.game}),`extension ${i}`).toThrow();expect(snap(a)).toEqual(before);
            const bad=replay(a),w=clone(bad.worldState);data(w,a).wallet.credits+=73;bad.worldState=w;bad.extensionState=e;
            const b=scenario(bad,"ordinary",-1);try{expect(()=>b.step(tick),`cold extension ${i}`).toThrow();expect(snap(b)).toEqual(before);links(b,true);}finally{b.dispose();}
        }
    }finally{a.dispose();}
},90000);
for(const tick of [65,90,154,170,185,186,315,323,355])test(`actual ordinary prior/other stage ${tick} stays unsupported`,()=>{
    const a=scenario();try{paid(a,tick);const before=snap(a),r=replay(a),b=scenario(r);try{
        expect(before.view.unit.descriptor.type).toMatch(/unclassified/);expect(()=>b.step(tick)).toThrow(/unclassified/);expect(snap(b)).toEqual(before);
    }finally{b.dispose();}
    if([186,315,323].includes(tick)){
        const w=clone(r.worldState),d=data(w,a);d.wallet.credits+=73;d.ord.state.tasks=[];expect(()=>a.restore(w)).toThrow(/unqualified ordinary paid ore return phase/);expect(snap(a)).toEqual(before);
    }}finally{a.dispose();}
},30000);
for(const mode of ["gem","chrono","no-refinery"] as const)test(`actual unsupported ${mode} harvest has no paid ordinary unloading codec`,()=>{
    const a=scenario(undefined,mode);try{
        a.step(10);a.order();a.until(()=>a.units().length===1);
        if(mode==="no-refinery")a.step(30);else a.until(()=>a.units()[0].harvesterTrait.status===8);
        const v=a.view(),r=replay(a),b=scenario(r,mode);
        try{expect(v.unit!.descriptor?.type).toMatch(/unclassified/);expect(()=>b.step(a.game.currentTick)).toThrow(/unclassified/);expect(snap(b)).toEqual(snap(a));}finally{b.dispose();}
    }finally{a.dispose();}
},30000);
for(const mode of ["partial","storage","purifier","multidock","multiple-miners"] as const)test(`actual unsupported ${mode} unload keeps original cargo/lease/payout`,()=>{
    const a=scenario(undefined,mode);try{
        a.step(10);a.order();a.until(()=>a.births.length===1);
        const id=a.births[0].id,u=a.game.world.getObjectById(id) as any;
        a.until(()=>u.harvesterTrait.status===8,2000);const tick=a.game.currentTick,bank=a.local.credits,ore=u.harvesterTrait.ore,
            before=snap(a),d=u.unitOrderTrait.getCurrentTask().getDeterministicState();
        expect(u.harvesterTrait.getPaidOrdinaryOrigin()).toBeDefined();expect(d.type).toBe("unclassified-task");
        expect(u.traits.get(DockableTrait).dock).toBe(a.ref);expect(u.traits.get(DockableTrait).reservedDock).toBe(a.ref);
        const b=scenario(replay(a),mode);try{expect(()=>b.step(tick)).toThrow(/unclassified/);expect(snap(b)).toEqual(before);}finally{b.dispose();}
        expect(ore).toBe(mode==="partial"?1:2);
        a.step(31);expect(u.harvesterTrait.ore).toBe(0);expect(u.traits.get(DockableTrait).dock).toBeUndefined();expect(u.traits.get(DockableTrait).reservedDock).toBeUndefined();
        expect(a.local.credits-bank).toBe(mode==="storage"?0:mode==="partial"?25:mode==="purifier"?62:50);
        expect(a.local.tiberiumStorage).toBe(mode==="storage"?2:0);
    }finally{a.dispose();}
},30000);
test("paid negative lifetime miner ledger survives true unload and denies duplicate purchase",()=>{
    const a=scenario(undefined,"ordinary",-1);let b:Scenario|undefined;
    try{paid(a,354);b=scenario(replay(a),"ordinary",-1);b.step(354);
        expect(a.local.getLimitedUnitsBuilt("MINER")).toBe(1);expect(b.local.captureBuildLimitState()).toEqual(a.local.captureBuildLimitState());
        for(const g of [a,b]){g.step(675-354);g.stop(9);g.step(809-675);g.order();g.step(100);}
        expect(snap(b)).toEqual(snap(a));expect(a.local.credits).toBe(975);expect(a.births).toHaveLength(1);expect(a.local.getLimitedUnitsBuilt("MINER")).toBe(1);
    }finally{a.dispose();b?.dispose();}
},30000);
test("ordinary paid ore checkpoint leaf registries initialize from fresh import orders",()=>{
    const cwd=resolve(import.meta.dir,"../../..");
    for(const f of ["src/game/gameobject/task/harvester/OrdinaryPaidOreUnloadType","src/game/gameobject/task/harvester/OrdinaryPaidOreUnloadCheckpoint","src/game/gameobject/task/harvester/ReturnOreTask","src/game/gameobject/task/harvester/GatherOreTask","src/game/gameobject/trait/HarvesterTrait","src/game/state/OrdinaryPaidOreUnloadPreflight","src/game/state/WorldStateSnapshot","src/game/state/ExtensionStateSnapshot","src/network/gamestate/SoloPlayTurnManager","src/test/helpers/OrdinaryPaidHarvestScenario"]){
        const r=Bun.spawnSync([process.execPath,"-e",`import * as entry from "./${f}";if(!Object.keys(entry).length)throw Error("Missing exports");`],{cwd,stdout:"pipe",stderr:"pipe"});
        expect(r.exitCode,new TextDecoder().decode(r.stderr)).toBe(0);
    }
},30000);
