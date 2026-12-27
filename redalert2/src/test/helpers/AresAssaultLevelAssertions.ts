import assert from "node:assert/strict";
import type { assaultLevelCases } from "./AresAssaultLevelSkirmish";
type Mode=typeof assaultLevelCases[number];
const outside=(u:any)=>assert.deepEqual([u.spawned,u.limbo,u.owned,u.destroyed,u.hp],[true,false,true,false,100]);
const inside=(u:any)=>assert.deepEqual([u.spawned,u.limbo,u.owned,u.destroyed,u.hp],[false,true,true,false,100]);
export function assertAssaultLevel(mode:Mode,r:any){
    const neutral=mode.startsWith("neutral"), ally=mode.startsWith("allied"), raid=mode.startsWith("raidable");
    const rejected=mode==="type-veto-negative"||mode==="hostile-negative";
    const firstId=r.before.own[0].id,secondId=r.before.own[1].id;
    assert.deepEqual(r.before.roster,[]);
    for(const u of [...r.before.own,r.before.outsider,r.before.raider])outside(u);
    assert.equal(r.before.neutral,neutral);
    if(rejected){
        for(const phase of [r.first,r.second]){
            assert.deepEqual(phase.roster,[]);
            for(const u of phase.own)outside(u);
            assert.equal(phase.hostOwner,r.before.hostOwner);
        }
        assert.equal(r.emptyAfter,null);
        return;
    }
    const hostOwner=ally?"Azure":"Blue";
    assert.deepEqual(r.first.roster,[firstId]);
    assert.equal(r.first.hostOwner,hostOwner);
    assert.equal(r.first.temporary,neutral||raid);
    inside(r.first.own[0]);outside(r.first.own[1]);
    assert.deepEqual(r.second.roster,mode==="full-negative"?[firstId]:[firstId,secondId]);
    assert.equal(r.second.hostOwner,hostOwner);
    inside(r.second.own[0]);if(mode==="full-negative")outside(r.second.own[1]);else inside(r.second.own[1]);
    if(r.hostileOrdinary){
        outside(r.hostileOrdinary.outsider);
        assert.deepEqual(r.hostileOrdinary.roster,r.second.roster);
        assert.equal(r.hostileOrdinary.hostOwner,hostOwner);
    }
    if(mode.endsWith("negative")){
        assert.ok(r.hostileAssaulter);
        outside(r.hostileAssaulter.raider);
        assert.deepEqual(r.hostileAssaulter.roster,r.second.roster);
        assert.equal(r.hostileAssaulter.hostOwner,hostOwner);
    }
    assert.deepEqual(r.emptyAfter.roster,[]);
    assert.equal(r.emptyAfter.hostOwner,r.before.hostOwner);
    assert.equal(r.emptyAfter.temporary,false);
    for(const u of r.emptyAfter.own)outside(u);
    assert.equal(r.emptyAfter.hostHP,300);
    if(neutral||raid){
        assert.deepEqual(r.afterForeign.roster,[r.before.outsider.id]);
        inside(r.afterForeign.outsider);
        assert.equal(r.afterForeign.hostOwner,"Amber");
        assert.equal(r.afterForeign.temporary,neutral);
    }
}
