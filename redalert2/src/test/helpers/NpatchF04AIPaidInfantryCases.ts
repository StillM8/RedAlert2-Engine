import assert from "node:assert/strict";
import type {F04InfantryOpts,runF04PaidInfantry} from "./NpatchF04AIPaidInfantry";
import {ObjectType} from "@/engine/type/ObjectType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";
type Result=ReturnType<typeof runF04PaidInfantry>;
type Case={name:string,opts:F04InfantryOpts,verify:(r:Result)=>void};
export const infantCases:Case[]=[];
const add=(name:string,opts:F04InfantryOpts,verify:(r:Result)=>void)=>infantCases.push({name,opts,verify});
const repeat={disable:true,factories:2,loss:true,beforeTicks:120,afterTicks:425} as const;
function paid(r:Result,botCount:number,humanCount:number,pending=0,pendingSpent=0){
    const ai=r.after.births.filter(b=>b.ai),human=r.after.births.filter(b=>!b.ai);
    assert.equal(r.botIsAi,true);assert.equal(r.after.aiDefeated,false);
    assert.equal(r.after.aiBuilt,botCount);assert.equal(r.after.humanBuilt,humanCount);
    assert.equal(ai.length,botCount);assert.equal(human.length,humanCount);
    assert(r.after.births.every(b=>b.paid===300&&b.value===300&&b.factory!==null));
    assert.equal(new Set(r.after.births.map(b=>b.id)).size,r.after.births.length);
    assert.equal(r.after.botCredits,3000-300*botCount-pendingSpent);
    assert.equal(r.after.humanCredits,3000-300*humanCount);
    assert.equal(r.after.botq.size,pending);assert.equal(r.after.humanq.size,0);
    assert.equal(r.after.botq.spent,pending?pendingSpent:null);
}
function ordinary(r:Result){
    assert.equal(r.ruleState.type,ObjectType.Infantry);assert.equal(r.ruleState.locomotor,LocomotorType.Infantry);
    assert.equal(r.ruleState.speedType,SpeedType.Foot);assert.equal(r.ruleState.movementZone,MovementZone.Infantry);
    assert.equal(r.ruleState.occupier,false);assert.equal(r.ruleState.deployer,false);assert.equal(r.ruleState.canC4,true);
}
for(const edition of ["extended-169","none"] as const)for(const limit of [1,-1])for(const limitSwitch of [undefined,false,true] as const){
    add(`actual repeat and loss ${edition} cap ${limit} switch ${String(limitSwitch)}`,{...repeat,edition,limit,limitSwitch},r=>{
        ordinary(r);
        const capped=edition==="none"||limitSwitch===true,n=capped?(limit===1?2:1):10;
        assert.equal(r.initial.aiFactories,2);assert.equal(r.after.aiFactories,2);
        assert.equal(r.preLoss.aiBuilt,capped?1:2);assert.equal(r.preLoss.aiLiving.length,capped?1:2);
        assert(r.preLoss.aiLiving.includes(r.lost!));assert.equal(r.after.aiKills,1);
        assert.equal(r.preLoss.policyBudget,edition==="none"?null:capped?0:"unlimited");
        paid(r,n,1,capped?0:1);assert.equal(r.after.aiLiving.length,n-1);assert(!r.after.aiLiving.includes(r.lost!));
        assert.equal(r.after.aiLifetimeBuilt,limit<0?n:0);assert.equal(r.adds.length,n+(capped?0:1));
        assert.deepEqual(r.buildingOrders,[]);
    });
}
for(const edition of ["extended-169","none"] as const)for(const limit of [2,-2])for(const limitSwitch of [false,true]){
    add(`encoded Add/AddNext exact paid batch ${edition} ${limit} ${limitSwitch}`,{edition,disable:true,limitSwitch,limit,factories:2,directAdmission:true},r=>{
        ordinary(r);
        const capped=edition==="none"||limitSwitch,n=capped?2:7;
        assert.deepEqual(r.decodedAdmissions.map(a=>[a.kind,a.quantity,a.size]),[[0,3,capped?2:3],[4,9,n]]);
        assert(r.decodedAdmissions.every(a=>a.spent>0&&a.spent<300));
        paid(r,n,0);assert.equal(r.after.aiLiving.length,n);assert.equal(r.after.aiLifetimeBuilt,limit<0?n:0);
        assert.deepEqual(r.adds,[]);assert.equal(r.preLoss.botq.size,n);
        assert.deepEqual(r.after.births.filter(b=>b.ai).map(b=>b.credits),Array.from({length:n},(_,i)=>3000-(i+1)*300));
    });
}
for(const edition of ["extended-169","none"] as const)for(const limitSwitch of [true,false]){
    add(`zero hard veto ${edition} ${limitSwitch}`,{edition,disable:true,limitSwitch,limit:0,factories:2},r=>{
        ordinary(r);paid(r,0,0);assert(!r.after.availableHuman.includes("E2"));
        if(edition==="extended-169"){assert.equal(r.after.policyBudget,0);assert(!r.after.availableBot.includes("E2"));assert.deepEqual(r.adds,[]);}
        else{assert.equal(r.after.policyBudget,null);assert(r.after.availableBot.includes("E2"));assert(r.adds.length>0);}
    });
}
for(const edition of ["extended-169","none"] as const){
    add(`explicit Phobos mixed/standalone retained cap ${edition}`,{...repeat,edition,phobosEdition:"0.4.0.2",limitSwitch:false,limit:-1},r=>{
        paid(r,1,1);assert.equal(r.preLoss.policyBudget,null);assert.deepEqual(r.preLoss.aiLiving,[r.lost]);assert.equal(r.after.aiLifetimeBuilt,1);assert.deepEqual(r.after.aiLiving,[]);
    });
}
for(const [name,special] of [
    ["BuiltAt",{builtAt:true}],["parsed Antares type-editing payload",{aresEdit:true}],["authored Occupier flag",{occupier:true}],
    ["non-scope movement zone",{alternateZone:true}],["non-scope speed type",{alternateSpeed:true}]
] as const){
    add(`${name} retains paid cap`,{...repeat,edition:"extended-169",limitSwitch:false,limit:-1,...special},r=>{
        paid(r,1,1);assert.equal(r.preLoss.policyBudget,null);assert.equal(r.after.aiLifetimeBuilt,1);assert.deepEqual(r.after.aiLiving,[]);
        if("builtAt" in special){assert.deepEqual(r.ruleState.builtAt,["FIELD_A"]);assert(r.after.births.filter(b=>b.ai).every(b=>b.factoryName==="FIELD_A"));}
        if("aresEdit" in special)assert(r.ruleState.aresConvert);
        if("occupier" in special)assert(r.ruleState.occupier);
        if("alternateZone" in special)assert.equal(r.ruleState.movementZone,MovementZone.Normal);
        if("alternateSpeed" in special)assert.equal(r.ruleState.speedType,SpeedType.Track);
    });
}
const deployOpts={edition:"extended-169",disable:true,limitSwitch:false,limit:-1,factories:2,beforeTicks:120,afterTicks:425} as const;
add("paid plain deploy preserves cap",{...deployOpts,deployer:true},r=>{
    paid(r,1,1);assert.equal(r.preLoss.policyBudget,null);assert.equal(r.ruleState.deployer,true);
    assert.equal(r.after.aiLifetimeBuilt,1);assert.equal(r.conversionResult.deployed,true);assert.equal(r.conversionResult.sourceRemoved,false);assert.deepEqual(r.after.aiLiving,[r.conversionResult.source]);
});
add("paid Ares Convert.Deploy preserves cap",{...deployOpts,conversion:true},r=>{
    paid(r,1,1);assert.equal(r.preLoss.policyBudget,null);assert.equal(r.ruleState.aresConvert,true);
    assert.equal(r.after.aiLifetimeBuilt,1);assert.equal(r.conversionResult.deployed,true);assert.equal(r.conversionResult.sourceRemoved,true);
    assert.equal(r.conversionResult.replacement.name,"ALTFORM");assert.equal(r.conversionResult.replacement.owner,r.aiName);assert.equal(r.conversionResult.replacement.hp,100);assert.equal(r.conversionResult.replacement.value,300);assert.equal(r.conversionResult.replacement.registered,true);assert.deepEqual(r.after.aiLiving,[]);
});
export const speedCases=(["multi-flag-false","multi-flag-true","single-flag-true"] as const).map((name,i)=>({name,opts:{edition:"extended-169",disable:i!==0,limitSwitch:false,limit:99,factories:i===2?1:2} as F04InfantryOpts}));
export function verifySpeed(a:Result,b:Result,c:Result){
    assert.deepEqual(a,b);
    paid(a,10,3,1,0);paid(c,6,3,1,72);
    const two=a.after.births.filter(b=>b.ai),one=c.after.births.filter(b=>b.ai);
    assert(one[1].tick-one[0].tick>two[1].tick-two[0].tick);assert.equal(a.adds.length,11);assert.equal(c.adds.length,7);
}
