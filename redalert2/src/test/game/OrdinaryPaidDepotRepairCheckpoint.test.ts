import {test,expect} from "bun:test";
import {resolve} from "node:path";
import {ordinaryPaidDepotRepairScenario as scenario} from "../helpers/OrdinaryPaidDepotRepairScenario";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {ObjectType} from "@/engine/type/ObjectType";
import {ORDINARY_PAID_DEPOT_REPAIR_KEY as key} from "@/game/gameobject/task/OrdinaryPaidDepotRepairType";
const clone=(v:any)=>JSON.parse(JSON.stringify(v));
type Scenario=ReturnType<typeof scenario>;
const snap=(g:Scenario)=>clone({view:g.view(),world:captureWorldState(g.game),extension:captureExtensionState(g.game)});
const replay=(g:Scenario)=>{const r=new Replay();r.unserialize(g.save());return r;};
function paid(a:Scenario,tick:number){
    expect(a.units()).toHaveLength(0);a.prepare();expect(a.game.currentTick).toBe(83);
    expect(a.births).toEqual([{tick:64,id:8,value:240,paid:true,spawned:true}]);
    expect(a.view().deliveryReceipts).toEqual([{version:1,factory:4,member:8,price:240,tick:73,rally:{rx:31,ry:23}}]);
    expect(a.local.credits).toBe(760);expect(a.view().actor!.hp).toBe(200);a.step(tick-a.game.currentTick);
}
function links(a:Scenario,on:boolean){
    const u=a.units()[0],l=u.traits.get(DockableTrait);
    expect(l.dock).toBe(on?a.depot:undefined);expect(l.reservedDock).toBeUndefined();
    expect(a.depot.dockTrait.captureState()).toEqual({version:1,docked:[on?u.id:null],reserved:[null]});
}
function receipt(a:Scenario,tick:number){
    const v=a.view(),pulse=202+10*Math.floor((tick-203)/10),n=1+Math.floor((tick-203)/10),h=a.depot,
        d=captureWorldState(a.game).objects.find(o=>o.id===h.id)!.core[key] as any,link=a.units()[0].traits.get(DockableTrait);
    expect(v.actor).toMatchObject({id:8,price:240,hp:200+10*n,dock:1,reserved:null,tile:[24,29],idle:true,task:null});
    expect(v.host).toMatchObject({id:1,status:1,cooldown:9-(tick-203)%10,lastSuccess:true,berth:[24,29],rally:[29,29],lease:{version:1,docked:[8],reserved:[null]}});
    expect(v.credits).toBe(760-2*n);expect(v.built).toBe(1);expect(v.queue.items).toEqual([]);expect(v.shop).toEqual({id:4,status:0,member:null});
    expect(d).toEqual({version:1,actor:8,host:1,factory:4,owner:0,paid:{version:1,actor:8,owner:0,factory:4,price:240,tick:73,rally:{rx:31,ry:23}},
        dock:{version:1,actor:8,host:1,owner:0,slot:0,tick:201,hp:200,credits:760,rally:{rx:29,ry:29}},
        pulse:{version:1,actor:8,host:1,tick:pulse,beforeHp:200+10*(n-1),afterHp:200+10*n,beforeCredits:760-2*(n-1),afterCredits:760-2*n,fee:2,amount:10},
        math:{period:9,step:10,fee:2,percent:0.25,rate:0.01},status:1,cooldownTicks:9-(tick-203)%10,lastRepairTickSuccessful:true,
        hp:200+10*n,credits:760-2*n,built:1,lease:{version:1,docked:[8],reserved:[null]},berth:{rx:24,ry:29},rally:{rx:29,ry:29}});
    expect(Object.isFrozen(link.getOrdinaryPaidDepotDelivery())).toBe(true);expect(Object.isFrozen(link.getOrdinaryPaidDepotDelivery().rally)).toBe(true);
    expect(Object.isFrozen(link.getOrdinaryPaidDepotDock())).toBe(true);expect(Object.isFrozen(link.getOrdinaryPaidDepotDock().rally)).toBe(true);
    expect(Object.isFrozen(h.unitRepairTrait.ordinaryPaidDepotPulse)).toBe(true);links(a,true);
}
function repeat(g:Scenario,r:Replay){
    const game=g.game as any,random=game.generateRandom,int=game.generateRandomInt;let draws=0;
    game.generateRandom=function(...args:any[]){draws++;return random.apply(this,args);};game.generateRandomInt=function(...args:any[]){draws++;return int.apply(this,args);};
    try{for(let i=0;i<2;i++){g.restore(r.worldState);g.restoreExt(r.extensionState);}}finally{game.generateRandom=random;game.generateRandomInt=int;}
    return draws;
}
for(const tick of [203,204,208,212,243,244,248,252,283,284,288,292])test(`actual paid depot repaired actor cooldown ${tick} cold and strict repeat`,()=>{
    const a=scenario();let b:Scenario|undefined,c:Scenario|undefined;
    try{
        paid(a,tick);receipt(a,tick);const anchor=snap(a),r=replay(a);b=scenario(r);b.step(tick);expect(snap(b)).toEqual(anchor);receipt(b,tick);
        const actor=b.units()[0],depot=b.depot,shop=b.shop,link=actor.traits.get(DockableTrait),origin=link.getOrdinaryPaidDepotDelivery(),dock=link.getOrdinaryPaidDepotDock();
        expect(repeat(b,r)).toBe(0);expect(snap(b)).toEqual(anchor);expect(b.units()[0]).toBe(actor);expect(b.depot).toBe(depot);expect(b.shop).toBe(shop);
        expect(link.getOrdinaryPaidDepotDelivery()).toBe(origin);expect(link.getOrdinaryPaidDepotDock()).toBe(dock);
        while(a.game.currentTick<421){a.step();b.step();expect(snap(b)).toEqual(snap(a));const t=a.game.currentTick;
            if(t<=292&&((t-203)%10===0))receipt(a,t);
            if(t===293){expect(a.view().actor!.hp).toBe(300);expect(a.local.credits).toBe(740);links(a,true);}
            if(t===303){links(a,false);links(b,false);expect(a.repairs).toEqual([{tick:202,type:"start",actor:8},{tick:302,type:"finish",actor:8}]);}
        }
        expect(a.view().actor).toMatchObject({id:8,hp:300,tile:[29,29],idle:true,dock:null,reserved:null});expect(a.local.credits).toBe(740);expect(a.births).toHaveLength(1);
        const end=replay(a);c=scenario(end);c.step(421);expect(snap(c)).toEqual(snap(a));links(c,false);expect(repeat(c,end)).toBe(0);expect(snap(c)).toEqual(snap(a));
        console.log("actual paid depot clock",tick,"settled",421,"hp",300,"wallet",740,"paired",421-tick);
    }finally{a.dispose();b?.dispose();c?.dispose();}
},30000);
function data(w:any,g:Scenario){
    const a=w.objects.find((o:any)=>o.id===8),h=w.objects.find((o:any)=>o.id===1),f=w.objects.find((o:any)=>o.id===4),
        other=w.objects.find((o:any)=>o.ownerIndex!==g.local.playerListIndex&&o.type===ObjectType.Building),
        wallet=w.players.find((p:any)=>p.index!==g.local.playerListIndex&&!g.game.getPlayer(p.index).isNeutral),house=w.players.find((p:any)=>p.index===g.local.playerListIndex),
        d=h.traits.find((t:any)=>Array.isArray(t.state?.docked)),mv=a.traits.find((t:any)=>t.state?.pathIdentity&&"moveState" in t.state),
        ord=a.traits.find((t:any)=>Array.isArray(t.state?.orders)&&Array.isArray(t.state?.tasks)),p=h.core[key];
    return {w,a,h,f,other,wallet,house,d,mv,ord,p};
}
const badWorld:Array<(d:ReturnType<typeof data>)=>void>=[
    d=>d.w.tick--,d=>d.w.objects.push(clone(d.a)),d=>d.w.objects.push(clone(d.h)),d=>d.w.objects.push(clone(d.f)),
    d=>d.w.objects=d.w.objects.filter((o:any)=>o!==d.a),d=>d.w.objects=d.w.objects.filter((o:any)=>o!==d.h),d=>d.w.objects=d.w.objects.filter((o:any)=>o!==d.f),
    d=>d.a.ownerIndex++,d=>d.h.ownerIndex++,d=>d.f.ownerIndex++,d=>d.a.spawned=false,d=>d.h.spawned=false,
    d=>{d.w.objects=d.w.objects.filter((o:any)=>o!==d.a);d.w.limboObjects.push(d.a);},
    d=>d.a.position.rx++,d=>d.h.position.ry++,d=>d.f.position.rx++,d=>d.a.position.tileOffset[0]++,d=>d.a.core.onBridge=true,d=>d.a.core.purchaseValue=1,d=>d.a.core.healthHitPoints--,
    d=>d.a.traits.splice(d.a.traits.indexOf(d.ord),1),d=>d.a.traits.push(clone(d.ord)),d=>d.ord.state.tasks=[{type:"wait-ticks",status:0,children:[],ticks:1}],
    d=>d.a.traits.splice(d.a.traits.indexOf(d.mv),1),d=>d.a.traits.push(clone(d.mv)),d=>d.mv.state.moveState=1,d=>d.mv.state.velocity.z++,d=>d.mv.state.disabled=true,
    d=>d.h.traits.splice(d.h.traits.indexOf(d.d),1),d=>d.h.traits.push(clone(d.d)),d=>d.d.state.docked[0]=null,d=>d.d.state.reserved[0]=d.a.id,d=>d.d.state.docked[0]=d.f.id,d=>d.d.state.docked.push(d.a.id),
    d=>delete d.h.core[key],d=>d.h.core[key]=null,d=>d.other.core[key]=clone(d.p),d=>d.p.version=2,d=>d.p.actor=d.h.id,d=>d.p.host=d.f.id,d=>d.p.factory=d.h.id,d=>d.p.owner++,
    d=>d.p.paid.actor=d.h.id,d=>d.p.paid.factory=d.h.id,d=>d.p.paid.owner++,d=>d.p.paid.price=1,d=>d.p.paid.tick--,d=>d.p.paid.rally.rx++,d=>delete d.p.paid,
    d=>d.p.dock.actor=d.h.id,d=>d.p.dock.host=d.f.id,d=>d.p.dock.owner++,d=>d.p.dock.slot=1,d=>d.p.dock.tick--,d=>d.p.dock.hp--,d=>d.p.dock.credits++,d=>d.p.dock.rally.rx++,d=>delete d.p.dock,
    d=>d.p.pulse.actor=d.h.id,d=>d.p.pulse.host=d.f.id,d=>d.p.pulse.tick--,d=>d.p.pulse.beforeHp--,d=>d.p.pulse.afterHp++,d=>d.p.pulse.beforeCredits++,d=>d.p.pulse.afterCredits++,d=>d.p.pulse.fee++,d=>d.p.pulse.amount++,d=>delete d.p.pulse,
    d=>d.p.math.period++,d=>d.p.math.step++,d=>d.p.math.fee++,d=>d.p.math.rate=0,d=>d.p.math.percent=0,d=>delete d.p.math,
    d=>d.p.status=0,d=>d.p.cooldownTicks++,d=>d.p.cooldownTicks=-1,d=>delete d.p.cooldownTicks,d=>d.p.lastRepairTickSuccessful=false,d=>d.p.hp++,d=>d.p.credits++,d=>d.p.built++,
    d=>d.p.lease.docked[0]=null,d=>d.p.lease.reserved[0]=d.a.id,d=>d.p.berth.rx++,d=>d.p.rally.rx++,d=>delete d.p.rally,
    d=>d.house.credits++,d=>d.house.unitsBuilt[String(ObjectType.Vehicle)]++,d=>delete d.house.unitsBuilt[String(ObjectType.Vehicle)],d=>delete d.house.buildLimitState,d=>d.house.buildLimitState.limitedUnitsBuiltByFamily={},
    d=>{d.other.position.rx=d.a.position.rx;d.other.position.ry=d.a.position.ry;},d=>{d.other.position.rx=d.p.rally.rx;d.other.position.ry=d.p.rally.ry;},
    d=>d.other.traits.push({key:"DockTrait",state:{version:1,docked:[d.a.id],reserved:[null]}}),d=>d.other.traits.push({key:"DockTrait",state:{version:1,docked:[null],reserved:[d.a.id]}}),
    d=>d.other.traits.push({key:"TransportTrait",state:{heldUnitIds:[d.a.id]}}),d=>d.other.traits.push({key:"TransportTrait",state:{loadQueueUnitIds:[d.a.id]}}),d=>d.other.traits.push({key:"GarrisonTrait",state:{occupantObjectIds:[d.a.id]}}),d=>d.other.traits.push({key:"ares-carryall-hold",state:{cargoId:d.a.id}}),
    d=>d.h.traits.push({key:"UnitRepairTrait",state:clone(d.p)}),d=>d.h.traits.push({key:"UnitRepairTrait2",state:clone(d.p)}),d=>d.w.traits.push({key,state:clone(d.p)}),d=>d.house.traits.push({key,state:clone(d.p)}),
];
for(const tick of [203,292])test(`ordinary paid depot malformed world ${tick} refuses before unrelated wallet`,()=>{
    const a=scenario(undefined,"ordinary",-1);try{
        paid(a,tick);const before=snap(a),r=replay(a);expect(a.local.getLimitedUnitsBuilt("MAINTVAN")).toBe(1);
        for(const [i,mutate] of badWorld.entries()){
            const w=clone(r.worldState),d=data(w,a);d.wallet.credits+=73;mutate(d);expect(()=>a.restore(w),`broken world ${i}`).toThrow();expect(snap(a),`unchanged ${i}`).toEqual(before);links(a,true);
        }
        for(const i of [7,29,34,35,36,47,54,70,75,87,94,99]){
            const mutate=badWorld[i];if(!mutate)continue;
            const r=replay(a),w=clone(r.worldState),d=data(w,a);d.wallet.credits+=73;mutate(d);r.worldState=w;
            const b=scenario(r,"ordinary",-1);try{expect(()=>b.step(tick),`cold broken world ${i}`).toThrow();expect(snap(b)).toEqual(before);links(b,true);}finally{b.dispose();}
        }
        console.log("ordinary paid depot malformed world",tick,badWorld.length);
    }finally{a.dispose();}
},60000);
const badExtension:Array<(e:any)=>void>=[
    e=>delete e.moveStates,e=>e.moveStates=e.moveStates.filter((r:any)=>r.objectId!==8),e=>e.moveStates.push(clone(e.moveStates.find((r:any)=>r.objectId===8))),
    e=>e.moveStates.find((r:any)=>r.objectId===8).state.velocity.z++,e=>e.moveStates.find((r:any)=>r.objectId===8).state.moveState=1,e=>e.moveStates.find((r:any)=>r.objectId===8).state.currentWaypoint={rx:24,ry:29},
    e=>e.players=e.players.filter((r:any)=>r.playerListIndex!==0),e=>e.players.push(clone(e.players.find((r:any)=>r.playerListIndex===0))),
    e=>delete e.players.find((r:any)=>r.playerListIndex===0).productionState,e=>e.players.find((r:any)=>r.playerListIndex===0).productionState.queues=[],
    e=>delete e.players.find((r:any)=>r.playerListIndex===0).buildLimitState,e=>e.players.find((r:any)=>r.playerListIndex===0).buildLimitState.limitedUnitsBuiltByFamily={},
];
for(const tick of [208,292])test(`ordinary paid depot cross-envelope movement and owner production ${tick} reject before world writes`,()=>{
    const a=scenario(undefined,"ordinary",-1);try{paid(a,tick);const before=snap(a),r=replay(a);
        for(const [i,mutate] of [...badExtension,undefined].entries()){
            const e=mutate?clone(r.extensionState):undefined;mutate?.(e);
            expect(()=>restoreExtensionState(a.game,e,{strict:true,superWeaponWorld:a.game}),`bad extension ${i}`).toThrow();expect(snap(a)).toEqual(before);
            const bad=replay(a),w=clone(bad.worldState);data(w,a).wallet.credits+=73;bad.worldState=w;bad.extensionState=e;
            const b=scenario(bad,"ordinary",-1);try{expect(()=>b.step(tick),`cold extension ${i}`).toThrow();expect(snap(b)).toEqual(before);links(b,true);}finally{b.dispose();}
        }
    }finally{a.dispose();}
},60000);
for(const tick of [84,100,202,293,302])test(`marked ordinary paid depot unsupported approach/prepaid/full-held ${tick} refuses even omitted`,()=>{
    const a=scenario();try{
        paid(a,tick);const before=snap(a),r=replay(a),h=r.worldState.objects.find((o:any)=>o.id===a.depot.id);expect(h.core[key]).toBeUndefined();
        for(const omit of [false,true]){
            const bad=replay(a),w=clone(bad.worldState),d=data(w,a);if(omit){d.wallet.credits+=73;d.ord.state.tasks=[];d.d.state.docked[0]=null;d.d.state.reserved[0]=null;}
            expect(()=>a.restore(w)).toThrow(/unqualified ordinary paid depot/);expect(snap(a)).toEqual(before);
            bad.worldState=w;const b=scenario(bad);try{expect(()=>b.step(tick)).toThrow(/unqualified ordinary paid depot/);expect(snap(b)).toEqual(before);}finally{b.dispose();}
        }
    }finally{a.dispose();}
},30000);
test("actual direct displaced paid depot clock is refused unchanged, not generalized",()=>{
    const a=scenario(),b=scenario();try{paid(a,203);paid(b,206);const w=captureWorldState(a.game),before=snap(b);
        expect(b.view().host.cooldown).toBe(6);expect(()=>b.restore(w)).toThrow(/exact replay clock/);expect(snap(b)).toEqual(before);
    }finally{a.dispose();b.dispose();}
},30000);
for(const mode of ["free","multidock","insufficient","custom-rally","preplaced"] as const)test(`unmarked actual ${mode} repair keeps original gameplay, no clock codec claim`,()=>{
    const a=scenario(undefined,mode);try{
        if(mode==="preplaced"){a.step(10);a.dock();}else a.prepare();
        a.until(()=>a.depot.unitRepairTrait.status===1&&a.units()[0].unitOrderTrait.isIdle());
        const v=a.view(),u=a.units()[0],h=captureWorldState(a.game).objects.find(o=>o.id===a.depot.id)!;
        expect(h.core[key]).toBeUndefined();expect(u.traits.get(DockableTrait).getOrdinaryPaidDepotDock()).toBeUndefined();
        expect(u.traits.get(DockableTrait).dock).toBe(a.depot);expect(v.actor!.reserved).toBeNull();
        if(mode==="preplaced"){expect(a.births).toEqual([]);expect(u.traits.get(DockableTrait).getOrdinaryPaidDepotDelivery()).toBeUndefined();expect(v.actor!.hp).toBe(160);expect(v.credits).toBe(998);}
        else{expect(a.births[0].paid).toBe(true);expect(v.actor!.hp).toBe(mode==="insufficient"?205:210);expect(v.credits).toBe(mode==="free"?760:mode==="insufficient"?0:758);}
        if(mode==="insufficient"){a.step(20);expect(a.local.credits).toBe(0);expect(a.view().actor!.hp).toBe(205);}
        else{a.until(()=>a.units()[0].healthTrait.getHitPoints()===300&&!a.depot.dockTrait.isDocked(a.units()[0])&&a.units()[0].unitOrderTrait.isIdle());
            expect(a.view().actor!.tile).toEqual(mode==="custom-rally"?[32,27]:[29,29]);expect(a.view().actor!.hp).toBe(300);expect(a.local.credits).toBe(mode==="free"?760:mode==="preplaced"?970:740);}
        console.log("actual unsupported repair",mode,v.tick,v.credits,v.actor!.hp,"final",a.view().credits,a.view().actor!.hp);
    }finally{a.dispose();}
},30000);
test("actual paid negative lifetime repair ledger denies second paid purchase after finish",()=>{
    const a=scenario(undefined,"ordinary",-1);let b:Scenario|undefined;try{paid(a,243);b=scenario(replay(a),"ordinary",-1);b.step(243);
        expect(a.local.getLimitedUnitsBuilt("MAINTVAN")).toBe(1);expect(b.local.captureBuildLimitState()).toEqual(a.local.captureBuildLimitState());
        for(const g of [a,b]){g.step(421-243);g.order();g.step(100);}expect(snap(b)).toEqual(snap(a));expect(a.local.credits).toBe(740);expect(a.births).toHaveLength(1);expect(a.local.getLimitedUnitsBuilt("MAINTVAN")).toBe(1);
    }finally{a.dispose();b?.dispose();}
},30000);
test("ordinary paid depot leaf and exact graph initialization fresh processes",()=>{
    const cwd=resolve(import.meta.dir,"../../..");
    for(const f of ["src/game/gameobject/BuildStatus","src/game/gameobject/trait/AirSpawnTrait","src/game/gameobject/trait/VeteranTrait","src/game/gameobject/task/move/MoveTask","src/game/gameobject/task/AttackTask","src/game/gameobject/task/OrdinaryPaidDepotRepairType","src/game/gameobject/task/OrdinaryPaidDepotRepairCheckpoint","src/game/gameobject/trait/DockableTrait","src/game/gameobject/trait/UnitRepairTrait","src/game/gameobject/task/MoveToDockTask","src/game/gameobject/task/move/ExitFactoryTask","src/game/order/DockOrder","src/game/state/OrdinaryPaidDepotRepairPreflight","src/game/state/WorldStateSnapshot","src/game/state/ExtensionStateSnapshot","src/network/gamestate/SoloPlayTurnManager","src/test/helpers/OrdinaryPaidDepotRepairScenario"]){
        const r=Bun.spawnSync([process.execPath,"-e",`import * as entry from "./${f}";if(!Object.keys(entry).length)throw Error("Missing exports");`],{cwd,stdout:"pipe",stderr:"pipe"});expect(r.exitCode,new TextDecoder().decode(r.stderr)).toBe(0);
    }
    const identity=Bun.spawnSync([process.execPath,"-e",'import {BuildStatus as leaf} from "./src/game/gameobject/BuildStatus";import {BuildStatus as published} from "./src/game/gameobject/Building";if(leaf!==published||leaf.BuildUp!==0||leaf.Ready!==1||leaf.BuildDown!==2)throw Error("Changed BuildStatus identity or values");'],{cwd,stdout:"pipe",stderr:"pipe"});
    expect(identity.exitCode,new TextDecoder().decode(identity.stderr)).toBe(0);
},30000);

for(const mode of ["unaffordable-whole-hp","affordable-whole-hp"] as const)test(`stock actual depot whole HP affordability ${mode}`,()=>{
    const a=scenario(undefined,mode);
    try{
        a.prepare();
        const u=a.units()[0], before=mode==="unaffordable-whole-hp"?1:2;
        expect(a.births).toHaveLength(1);
        expect(a.births[0]).toMatchObject({value:240,paid:true,spawned:true});
        expect(u.healthTrait.getHitPoints()).toBe(200);
        expect(a.local.credits).toBe(before);
        a.until(()=>u.traits.get(DockableTrait).dock===a.depot);
        a.step(30);
        expect(a.depot.dockTrait.captureState()).toEqual({version:1,docked:[u.id],reserved:[null]});
        expect(u.healthTrait.getHitPoints()).toBe(mode==="unaffordable-whole-hp"?200:201);
        expect(a.local.credits).toBe(mode==="unaffordable-whole-hp"?1:0);
        expect(a.repairs.filter(e=>e.type==="start")).toHaveLength(mode==="unaffordable-whole-hp"?0:1);
        expect(a.repairs.filter(e=>e.type==="finish")).toHaveLength(0);
    }finally{a.dispose();}
},30000);
