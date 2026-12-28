import { expect,test } from "bun:test";
import { ordinarySecondaryBattle,type OrdinarySecondaryConfig,type FallbackTarget } from "../helpers/PhobosOrdinarySecondaryFallback";

type Case={label:string;config:OrdinarySecondaryConfig;targets?:[FallbackTarget,FallbackTarget];expected:[string|null,string|null]};
const cases:Case[]=[
    {label:"enabled-ordinary",config:{noFallback:"yes"},expected:[null,"MainProbe"]},
    {label:"enabled-AA-allowed-but-ground",config:{noFallback:"yes",allowAA:"yes"},expected:[null,"MainProbe"]},
    {label:"omitted",config:{},expected:["FallbackProbe","MainProbe"]},
    {label:"explicit-no",config:{noFallback:"no"},expected:["FallbackProbe","MainProbe"]},
    {label:"stock-held",config:{noFallback:"yes",stock:true},expected:["FallbackProbe","MainProbe"]},
    {label:"mixed-held",config:{noFallback:"yes",mixed:true},expected:["FallbackProbe","MainProbe"]},
    {label:"primary-required-effect-absent-held",config:{noFallback:"yes",primaryNeedsEffect:true},expected:["FallbackProbe","FallbackProbe"]},
    {label:"actual-noammo-override-held",config:{noFallback:"yes",noAmmoOverride:true},targets:["soft","soft"],expected:["MainProbe","FallbackProbe"]},
    {label:"single-primary-held",config:{noFallback:"yes",noSecondary:true},expected:[null,"MainProbe"]},
];
for(const row of cases)test("ordinary paid primary/secondary selection: "+row.label,()=>{
    const b=ordinarySecondaryBattle(row.config);
    try{
        const paid=b.buy(), targets=row.targets??["hard","soft"];
        const a=b.attempt(targets[0]),z=b.attempt(targets[1]),final=b.read();
        console.log("PHOBOS_ORDINARY_SECONDARY_BASELINE",JSON.stringify({label:row.label,config:row.config,profile:{phobos:b.game.rules.phobosEdition,npatch:b.game.rules.npatchEdition},paid,a,z,final}));
        expect(paid.paid).toBe(120);expect(paid.credits).toBe(880);expect(paid.ammo).toBe(5);expect(paid.hp).toBe(300);expect(paid.spawned).toBe(true);expect(paid.ground).toBe(true);
        expect(paid.births).toHaveLength(1);expect(paid.births[0]).toMatchObject({id:paid.id,value:120,paid:true,clone:null});
        expect(paid.hardHP).toBe(500);expect(paid.softHP).toBe(500);expect(paid.shots).toEqual([]);expect(paid.hits).toEqual([]);
        // The exact actor and serialized selection/attack records exist even
        // when validation denies a firing solution. Ordinary generic movement
        // fallback is observed, not asserted as a native/cursor policy here.
        for(const r of [a,z]){
            expect(r.eligibility.actualHostile).toBe(true);expect(r.eligibility.actualGround).toBe(true);
            expect(r.eligibility.primaryVerse).toBe(r.name==="hard"?0:1);
            expect(r.eligibility.secondaryVerse).toBe(row.config.noSecondary?null:1);
            expect(r.dispatch.map(x=>x.type)).toEqual(["SelectUnits","OrderUnits"]);
            expect(r.decoded[0].unitIds).toEqual([paid.id]);expect(r.decoded[1]).toMatchObject({order:"Attack",targetId:r.target});
            expect(r.after.id).toBe(paid.id);expect(r.after.credits).toBe(880);expect(r.after.paid).toBe(120);expect(r.after.hp).toBe(300);expect(r.after.births).toEqual(paid.births);
        }
        if(row.config.allowAA==="yes"){
            expect(a.eligibility.primaryAA).toBe(false);expect(a.eligibility.secondaryAA).toBe(true);
            expect(a.eligibility.secondaryAG).toBe(true);expect(a.eligibility.actualGround).toBe(true);
        }
        if(row.config.noAmmoOverride){
            expect(a.target).toBe(z.target);expect(z.before.softHP).toBe(487);
            expect(z.eligibility.primaryVerse).toBe(1);expect(z.eligibility.secondaryVerse).toBe(1);
            expect(a.eligibility.noAmmoSlot).toBe(1);expect(a.eligibility.noAmmoThreshold).toBe(4);
            expect(z.eligibility.noAmmoSlot).toBe(1);expect(z.eligibility.noAmmoThreshold).toBe(4);
            expect(a.eligibility.available).toEqual(["MainProbe","FallbackProbe"]);
            expect(z.before.ammo).toBe(4);expect(z.eligibility.available).toEqual(["FallbackProbe"]);
        }
        for(const [r,weapon] of [[a,row.expected[0]],[z,row.expected[1]]] as const){
            expect(r.eligibility.selected).toBe(weapon);expect(r.eligibility.valid).toBe(weapon!==null);
            const hpKey=r.name==="hard"?"hardHP":"softHP",otherHpKey=r.name==="hard"?"softHP":"hardHP";
            const damage=weapon==="MainProbe"?13:weapon==="FallbackProbe"?11:0;
            expect(r.after[hpKey]).toBe(r.before[hpKey]-damage);expect(r.after[otherHpKey]).toBe(r.before[otherHpKey]);
            expect(r.shotDelta.map(x=>x.weapon)).toEqual(weapon?[weapon]:[]);expect(r.damageDelta.map(x=>x.bodyDamage)).toEqual(weapon?[damage]:[]);
            expect(r.after.ammo).toBe(r.before.ammo-(weapon?1:0));
            if(!weapon)expect(r.initial.tasks.some(x=>x.type==="AttackTask")).toBe(false);
        }
        expect(final.id).toBe(paid.id);expect(final.credits).toBe(880);expect(final.births).toEqual(paid.births);expect(final.tasks).toEqual([]);
    }finally{b.dispose();}
},20000);
