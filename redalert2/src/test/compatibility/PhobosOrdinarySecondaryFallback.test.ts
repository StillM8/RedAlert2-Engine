import { expect,test } from "bun:test";
import { Replay } from "@/network/gamestate/Replay";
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
    {label:"native-true",config:{noFallback:"true"},expected:[null,"MainProbe"]},
    {label:"native-one",config:{noFallback:"1"},expected:[null,"MainProbe"]},
    {label:"unrecognized-on-default-false",config:{noFallback:"on"},expected:["FallbackProbe","MainProbe"]},
    {label:"explicit-force-attack-held",config:{noFallback:"yes",forceAttack:true},expected:["FallbackProbe","MainProbe"]},
    {label:"targeted-attack-move-held",config:{noFallback:"yes",attackMove:true},expected:["FallbackProbe","MainProbe"]},
    {label:"authored-raised-ground-held",config:{noFallback:"yes",raisedHard:true},expected:["FallbackProbe","MainProbe"]},
    {label:"explicit-placebomb-conventional-held",config:{noFallback:"yes",placeBomb:true},expected:["FallbackProbe","MainProbe"]},
];
for(const row of cases)test("ordinary paid primary/secondary selection: "+row.label,()=>{
    const b=ordinarySecondaryBattle(row.config);
    try{
        const paid=b.buy(), targets=row.targets??["hard","soft"];
        const geometryA=b.geometry(targets[0]),a=b.attempt(targets[0]),geometryZ=b.geometry(targets[1]),z=b.attempt(targets[1]),final=b.read();
        console.log("PHOBOS_ORDINARY_SECONDARY_BASELINE",JSON.stringify({label:row.label,config:row.config,profile:{phobos:b.game.rules.phobosEdition,npatch:b.game.rules.npatchEdition},paid,a,z,final}));
        console.log("PHOBOS_ORDINARY_SECONDARY_GEOMETRY",JSON.stringify({label:row.label,a:geometryA,z:geometryZ}));
        for(const [geometry,target] of [[geometryA,targets[0]],[geometryZ,targets[1]]] as const){
            for(const pos of [geometry.source,geometry.target])expect(pos).toMatchObject({canonical:true,inBounds:true,ramp:0,relative:0,onBridge:false,bridge:false});
            expect(geometry.source.z).toBe(0);expect(geometry.target.z).toBe(row.config.raisedHard&&target==="hard"?1:0);
        }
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
            expect(r.decoded[0].unitIds).toEqual([paid.id]);expect(r.decoded[1]).toMatchObject({order:row.config.forceAttack?"ForceAttack":row.config.attackMove?"AttackMove":row.config.placeBomb?"PlaceBomb":"Attack",targetId:r.target});
            expect(r.after.id).toBe(paid.id);expect(r.after.credits).toBe(880);expect(r.after.paid).toBe(120);expect(r.after.hp).toBe(300);expect(r.after.births).toEqual(paid.births);
        }
        if(row.config.attackMove){
            expect(a.heldRoute).toEqual({rawSelected:"FallbackProbe",ordinaryDirectValid:false});
            expect(z.heldRoute).toEqual({rawSelected:"MainProbe",ordinaryDirectValid:true});
            expect(a.eligibility.pointer).toBe("AttackMove");expect(z.eligibility.pointer).toBe("AttackMove");
            expect(a.initial.tasks).toContainEqual({type:"AttackMoveTargetTask",weapon:"FallbackProbe"});
            expect(z.initial.tasks).toContainEqual({type:"AttackMoveTargetTask",weapon:"MainProbe"});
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
            if(!weapon){
                // The existing ordinary single-primary control proves the
                // generic invalid-attack movement fallback; do not delete it.
                expect(r.initial.tasks).toContainEqual({type:"MoveTask",weapon:null});
                expect(r.initial.tasks.some(x=>x.type==="AttackTask")).toBe(false);
                expect(r.after.cooldowns).toEqual(r.before.cooldowns);
            }
        }
        expect(final.id).toBe(paid.id);expect(final.credits).toBe(880);expect(final.births).toEqual(paid.births);expect(final.tasks).toEqual([]);
    }finally{b.dispose();}
},20000);

