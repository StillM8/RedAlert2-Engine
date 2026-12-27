import assert from "node:assert/strict";
import type {BuildingOpts,runF04Building} from "./NpatchF04AIPaidBuilding";
import {BuildCat,FactoryType} from "@/game/rules/TechnoRules";
import {ObjectType} from "@/engine/type/ObjectType";
type Result=ReturnType<typeof runF04Building>;
type Case={name:string,opts:BuildingOpts,verify:(r:Result)=>void};
export const buildingCases:Case[]=[];
const add=(name:string,opts:BuildingOpts,verify:(r:Result)=>void)=>buildingCases.push({name,opts,verify});
const kinds=["power","refinery","defense"] as const;
const common={edition:"extended-169",limitSwitch:false,beforeTicks:300,afterTicks:300} as const;
const repeat={loss:true,beforeTicks:240,afterTicks:360} as const;
const demand:Record<typeof kinds[number],{pre:number,total:number,normal:number}>={power:{pre:4,total:6,normal:6},refinery:{pre:3,total:4,normal:3},defense:{pre:4,total:9,normal:6}};
function paid(r:Result,ai:number,human:number,failures=0){
    const a=r.after,built=a.placements.filter(p=>p.ai),local=a.placements.filter(p=>!p.ai);
    assert.equal(a.botDefeated,false);assert.equal(a.botBuilt,ai);assert.equal(a.humanBuilt,human);
    assert.equal(built.length,ai);assert.equal(local.length,human);
    assert(a.placements.every(p=>p.paidValue===200&&p.readyTicket?.spent===200&&p.readyTicket.cost===200&&p.readyTicket.quantity===1));
    assert.equal(new Set(a.placements.map(p=>p.id)).size,a.placements.length);
    assert.equal(a.botCredits,3000-ai*200);assert.equal(a.humanCredits,3000-human*200);
    assert.equal(a.botq.size,0);assert.equal(a.humanq.size,0);assert.equal(a.failures.length,failures);
}
function ordinary(r:Result,kind:typeof kinds[number]){
    assert.equal(r.ruleState.type,ObjectType.Building);assert.equal(r.ruleState.factory,FactoryType.None);
    assert.equal(r.ruleState.buildCat,kind==="power"?BuildCat.Power:kind==="refinery"?BuildCat.Resource:BuildCat.Combat);
    assert.equal(r.ruleState.refinery,kind==="refinery");assert.equal(r.ruleState.isBaseDefense,kind==="defense");
    assert.equal(r.ruleState.power,kind==="power"?200:0);assert.equal(r.ruleState.freeUnit,"");
    assert.equal(r.ruleState.enslaves,null);assert.equal(r.ruleState.slaved,false);assert.equal(r.ruleState.slavesNumber,5);
}
for(const kind of kinds)for(const limit of [1,-1])for(const [edition,limitSwitch] of [["extended-169",undefined],["extended-169",false],["extended-169",true],["none",false]] as const){
    add(`actual ${kind} paid loss/replacement ${edition} ${limit} ${String(limitSwitch)}`,{...repeat,kind,limit,edition,limitSwitch},r=>{
        ordinary(r,kind);
        const capped=edition==="none"||limitSwitch===true,n=capped?(limit===1?2:1):demand[kind].total;
        assert.equal(r.before.botBuilt,capped?1:demand[kind].pre);
        assert(r.before.botOwned.some(o=>o.id===r.lost));
        assert(r.after.losses.some(o=>o.id===r.lost));assert(!r.after.botOwned.some(o=>o.id===r.lost));
        paid(r,n,1);assert.equal(r.after.botOwned.length,n-1);
        assert.equal(r.after.botHistory,limit<0?n:0);assert.equal(r.after.humanHistory,limit<0?1:0);
        assert.equal(r.before.botPolicy,edition==="none"?null:capped?0:"unlimited");
        assert.equal(r.places.length,n);
        const cancel=r.commands.filter(c=>c.includes("Cancel "+r.chosen));
        assert.equal(cancel.length,!capped&&kind==="refinery"?1:0);
        assert.equal(r.adds.length,n+cancel.length);
        if(kind==="power"){assert.equal(r.after.botPower.drain,650);assert.equal(r.after.botPower.power,(n-1)*200);}
    });
}
for(const kind of kinds){
    add(`ordinary ${kind} nonbinding cap keeps natural construction`,{...common,kind,limit:99,beforeTicks:400,afterTicks:500},r=>{
        ordinary(r,kind);paid(r,demand[kind].normal,2);assert.equal(r.after.botOwned.length,demand[kind].normal);
        assert.equal(r.adds.length,demand[kind].normal);
    });
    for(const limitSwitch of [false,true])add(`selected ${kind} zero concrete hard veto ${limitSwitch}`,{...common,kind,limit:0,limitSwitch,beforeTicks:240,afterTicks:360},r=>{
        ordinary(r,kind);paid(r,0,0);assert.equal(r.after.botPolicy,0);assert(!r.after.botAvailable.includes(r.chosen));assert(!r.after.humanAvailable.includes(r.chosen));assert.deepEqual(r.adds,[]);
    });
    add(`unavailable ${kind} prerequisite rejects actual encoded orders`,{...common,kind,limit:99,blocked:true,direct:true,beforeTicks:240,afterTicks:360},r=>{
        paid(r,0,0);assert(!r.after.botAvailable.includes(r.chosen));assert(!r.after.humanAvailable.includes(r.chosen));
        assert.deepEqual(r.wire.map(w=>w.size),[0,0]);assert.deepEqual(r.adds,[]);
    });
}
add("stock zero retains prior advertised-but-rejected mismatch",{...common,edition:"none",kind:"power",limit:0,beforeTicks:240,afterTicks:360},r=>{
    paid(r,0,0);assert.equal(r.after.botPolicy,null);assert(r.after.botAvailable.includes(r.chosen));assert(!r.after.humanAvailable.includes(r.chosen));assert(r.adds.length>0);
});
for(const [kind,special] of [["refinery",{enslaves:true}],["power",{slavedBuilding:true}],["power",{alternateCat:true}],["refinery",{freeMiner:true}]] as const){
    add(`actual special ${kind} ${Object.keys(special)[0]} retains cap`,{...common,kind,limit:-1,...special},r=>{
        paid(r,1,1);assert.equal(r.after.botPolicy,null);assert.equal(r.after.botHistory,1);
        if("enslaves" in special){
            assert.equal(r.ruleState.enslaves,"WORKER");assert.equal(r.ruleState.slavesNumber,1);
            assert.equal(r.after.botWorkers.length,1);const w=r.after.botWorkers[0];
            assert.equal(w.owner,r.botName);assert.equal(w.miner,r.after.botOwned[0].id);assert.equal(w.spawned,true);
        }
        if("slavedBuilding" in special)assert.equal(r.ruleState.slaved,true);
        if("alternateCat" in special)assert.equal(r.ruleState.buildCat,BuildCat.Tech);
        if("freeMiner" in special){assert.equal(r.ruleState.freeUnit,"MINER");assert.equal(r.after.botMiners.length,1);}
    });
}
for(const [opts,n,planCount] of [
    [{kind:"power",limit:1,plan:true},1,1],
    [{kind:"power",limit:99,plan:true,beforeTicks:400,afterTicks:500},6,4],
    [{kind:"power",limit:1,aresCount:true},1,null],
    [{kind:"power",limit:99,aresCount:true,beforeTicks:400,afterTicks:500},3,null]
] as const){
    add(`explicit independent planning ${opts.limit} ${"plan" in opts?"F12":"Ares"}`,{...common,...opts},r=>{
        paid(r,n,opts.limit===1?1:2);assert.equal(r.after.botPolicy,null);
        if(planCount!==null)assert.equal((r.after.plan as any).count,planCount);
        else assert.deepEqual(r.ruleState.aresCounts,[3,3,3]);
    });
}
for(const edition of ["extended-169","none"] as const)add(`mixed/standalone Phobos cap ${edition}`,{...common,kind:"power",limit:-1,edition,phobosEdition:"0.4.0.2"},r=>{
    paid(r,1,1);assert.equal(r.after.botPolicy,null);assert.equal(r.after.botHistory,1);
});
for(const limit of [1,-1])for(const limitSwitch of [false,true])add(`preplaced current vs lifetime cap ${limit} ${limitSwitch}`,{...common,kind:"power",limit,limitSwitch,prebuilt:true,beforeTicks:400,afterTicks:500},r=>{
    const n=limitSwitch?(limit===1?0:1):3;paid(r,n,1);
    assert.equal(r.initial.botOwned.length,1);assert.equal(r.initial.botHistory,0);
    assert.equal(r.after.botOwned.length,n+1);assert.equal(r.after.botHistory,limit<0?n:0);
    assert.equal(r.after.botPolicy,limitSwitch?0:"unlimited");
});
for(const kind of ["power","defense"] as const)for(const limitSwitch of [false,true])add(`actual one-slot encoded building Add/AddNext ${kind} ${limitSwitch}`,{...common,kind,limit:-1,limitSwitch,direct:true},r=>{
    paid(r,1,0);assert.deepEqual(r.wire.map(w=>w.size),[1,1]);assert(r.wire.every(w=>w.spent>0&&w.spent<200));
    assert.equal(r.after.botHistory,1);assert.deepEqual(r.adds,[]);assert.equal(r.places.length,1);
});
add("selected zero actual encoded building admission",{...common,kind:"power",limit:0,direct:true},r=>{
    paid(r,0,0);assert.deepEqual(r.wire.map(w=>w.size),[0,0]);assert.deepEqual(r.adds,[]);
});
add("actual selected AI Ready paid building rejects occupied tile then places once",{...common,kind:"power",limit:-1,direct:true,invalidAiPlace:true},r=>{
    paid(r,1,0,1);assert.deepEqual(r.wire.slice(0,2).map(w=>w.size),[1,1]);const invalid=r.wire[2];
    assert.equal(invalid.invalidPlace,true);assert.deepEqual(invalid.before,invalid.after);
    assert.equal(invalid.before.q.spent,200);assert.equal(invalid.before.q.size,1);assert.equal(invalid.before.built,0);assert.equal(invalid.before.history,0);
    assert.equal(invalid.failed.length,1);assert.equal(invalid.failed[0].player,r.botName);assert.equal(r.after.botHistory,1);
    assert.equal(r.after.placements.length,1);assert.notDeepEqual(r.after.placements[0].at,[29,26]);assert.equal(r.places.length,1);
});
add("actual insufficient funds retains partial paid ticket, no placement",{...common,kind:"power",limit:-1,direct:true,initialBank:50},r=>{
    assert.equal(r.after.botDefeated,false);assert.equal(r.after.botPolicy,"unlimited");
    assert.equal(r.after.botBuilt,0);assert.equal(r.after.botHistory,0);assert.deepEqual(r.after.placements,[]);
    assert.equal(r.after.botCredits,0);assert.equal(r.after.botq.size,1);assert.equal(r.after.botq.spent,50);assert.equal(r.after.botq.progress,0.25);
    assert.deepEqual(r.wire.map(w=>w.size),[1,1]);assert.deepEqual(r.places,[]);
});
add("actual missing construction factory rejects encoded admission",{...common,kind:"power",limit:-1,direct:true,noFactory:true,beforeTicks:10,afterTicks:10},r=>{
    // This intentionally starved house is later defeated by the existing
    // no-producer setup; its initial availability is already absent.
    assert.equal(r.initial.botDefeated,false);assert(!r.initial.botAvailable.includes(r.chosen));
    assert.deepEqual(r.wire.map(w=>w.size),[0,0]);assert.equal(r.after.botCredits,3000);
    assert.equal(r.after.botBuilt,0);assert.equal(r.after.botHistory,0);assert.equal(r.after.botq.size,0);
    assert.deepEqual(r.after.placements,[]);assert.deepEqual(r.places,[]);assert.deepEqual(r.adds,[]);
});
export const rolePairs=kinds.map(kind=>({kind,cases:[{...repeat,edition:"extended-169",kind,limit:-1,limitSwitch:false,humanOrders:1},{...repeat,edition:"extended-169",kind,limit:99,limitSwitch:true,humanOrders:1}] as BuildingOpts[]}));
export function verifyRolePair(kind:typeof kinds[number],a:Result,b:Result){
    const n=demand[kind].total;paid(a,n,1);paid(b,n,1);assert.equal(a.after.botHistory,n);assert.equal(b.after.botHistory,0);
    function project(r:Result){
        const s=r.after;
        return {tick:s.tick,botCredits:s.botCredits,botPower:s.botPower,botOwned:s.botOwned,botBuilt:s.botBuilt,botq:s.botq,losses:s.losses,failures:s.failures,
            placements:s.placements.map(({history,...rest})=>rest),commands:r.commands,lost:r.lost};
    }
    assert.deepEqual(project(a),project(b));
}
