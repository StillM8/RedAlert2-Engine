import assert from "node:assert/strict";
import {describe,test} from "bun:test";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {ObjectType} from "@/engine/type/ObjectType";
import {randomCrateSkirmish} from "../helpers/AresRandomCrateSkirmish";

type Scenario = "ordinary"|"special"|"expiry"|"contested";
function run(scenario:Scenario, rewind:boolean) {
    const trace:{tick:number;hash:number;ids:number[];rng:number}[]=[];
    let at19:any;
    const r=randomCrateSkirmish("zero",{
        special:scenario==="special",shortLife:scenario==="expiry",compete:scenario==="contested",
        observe(game){ trace.push({tick:game.currentTick,hash:game.getHash(),ids:game.crateGeneratorTrait.captureState().crates.map((c:any)=>c.objectId),rng:game.prng.getHash()}); },
        atCheckpoint(game,tick){
            const holder=game.crateGeneratorTrait;
            const w=JSON.parse(JSON.stringify(captureWorldState(game))) as ReturnType<typeof captureWorldState>,ext=JSON.parse(JSON.stringify(captureExtensionState(game)));
            const state=holder.captureState();
            at19={hash:game.getHash(),tick:w.tick,state};
            assert.equal(w.tick,19);
            assert.equal(state.version,2);
            assert.deepEqual(state.crates.map((c:any)=>c.powerupType),[3,3,3,3,2]);
            assert.deepEqual(w.objects.filter(o=>o.core.generatedCrate).map(o=>o.id),state.crates.map((c:any)=>c.objectId));
            if(!rewind)return;
            for(let i=0;i<4;++i)tick();
            assert.equal(holder.captureState().crates[0].ticksLeft,state.crates[0].ticksLeft-4);
            const restore=(world:any)=>restoreWorldState(game,world,{strict:true,
                unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
            if(scenario==="ordinary"){
                const before=captureWorldState(game),hash=game.getHash();
                for(const damage of ["v1","missing","extra-registry","duplicate-row","reverse","bad-id","missing-row","missing-marker","invalid-marker","unknown-kind","override","clock","shape","location"]){
                    const bad=structuredClone(w),entry=bad.traits.find(t=>t.key==="CrateGeneratorTrait")!,registry=entry.state as any,row=registry.crates[0];
                    const record=bad.objects.find(o=>o.id===row.objectId)!;
                    bad.players[0].credits+=17; // must not commit before reporting a crate error
                    switch(damage){
                        case "v1":registry.version=1;break;
                        case "missing":bad.traits=bad.traits.filter(t=>t!==entry);break;
                        case "extra-registry":bad.traits.push(entry);break;
                        case "duplicate-row":registry.crates[1]=row;break;
                        case "reverse":registry.crates.reverse();break;
                        case "bad-id":row.objectId=123456;break;
                        case "missing-row":registry.crates.pop();break;
                        case "missing-marker":delete record.core.generatedCrate;break;
                        case "invalid-marker":record.core.generatedCrate=false;break;
                        case "unknown-kind":row.powerupType=100;break;
                        case "override":row.data="5000";break;
                        case "clock":row.ticksLeft=Infinity;break;
                        case "shape":row.ticksLeft=-1;break;
                        case "location":record.position!.rx++;break;
                    }
                    assert.throws(()=>restore(bad),/crate/i,damage);
                    assert.equal(game.getHash(),hash,damage);
                    assert.deepEqual(captureWorldState(game),before,damage);
                }
            }
            restore(w);restoreExtensionState(game,ext,{strict:true,superWeaponWorld:game});
            assert.equal(game.currentTick,w.tick);assert.deepEqual(holder.captureState(),state);
            assert.equal(game.getHash(),at19.hash);
        },
    });
    return {trace,at19,pickups:r.pickups,after:r.after,restored:r.restored};
}
describe("active generated crate world checkpoints",()=>{
    for(const scenario of ["ordinary","special","expiry","contested"] as const)test(scenario,()=>{
        const plain=run(scenario,false),replayed=run(scenario,true);
        assert.deepEqual(replayed,plain);
        assert.equal(replayed.restored.nextActual,replayed.restored.nextExpected);
        if(scenario==="expiry"){
            const rows=plain.at19.state.crates;
            for(const r of rows){
                const expected=plain.at19.tick+Math.ceil(r.ticksLeft);
                assert.ok(plain.trace.find(t=>t.tick===expected-1)?.ids.includes(r.objectId));
                assert.ok(!plain.trace.find(t=>t.tick===expected)!.ids.includes(r.objectId));
            }
            assert.equal(plain.trace.find(t=>t.tick>19&&t.ids.length<5)!.tick,117);
            assert.deepEqual([plain.after.credits,plain.after.picked,plain.after.trackedCrates],[1000,0,0]);
        } else {
            assert.deepEqual(plain.pickups.map(p=>p.delta),[scenario==="special"?5000:460,460,460,460,0]);
            assert.deepEqual([plain.after.credits,plain.after.hp,plain.after.picked,plain.after.trackedCrates],
                [scenario==="special"?7380:2840,200,5,0]);
            assert.deepEqual(plain.pickups.map(p=>p.rngIndex),[6,7,8,9,9]);
        }
    },30000);
    test("an ordinary overlay using the crate image is never registered, including legacy restore",()=>{
        randomCrateSkirmish("zero",{atCleanup(game){
            const name=game.rules.crateRules.crateImg;
            const tile=game.map.tiles.getByMapCoords(25,25);
            const obj=game.createObject(ObjectType.Overlay,name);
            obj.overlayId=game.rules.getOverlayId(name);obj.value=0;
            game.spawnObject(obj,tile); // ordinary overlay path, NOT generator
            const w=captureWorldState(game), holder=game.crateGeneratorTrait;
            assert.equal(w.objects.find(o=>o.id===obj.id)!.core.generatedCrate,undefined);
            assert.deepEqual(holder.captureState().crates,[]);
            w.traits=w.traits.filter(t=>t.key!=="CrateGeneratorTrait"); // legacy without pending crates
            restoreWorldState(game,w,{strict:true});
            assert.equal(holder.peekInsideCrate(obj),undefined);assert.deepEqual(holder.captureState().crates,[]);
        }});
    });
    test("the award is distinguishable before a unit reaches the overlay",()=>{
        const a=run("ordinary",false).at19,b=run("special",false).at19;
        assert.deepEqual([a.state.crates[0].data,b.state.crates[0].data],["460","5000"]);
        assert.notEqual(a.hash,b.hash);
    },30000);
});
