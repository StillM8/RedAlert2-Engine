import {describe,expect,test} from "bun:test";
import {openCrateScenario} from "../helpers/AresRandomCrateSkirmish";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {OrderType} from "@/game/order/OrderType";

type Scenario=ReturnType<typeof openCrateScenario>;
const copy=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const checkpoint=(s:Scenario)=>copy({world:captureWorldState(s.game),extension:captureExtensionState(s.game)});
function load(s:Scenario,state:ReturnType<typeof checkpoint>){
    restoreWorldState(s.game,state.world,{strict:true});
    restoreExtensionState(s.game,state.extension,{strict:true,superWeaponWorld:s.game});
}
const step=(s:Scenario,n:number)=>{for(let i=0;i<n;i++)s.tick();};
function future(s:Scenario,expiry:boolean){
    const hashes:number[]=[],drops:number[]=[],credits:number[]=[];
    const registryHashes:number[]=[];
    const tick=()=>{
        s.tick();registryHashes.push(s.game.crateGeneratorTrait.getHash());
        if(s.game.currentTick%24===0)hashes.push(s.game.getHash());
    };
    const generated=s.game.crateGeneratorTrait.captureState().crates;
    if(expiry){
        let old=generated.length;
        for(let i=0;i<160;i++){tick();const now=s.game.crateGeneratorTrait.captureState().crates.length;
            if(now!==old)drops.push(s.game.currentTick);old=now;}
    }else for(const {objectId} of generated){
        const {tile}=s.game.getObjectById(objectId), bank=s.blue.credits,n=s.observed.length;
        s.actions.orderUnits([s.collector.id],OrderType.Move,tile.rx,tile.ry);
        for(let i=0;i<300&&s.observed.length===n;i++){tick();}
        expect(s.observed.length).toBe(n+1);credits.push(s.blue.credits-bank);
        for(let i=0;i<90&&s.collector.unitOrderTrait.hasTasks();i++){tick();}
        for(let i=0;i<3;i++){tick();}
    }
    return {hashes,registryHashes,finalHash:s.game.getHash(),events:s.observed,drops,credits,rng:s.game.prng.captureState(),bank:s.blue.credits,hp:s.collector.healthTrait.getHitPoints()};
}
describe("generated crate save data, ordinary replay-backed overlays only",()=>{
    for(const mode of ["ordinary","scripted","expiry"] as const)test(mode+" whole continuation matches an independent fresh game",()=>{
        const opts={special:mode==="scripted",shortLife:mode==="expiry",staticOverlay:true};
        const source=openCrateScenario("zero",opts), target=openCrateScenario("zero",opts);
        try{
            step(source,19);step(target,19);const snap=checkpoint(source), hash=source.game.getHash(),rows=snap.world.generatedCrates!.crates;
            expect(rows.map(r=>r.powerupType)).toEqual([3,3,3,3,2]);
            expect(rows.map(r=>r.powerupData)).toEqual([opts.special?"5000":"460","460","460","460","0"]);
            expect(rows.every(r=>r.ticksLeft%1!==0)).toBe(true);
            const overlays=source.crates();
            expect(overlays.length).toBe(6);
            const staticOverlay=overlays.find(o=>o.tile.rx===23&&o.tile.ry===27)!;
            expect(source.game.crateGeneratorTrait.peekInsideCrate(staticOverlay)).toBeUndefined();
            expect(snap.world.objects.find(o=>o.id===staticOverlay.id)!.core.generatedCrateOrigin).toBeUndefined();
            step(target,4);expect(target.game.getHash()).not.toBe(hash);
            load(target,snap);expect(target.game.getHash()).toBe(hash);expect(checkpoint(target)).toEqual(snap);
            const actual=future(target,opts.shortLife);expect(actual).toEqual(future(source,opts.shortLife));
            if(opts.shortLife)expect(actual.drops).toEqual(rows.map(r=>19+Math.ceil(r.ticksLeft)).sort((a,b)=>a-b));
            else expect(actual.credits).toEqual([opts.special?5000:460,460,460,460,0]);
        }finally{source.dispose();target.dispose();}
    },30000);
    test("distinct rewards hash differently before pickup",()=>{
        const a=openCrateScenario("zero"),b=openCrateScenario("zero",{special:true});
        try{step(a,19);step(b,19);expect(a.game.getHash()).not.toBe(b.game.getHash());
            expect(a.game.prng.captureState()).toEqual(b.game.prng.captureState());}finally{a.dispose();b.dispose();}
    });
    test("legacy world with no generated crates still loads; static map overlay remains ordinary scenery",()=>{
        const s=openCrateScenario("zero",{staticOverlay:true});
        try{step(s,2);const snap=checkpoint(s),hash=s.game.getHash();delete snap.world.generatedCrates;
            load(s,snap);expect(s.game.getHash()).toBe(hash);expect(s.crates()).toHaveLength(1);
            expect(s.game.crateGeneratorTrait.peekInsideCrate(s.crates()[0])).toBeUndefined();}finally{s.dispose();}
    });
    test("malformed and dual-omitted data fail before wallet, object, RNG, or timer writes",()=>{
        const s=openCrateScenario("zero",{staticOverlay:true});
        try{step(s,19);const snap=checkpoint(s), reg=(w:any)=>w.generatedCrates.crates,
            generated=(w:any)=>w.objects.find((o:any)=>o.core.generatedCrateOrigin),
            scenery=(w:any)=>w.objects.find((o:any)=>o.position?.rx===23&&o.position?.ry===27);
            const changes:((w:any)=>void)[]=[
                w=>delete w.generatedCrates,w=>w.generatedCrates.version=1,w=>reg(w).reverse(),w=>reg(w).push({...reg(w)[0]}),
                w=>reg(w).pop(),w=>reg(w)[0].powerupType="3",w=>reg(w)[0].powerupType=999,w=>delete reg(w)[0].powerupData,
                w=>reg(w)[0].powerupData=460,w=>reg(w)[0].ticksLeft=-1,w=>reg(w)[0].ticksLeft=Infinity,w=>reg(w)[0].ticksLeft=null,
                w=>reg(w)[0].ticksLeft++,w=>reg(w)[0].ticksLeft=Number.MAX_VALUE,
                w=>{reg(w)[0].powerupData="5000";generated(w).core.generatedCrateOrigin.powerupData="5000";},
                w=>{reg(w)[0].powerupType=2;generated(w).core.generatedCrateOrigin.powerupType=2;},
                w=>{reg(w).shift();delete generated(w).core.generatedCrateOrigin;},
                w=>{delete w.generatedCrates;w.objects.forEach((o:any)=>delete o.core.generatedCrateOrigin);},
                w=>{generated(w).core.overlayId++;},w=>{generated(w).core.value=1;},w=>{generated(w).position.rx++;},
                w=>{generated(w).position.tileOffset=[190,230];},w=>{delete generated(w).position.tileOffset;},
                w=>{generated(w).position.subCell=4;},w=>{generated(w).position.desiredSubCell=4;},
                w=>{delete generated(w).position.desiredSubCell;},w=>{generated(w).position.tileElevation+=1;},
                w=>{generated(w).position.worldY+=1;},w=>{generated(w).core.zone=99;},w=>{generated(w).core.onBridge=true;},
                w=>{generated(w).ownerIndex=0;},w=>{generated(w).core.isDestroyed=true;},w=>{generated(w).spawned=false;},
                w=>{const real=generated(w),fake=scenery(w);fake.core.generatedCrateOrigin=real.core.generatedCrateOrigin;
                    delete real.core.generatedCrateOrigin;reg(w)[0].objectId=fake.id;},
                w=>w.traits.push({key:"CrateGeneratorTrait",state:{version:1,crates:[]}}),
                w=>w.traits.push({key:"CrateGeneratorTrait2",state:{version:1,crates:[]}}),
                w=>w.traits.push({key:"generated-crates-v2",state:w.generatedCrates}),
                w=>w.traits.push({key:s.game.crateGeneratorTrait.constructor.name,state:w.generatedCrates}),
                w=>{const real=generated(w);w.objects=w.objects.filter((o:any)=>o.id!==real.id);reg(w).shift();},
            ];
            step(s,4);for(const change of changes){
                const bad=copy(snap), baseline=checkpoint(s), hash=s.game.getHash();
                bad.world.players[0].credits+=37;change(bad.world);
                expect(()=>load(s,bad)).toThrow(/crate/i);
                expect(s.game.getHash()).toBe(hash);expect(checkpoint(s)).toEqual(baseline);
            }
        }finally{s.dispose();}
    },30000);
});
