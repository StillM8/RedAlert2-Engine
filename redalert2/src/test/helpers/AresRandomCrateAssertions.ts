import assert from "node:assert/strict";
import { PowerupType } from "@/game/type/PowerupType";
export function assertRandomCrate(r:any){
    assert.deepEqual([r.before.credits,r.before.otherCredits,r.before.hp,r.before.crateCount,r.before.picked],[1000,1000,100,0,0]);
    assert.equal(r.eventsBefore,0);
    assert.equal(r.generated.length,5);
    assert.deepEqual(r.generated.map((c:any)=>c.type),[3,3,3,3,2]);
    assert.deepEqual(r.generated.map((c:any)=>c.tile),[[25,25],[27,25],[29,25],[31,25],[33,25]]);
    assert.equal(r.pickups.length,5);
    let bank=r.before.credits;
    for(let i=0;i<5;i++){
        const p=r.pickups[i];
        assert.equal(p.type,i<4?PowerupType.Money:PowerupType.HealBase);
        assert.equal(p.source,r.collector);assert.equal(p.owner,"Blue");
        assert.deepEqual(p.tile,r.generated[i].tile);assert.deepEqual(p.atTile,p.tile);
        assert.equal(p.removed,true);assert.equal(p.picked,i+1);
        const beforeIndex=i===0?r.spawnRngIndex:r.pickups[i-1].rngIndex;
        // This authored world has no unrelated draws between pickups.
        // Money (even 0..0) consumes one existing engine draw, HealBase none.
        const nextIndex=beforeIndex===624?1:beforeIndex+1;
        assert.equal(p.rngIndex,i<4?nextIndex:beforeIndex);
        const expected=i<4?r.base+Math.floor(p.draw*(r.max+1)):0;
        assert.equal(p.delta,expected);
        bank+=expected;assert.equal(p.credits,bank);
        assert.equal(p.hp,i<4?100:200);
    }
    assert.equal(r.parsedMax,r.max);
    assert.deepEqual([r.after.credits,r.after.otherCredits,r.after.hp,r.after.crateCount,r.after.picked,r.after.trackedCrates,r.after.actorTasks],
        [bank,1000,200,0,5,0,false]);
    assert.equal(r.displaced,true);assert.equal(r.restored.hashEqual,true);
    assert.equal(r.restored.credits,bank);assert.equal(r.restored.rngHash,r.after.rngHash);
    assert.equal(r.restored.nextActual,r.restored.nextExpected);
}
export function assertSameCrateRandomStream(a:any,b:any){
    assert.deepEqual(a.pickups.map((p:any)=>[p.draw,p.rngHash,p.rngIndex,p.tick]),
        b.pickups.map((p:any)=>[p.draw,p.rngHash,p.rngIndex,p.tick]));
    assert.equal(a.after.rngHash,b.after.rngHash);
    assert.equal(a.restored.nextActual,b.restored.nextActual);
}