for(const [label,config,hardWeapon] of [
    ["enabled",{noFallback:"yes"},null],
    ["default",{},"FallbackProbe"],
] as const)test("actual paid fallback command-history reconstruction: "+label,()=>{
    const hot=ordinarySecondaryBattle(config);let cold:ReturnType<typeof ordinarySecondaryBattle>|undefined;
    try{
        const paid=hot.buy(),hard=hot.attempt("hard");
        expect(hard.eligibility.selected).toBe(hardWeapon);expect(hard.after.hardHP).toBe(hardWeapon?489:500);
        expect(hard.after.ammo).toBe(hardWeapon?4:5);expect(hard.shotDelta.map(x=>x.weapon)).toEqual(hardWeapon?[hardWeapon]:[]);
        const at=hot.read(),history=new Replay();history.unserialize(hot.history());
        expect(history.finishedTick).toBe(at.tick);expect(history.worldState).toBeUndefined();expect(history.extensionState).toBeUndefined();
        // The actual hot source, before a fresh world is even constructed,
        // attests that these are its encoded fixed game identity and options.
        expect(String(hot.game.id)).toBe("71");expect(hot.game.startTimestamp).toBe(1);
        expect(history.gameId).toBe(String(hot.game.id));expect(history.gameTimestamp).toBe(hot.game.startTimestamp);
        expect(history.gameOpts).toEqual(hot.game.gameOpts);
        expect(history.actionRecords).toHaveLength(7);
        cold=ordinarySecondaryBattle(config,history);cold.step(history.finishedTick);
        expect(cold.read()).toEqual(at);
        const next=hot.attempt("soft"),fresh=cold.attempt("soft");expect(fresh).toEqual(next);
        expect(next.eligibility.selected).toBe("MainProbe");expect(next.after.softHP).toBe(487);
        expect(next.after.ammo).toBe(hardWeapon?3:4);expect(next.shotDelta.map(x=>x.weapon)).toEqual(["MainProbe"]);
        const continuation:number[][]=[];
        for(let i=0;i<60;i++){hot.step();cold.step();const a=hot.read(),b=cold.read();expect(a).toEqual(b);continuation.push([a.tick,a.hash,b.hash]);}
        expect(hot.read().births).toEqual(paid.births);expect(cold.read().credits).toBe(880);
        const finalHistory=new Replay(),coldHistory=new Replay();finalHistory.unserialize(hot.history());coldHistory.unserialize(cold.history());
        expect(coldHistory.actionRecords).toEqual(finalHistory.actionRecords);
        expect(coldHistory.gameId).toBe(finalHistory.gameId);expect(coldHistory.gameTimestamp).toBe(finalHistory.gameTimestamp);
        expect(coldHistory.gameOpts).toEqual(finalHistory.gameOpts);
        console.log("PHOBOS_ORDINARY_SECONDARY_HISTORY",JSON.stringify({label,header:{gameId:history.gameId,gameTimestamp:history.gameTimestamp,gameOpts:history.gameOpts},at,hard,primary:next,continuation,records:history.actionRecords.map(r=>({tick:r.tick,player:r.playerId,type:r.actionType,data:[...r.data]})),finalRecords:finalHistory.actionRecords.map(r=>({tick:r.tick,player:r.playerId,type:r.actionType,data:[...r.data]}))}));
    }finally{cold?.dispose();hot.dispose();}
},25000);

test("actual explicit ordinary Attack still permits genuine Ivan priority fallback when no Phobos refusal was recognized",()=>{
    const b=ordinarySecondaryBattle({noFallback:"yes",ivanFallback:true});
    try{
        const paid=b.buy(),geometry=b.geometry("hard"),a=b.attempt("hard");
        // Ordinary Attack refuses an Ivan attachment, a legitimate later
        // PlaceBomb alternative is not the new conventional refusal.
        expect(a.eligibility.selected).toBe("FallbackProbe");expect(a.eligibility.valid).toBe(false);
        expect(a.recognizedRefusal).toBe(false);
        expect(a.decoded[1]).toMatchObject({order:"Attack",targetId:a.target});
        expect(a.initial.tasks).toContainEqual({type:"AttackTask",weapon:"FallbackProbe"});
        expect(paid.paid).toBe(120);expect(paid.credits).toBe(880);expect(paid.ammo).toBe(5);
        expect(a.shotDelta.map(x=>x.weapon)).toEqual(["FallbackProbe"]);expect(a.after.ammo).toBe(4);
        expect(a.after.hardHP).toBe(500);expect(a.damageDelta).toEqual([]);
        expect(a.before.bomb?.active).toBe(false);expect(a.after.bomb?.active).toBe(true);
        expect(a.after.bomb?.attackerObjectId).toBe(paid.id);expect(a.after.bombOwner).toBe("Blue");
        expect(a.after.bomb?.initialTicks).toBe(300);expect(a.after.bomb?.ticksLeft).toBeGreaterThan(0);
        expect(a.after.bomb?.bombRules).toMatchObject({delay:300,damage:17,warhead:"DAMAGE"});
        expect(a.after.bombAttachments).toEqual([{tick:a.shotDelta[0].tick,id:a.target,sound:"AuthoredBombCue",owner:"Blue"}]);
        // Natural timer expiry with no synthetic detonation, charge mutation
        // or new attack. The originally encoded real attachment deals damage.
        b.step(300);const final=b.read();
        expect(final.bomb?.active).toBe(false);expect(final.hardHP).toBe(483);
        expect(final.hits.map(x=>x.bodyDamage)).toEqual([17]);expect(final.softHP).toBe(500);
        expect(final.shots).toEqual(a.after.shots);expect(final.births).toEqual(paid.births);expect(final.credits).toBe(880);
        console.log("PHOBOS_ORDINARY_SECONDARY_IVAN",JSON.stringify({paid,geometry,a,final}));
    }finally{b.dispose();}
},25000);
