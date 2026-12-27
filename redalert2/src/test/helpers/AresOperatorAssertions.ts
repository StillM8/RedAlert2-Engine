import assert from "node:assert/strict";
import type { operatorCases } from "./AresOperatorSkirmish";
type Mode=typeof operatorCases[number];
export function assertOperatorGameplay(mode:Mode,r:any) {
    const building=mode.startsWith("building"), vehicle=mode==="vehicle-driver"||mode==="building-vehicle";
    const noRequirement=["omitted","none","case-none","empty","building-omitted","building-none"].includes(mode);
    const wrong=mode==="wrong";
    assert.equal(r.before.trait,!noRequirement);
    assert.equal(r.before.offline,!noRequirement);
    assert.deepEqual(r.before.held,[]);
    assert.deepEqual(r.before.operator,noRequirement||mode==="any"?[]:[vehicle?"CARGO":wrong?"UNKNOWN":"RIDER"]);
    assert.equal(r.before.any,mode==="any");
    assert.equal(r.before.targetHp,5000);
    if(building){
        assert.deepEqual(r.paid,{accepted:1,spent:100,delivered:1,power:100});
        if(noRequirement) {
            assert.equal(r.emptyAttack.attackDisabled,false);
            assert.equal(r.emptyAttack.targetHp,4970);
        }
        // A separate documented pre-existing gap: required empty buildings
        // currently fire. This test qualifies service and boarding only for
        // that control, not unoperated building weapon suppression.
    }else{
        assert.equal(r.before.moveDisabled,!noRequirement);
        assert.equal(r.before.attackDisabled,!noRequirement);
        assert.deepEqual(r.emptyMove.tile,[noRequirement?27:26,25]);
        assert.equal(r.emptyAttack.targetHp,noRequirement?4970:5000);
    }
    assert.deepEqual(r.boarded.held,[vehicle?"CARGO":"RIDER"]);
    assert.equal(r.boarded.passengerSpawned,false);
    assert.equal(r.boarded.offline,wrong);
    assert.equal(r.boarded.attackDisabled,wrong);
    assert.equal(r.boardedAttack.targetHp,r.boarded.targetHp-(wrong?0:30));
    if(!building){
        assert.deepEqual(r.boardedMove.tile,[wrong?26:28,25]);
        assert.deepEqual(r.unloaded.held,[]);
        assert.equal(r.unloaded.passengerSpawned,true);
        assert.equal(r.unloaded.offline,!noRequirement);
        assert.equal(r.unloaded.moveDisabled,!noRequirement);
        assert.equal(r.unloaded.attackDisabled,!noRequirement);
        assert.deepEqual(r.unloadedMove.tile,[noRequirement?29:wrong?26:28,25]);
        assert.equal(r.unloadedAttack.targetHp,r.boardedAttack.targetHp-(noRequirement?30:0));
    }
}
