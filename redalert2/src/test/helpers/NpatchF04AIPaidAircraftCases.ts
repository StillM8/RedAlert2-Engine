import assert from "node:assert/strict";
import {ObjectType} from "@/engine/type/ObjectType";
import {TerrainType} from "@/engine/type/TerrainType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";
import type {AircraftOptions,runF04PaidAircraft} from "./NpatchF04AIPaidAircraft";
type Result=ReturnType<typeof runF04PaidAircraft>;
type Case={name:string,opts:AircraftOptions,verify:(r:Result)=>void};
export const aircraftCases:Case[]=[];
const add=(name:string,opts:AircraftOptions,verify:(r:Result)=>void)=>aircraftCases.push({name,opts,verify});
const common={edition:"extended-169",limitSwitch:false,beforeTicks:230,afterTicks:450} as const;
function paid(r:Result,ai:number,human:number,pending=0,spent=0){
    const a=r.after,bot=a.births.filter(b=>b.ai),local=a.births.filter(b=>!b.ai);
    assert.equal(a.botDefeated,false);assert.equal(a.botBuilt,ai);assert.equal(a.humanBuilt,human);
    assert.equal(bot.length,ai);assert.equal(local.length,human);
    assert(a.births.every(b=>b.paid===300&&b.cost===300&&b.facility!==null));
    assert.equal(new Set(a.births.map(b=>b.id)).size,a.births.length);
    assert.equal(a.botCredits,r.bank-300*ai-spent);assert.equal(a.humanCredits,r.bank-300*human);
    assert.equal(a.botq.size,pending);assert.equal(a.humanq.size,0);
    assert.equal(a.botq.spent,pending?spent:null);
}
function ordinary(r:Result){
    assert.equal(r.ruleState.type,ObjectType.Aircraft);assert.equal(r.ruleState.locomotor,LocomotorType.Aircraft);
    assert.equal(r.ruleState.speedType,SpeedType.Winged);assert.equal(r.ruleState.zone,MovementZone.Fly);
    assert.equal(r.ruleState.airportBound,true);assert.equal(r.ruleState.landable,true);assert.equal(r.ruleState.padListed,true);
    assert.deepEqual(r.ruleState.dock,["FIELD_A","FIELD_B"]);assert.equal(r.ruleState.naval,false);assert.equal(r.ruleState.consideredAircraft,false);
    assert.equal(r.ruleState.spawned,false);assert.equal(r.ruleState.carryall,false);assert.equal(r.ruleState.passengers,0);
}
function physical(r:Result,pads:number){
    assert.equal(r.initial.botq.max,pads);assert.equal(r.after.botDocks.length,pads);
    assert.equal(r.after.botq.max,pads-r.after.botOwned.length);
    assert.equal(r.after.humanq.max,2-r.after.humanOwned.length);
    assert(r.after.births.every(b=>b.preferred===b.facility&&b.land===TerrainType.Clear));
    const live=r.after.botOwned.map(u=>u.id).sort(),docked=r.after.botDocks.flatMap(d=>d.docked).filter(x=>x!==null).sort();
    assert.deepEqual(docked,live);
    assert(r.after.botDocks.every(d=>d.hp>0));
}
for(const edition of ["extended-169","none"] as const)for(const limit of [1,-1])for(const limitSwitch of [undefined,false,true] as const){
    add(`ordinary real paid aircraft loss ${edition} ${limit} ${String(limitSwitch)}`,{...common,edition,limit,limitSwitch,loss:true},r=>{
        ordinary(r);
        const capped=edition==="none"||limitSwitch===true,n=capped?(limit===1?2:1):3;
        assert.equal(r.before.botBuilt,capped?1:2);assert.equal(r.before.botOwned.length,capped?1:2);
        assert(r.before.botOwned.some(o=>o.id===r.lost));assert(r.after.deaths.some(o=>o.id===r.lost));assert.equal(r.after.kills,1);
        paid(r,n,1);physical(r,2);assert.equal(r.after.botOwned.length,n-1);
        assert.equal(r.after.botHistory,limit<0?n:0);assert.equal(r.after.humanHistory,limit<0?1:0);
        assert.equal(r.before.policy,edition==="none"?null:capped?0:"unlimited");
        if(capped)assert.equal(r.adds.length,n);else assert(r.adds.length>n); // existing full-pad rejection loop
    });
}
for(const limit of [1,-1])for(const limitSwitch of [false,true]){
    add(`actual encoded aircraft quota and pad maximum ${limit} ${limitSwitch}`,{...common,limit,limitSwitch,direct:true,loss:true},r=>{
        ordinary(r);const capped=limitSwitch===true,n=capped?(limit===1?2:1):3;
        paid(r,n,0);physical(r,2);
        assert.deepEqual(r.wire.map(w=>[w.size,w.maxSize]),capped?[[1,2],[1,2],[limit===1?1:0,2]]:[[2,2],[2,2],[1,1]]);
        assert.equal(r.after.botHistory,limit<0?n:0);
    });
}
for(const edition of ["extended-169","none"] as const)for(const limitSwitch of [false,true]){
    add(`zero concrete veto ${edition} ${limitSwitch}`,{...common,edition,limit:0,limitSwitch,beforeTicks:250,afterTicks:400},r=>{
        ordinary(r);paid(r,0,0);physical(r,2);assert(!r.after.humanAvailable.includes("ORCA"));
        if(edition==="extended-169"){assert.equal(r.after.policy,0);assert(!r.after.botAvailable.includes("ORCA"));assert.deepEqual(r.adds,[]);}
        else {assert.equal(r.after.policy,null);assert(r.after.botAvailable.includes("ORCA"));assert(r.adds.length>0);}
    });
}
add("generous cap and exact physical wire capacity remains two",{...common,limit:99,direct:true,loss:true},r=>{
    ordinary(r);paid(r,3,0);physical(r,2);assert.deepEqual(r.wire.map(w=>[w.size,w.maxSize]),[[2,2],[2,2],[1,1]]);
});
add("one actual pad, generous cap, no free product",{...common,limit:99,factories:1,loss:true},r=>{
    ordinary(r);paid(r,2,2);physical(r,1);assert.equal(r.before.botBuilt,1);
});
for(const limitSwitch of [false,true])add(`one actual pad with negative lifetime ${limitSwitch}`,{...common,limit:-1,limitSwitch,factories:1,loss:true},r=>{
    ordinary(r);const n=limitSwitch?1:2;paid(r,n,1);physical(r,1);assert.equal(r.before.botBuilt,1);assert.equal(r.after.botHistory,n);
});
add("no prerequisite rejects encoded aircraft orders",{...common,limit:99,noPrereq:true,direct:true},r=>{
    paid(r,0,0);physical(r,2);assert.deepEqual(r.wire.map(w=>w.size),[0,0]);assert(!r.after.botAvailable.includes("ORCA"));
});
for(const edition of ["extended-169","none"] as const)add(`explicit mixed/standalone Phobos retains signed cap ${edition}`,{...common,edition,limit:-1,phobosEdition:"0.4.0.2",loss:true},r=>{
    paid(r,1,1);physical(r,2);assert.equal(r.after.botHistory,1);assert.equal(r.after.policy,null);
});
add("unlisted pad aircraft existing fully paid Ready ticket remains blocked",{...common,limit:99,padAircraft:false,beforeTicks:250,afterTicks:500},r=>{
    paid(r,2,2,1,300);assert.equal(r.ruleState.padListed,false);assert.equal(r.after.policy,null);
    assert.equal(r.after.botq.max,2);assert.equal(r.after.botq.status,3);assert.equal(r.after.botq.progress,1);
    assert.equal(r.after.botOwned.length,2);assert(r.after.botDocks.every(d=>d.available===0));
});
for(const extra of [{airportBound:false},{builtAt:true},{aresEdit:true},{transport:true},{carryall:true},{spawned:true},{dockOnlyA:true},{padAircraft:false}] as const){
    add(`actual special aircraft cap retained ${Object.keys(extra)[0]}`,{...common,limit:-1,...extra,beforeTicks:250,afterTicks:400},r=>{
        paid(r,1,1);assert.equal(r.after.botHistory,1);assert.equal(r.after.policy,null);
        if("airportBound" in extra)assert.equal(r.ruleState.airportBound,false);
        if("builtAt" in extra)assert.deepEqual(r.ruleState.builtAt,["FIELD_A"]);
        if("aresEdit" in extra)assert.equal(r.ruleState.aresConvert,true);
        if("transport" in extra)assert.equal(r.ruleState.passengers,2);
        if("carryall" in extra)assert.equal(r.ruleState.carryall,true);
        if("spawned" in extra)assert.equal(r.ruleState.spawned,true);
        if("dockOnlyA" in extra)assert.deepEqual(r.ruleState.dock,["FIELD_A"]);
        if("padAircraft" in extra)assert.equal(r.ruleState.padListed,false);
    });
}
add("actual insufficient funds keep partial queued ticket, no free plane",{...common,limit:-1,initialBank:150,direct:true},r=>{
    ordinary(r);paid(r,0,0,2,150);physical(r,2);
    assert.equal(r.after.botq.status,1);assert.equal(r.after.botq.progress,0.5);
    assert.equal(r.after.botHistory,0);assert.deepEqual(r.after.births,[]);assert.deepEqual(r.wire.map(w=>w.size),[2,2]);
});
export const parallelCases=[{...common,limit:99,loss:true,disable:false},{...common,limit:99,loss:true,disable:true}] as AircraftOptions[];
export function verifyParallel(a:Result,b:Result){
    assert.deepEqual(a,b);paid(a,3,2);physical(a,2);assert.equal(a.before.botBuilt,2);assert(a.adds.length>3);
}
export const physicalPair=[{...common,limit:-1,limitSwitch:false,loss:true,humanQuantity:1},{...common,limit:99,limitSwitch:true,loss:true,humanQuantity:1}] as AircraftOptions[];
export function verifyPhysicalPair(a:Result,b:Result){
    paid(a,3,1);paid(b,3,1);physical(a,2);physical(b,2);
    assert.equal(a.after.botHistory,3);assert.equal(b.after.botHistory,0);
    function project(r:Result){
        const s=r.after;
        return {tick:s.tick,botCredits:s.botCredits,botOwned:s.botOwned,botDocks:s.botDocks,botq:s.botq,
            births:s.births,deaths:s.deaths,kills:s.kills,adds:r.adds,lost:r.lost};
    }
    assert.deepEqual(project(a),project(b));
}
