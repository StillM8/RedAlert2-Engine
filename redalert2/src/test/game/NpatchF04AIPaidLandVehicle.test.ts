import {expect,test} from "bun:test";
import {runF04PaidLandVehicle as run} from "@/test/helpers/NpatchF04AIPaidLandVehicle";
type Result=ReturnType<typeof run>;
function actualPaid(r:Result,botCount:number,humanCount:number,botBudget=3000){
    const ai=r.after.births.filter(b=>b.ai),human=r.after.births.filter(b=>!b.ai);
    expect(r.botIsAi).toBe(true);expect(r.after.aiDefeated).toBe(false);
    expect(r.after.aiBuilt).toBe(botCount);expect(r.after.humanBuilt).toBe(humanCount);
    expect(ai.length).toBe(botCount);expect(human.length).toBe(humanCount);
    expect(r.after.births.every(b=>b.paid===300&&b.value===300&&b.factory!==null)).toBe(true);
    expect(new Set(r.after.births.map(b=>b.id)).size).toBe(r.after.births.length);
    expect(r.after.botCredits).toBe(botBudget-300*botCount);
    expect(r.after.humanCredits).toBe(3000-300*humanCount);
    expect(r.after.botq.size).toBe(0);expect(r.after.humanq.size).toBe(0);
}
for(const edition of ["extended-169","none"] as const)for(const limit of [1,-1])for(const limitSwitch of [undefined,false,true] as const){
    test(`F04 ordinary paid land vehicle actual AI repeat ${edition} cap ${limit}, switch ${String(limitSwitch)}`,()=>{
        const r=run({edition,disable:true,limitSwitch,limit,factories:2,loss:true,beforeTicks:120,afterTicks:425});
        const capped=edition==="none"||limitSwitch===true;
        expect(r.initial.aiFactories).toBe(2);expect(r.after.aiFactories).toBe(2);
        expect(r.preLoss.aiBuilt).toBe(capped?1:2);expect(r.preLoss.aiLiving.length).toBe(capped?1:2);
        expect(r.preLoss.aiLiving).toContain(r.lost!);expect(r.after.aiKills).toBe(1);
        const n=capped?(limit===1?2:1):6;
        actualPaid(r,n,1);expect(r.after.aiLiving.length).toBe(n-1);expect(r.after.aiLiving).not.toContain(r.lost!);
        expect(r.after.aiLifetimeBuilt).toBe(limit<0?n:0);
        expect(r.adds.length).toBe(n);expect(r.buildingOrders).toEqual([]);
        console.log(JSON.stringify({edition,limit,limitSwitch,r}));
    },20000);
}
for(const edition of ["extended-169","none"] as const)for(const limit of [2,-2])for(const limitSwitch of [false,true]){
    test(`F04 actual encoded Add/AddNext quantity and paid future queue ${edition} ${limit} ${limitSwitch}`,()=>{
        const r=run({edition,disable:true,limitSwitch,limit,factories:2,directAdmission:true});
        const capped=edition==="none"||limitSwitch,n=capped?2:7;
        expect(r.decodedAdmissions.map(a=>[a.kind,a.quantity,a.size])).toEqual([[0,3,capped?2:3],[4,9,n]]);
        expect(r.decodedAdmissions.every(a=>a.spent>0&&a.spent<300)).toBe(true);
        actualPaid(r,n,0);expect(r.after.aiLiving.length).toBe(n);
        expect(r.after.aiLifetimeBuilt).toBe(limit<0?n:0);expect(r.adds).toEqual([]);
        // Once the signed limit is reached by an earlier actual delivery,
        // all originally committed, allowed remaining tickets still follow
        // the same policy on the ProductionTrait future eligibility checks.
        expect(r.preLoss.botq.size).toBe(n);expect(r.after.births.filter(b=>b.ai).length).toBe(n);
        expect(r.after.births.filter(b=>b.ai).map(b=>b.credits)).toEqual(Array.from({length:n},(_,i)=>3000-(i+1)*300));
        console.log(JSON.stringify({edition,limit,limitSwitch,r}));
    },20000);
}
for(const edition of ["extended-169","none"] as const)for(const limitSwitch of [true,false]){
    test(`F04 zero cap no paid output and selected AI hard veto ${edition} ${limitSwitch}`,()=>{
        const r=run({edition,disable:true,limitSwitch,limit:0,factories:2});
        actualPaid(r,0,0);
        expect(r.after.availableHuman).not.toContain("HTNK");
        if(edition==="extended-169"){expect(r.after.availableBot).not.toContain("HTNK");expect(r.adds).toEqual([]);}
        else{expect(r.after.availableBot).toContain("HTNK");expect(r.adds.length).toBeGreaterThan(0);}
        console.log(JSON.stringify({edition,limitSwitch,zero:true,r}));
    },20000);
}
test("F04 single paid delivery, no invented clone and independent ordinary factory-speed bonus",()=>{
    const opts={edition:"extended-169",limit:99,factories:2,limitSwitch:false} as const;
    const a=run({...opts,disable:false}),b=run({...opts,disable:true}),one=run({...opts,factories:1,disable:true});
    expect(a).toEqual(b);actualPaid(a,6,3);actualPaid(one,6,3);
    const first=one.after.births.filter(b=>b.ai),second=a.after.births.filter(b=>b.ai);
    expect(first[1].tick-first[0].tick).toBeGreaterThan(second[1].tick-second[0].tick);
    expect(a.adds.length).toBe(second.length);expect(one.adds.length).toBe(first.length);
    console.log(JSON.stringify({one:first.map(b=>b.tick),two:second.map(b=>b.tick)}));
},15000);
test("F04 explicit BuiltAt and unavailable/limited building paths preserve prior caps",()=>{
    const r=run({edition:"extended-169",disable:true,limitSwitch:false,limit:1,factories:2,builtAt:true,loss:true,beforeTicks:120,afterTicks:425});
    actualPaid(r,2,1);expect(r.preLoss.aiLiving).toEqual([r.lost!]);expect(r.after.aiLiving.length).toBe(1);
    expect(r.after.births.filter(b=>b.ai).every(b=>b.factoryName==="FIELD_A")).toBe(true);
    const no=run({edition:"extended-169",disable:true,limitSwitch:false,limit:99,factories:2,noValid:true,powerDemand:true,powerCap:1});
    actualPaid(no,0,0);expect(no.after.aiPower).toEqual({power:200,drain:350,plants:1});expect(no.buildingOrders).toEqual([]);expect(no.after.availableBot).toEqual([]);
    const yes=run({edition:"extended-169",disable:true,limitSwitch:true,limit:99,factories:2,noValid:true,powerDemand:true,powerCap:3});
    expect(yes.after.aiPower).toEqual({power:600,drain:350,plants:3});expect(yes.after.botCredits).toBe(2600);
    expect(yes.buildingOrders.length).toBe(2);expect(yes.after.births).toEqual([]);
    console.log(JSON.stringify({builtAt:r,blocked:no,legalBuilding:yes}));
},15000);

for(const edition of ["extended-169","none"] as const)
    test(`F04 explicit Phobos profile retains caps (mixed precedence unqualified) ${edition}`,()=>{
        const r=run({edition,phobosEdition:"0.4.0.2",disable:true,limitSwitch:false,limit:-1,factories:2,loss:true,beforeTicks:120,afterTicks:425});
        actualPaid(r,1,1);expect(r.preLoss.aiLiving).toEqual([r.lost!]);expect(r.after.aiLiving).toEqual([]);
        expect(r.after.aiLifetimeBuilt).toBe(1);expect(r.adds.length).toBe(1);
        console.log(JSON.stringify({edition,phobosEdition:"0.4.0.2",r}));
    },20000);

test("F04 preserves cap for explicit F01 morph source and actual paid deployment",()=>{
    const r=run({edition:"extended-169",disable:true,limitSwitch:false,limit:-1,factories:2,conversion:true,beforeTicks:120,afterTicks:425});
    actualPaid(r,1,1);expect(r.preLoss.policyBudget).toBeNull();expect(r.preLoss.aiBuilt).toBe(1);expect(r.preLoss.aiLifetimeBuilt).toBe(1);
    expect(r.morphEvents).toHaveLength(1);const m=r.conversionResult!;
    expect(m.event.from).toBe(r.preLoss.aiLiving[0]);expect(m.event.to).not.toBe(m.event.from);expect(m.event.type).toBe("ALTFORM");
    expect(m.event.owner).toBe(r.aiName);expect(m.event.hp).toBe(100);expect(m.event.paidValue).toBe(300);
    expect(m.registered&&m.sourceRemoved&&m.newOwner===r.aiName).toBe(true);
    expect(r.after.aiLifetimeBuilt).toBe(1);expect(r.after.aiLiving).toEqual([]);expect(r.adds.length).toBe(1);
    console.log(JSON.stringify({conversion:true,r}));
},20000);
