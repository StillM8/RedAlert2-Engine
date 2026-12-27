import assert from "node:assert/strict";
import { preplacedBuildingOperatorCases,type operatorBuildingCases } from "./AresOperatorBuildingSkirmish";
export { preplacedBuildingOperatorCases };
type Mode=typeof operatorBuildingCases[number];
const bill=(p:any)=>assert.deepEqual([p.accepted,p.spent,p.delivered],[1,100,1]);
export function assertOperatorBuilding(mode:Mode,r:any) {
    const build=mode.startsWith("build-"),power=mode.startsWith("low-power"),none=mode.endsWith("none");
    const disabledEmpty=power||!none;
    assert.equal(r.empty.before.ready,true);
    assert.equal(r.empty.before.offline,!none);
    assert.equal(r.empty.before.disabled,disabledEmpty);
    assert.equal(r.empty.after.disabled,disabledEmpty);
    assert.equal(r.empty.after.targetHp,r.empty.before.targetHp-(disabledEmpty?0:30));
    bill(r.paid);
    assert.equal(r.paid.after.bluePower,power?0:100);
    assert.equal(r.paid.after.blueDrain,power?50:0);
    if(mode==="recapture"){
        assert.equal(r.recapture.owner,"Amber");
        assert.equal(r.recapture.bluePower,0);assert.equal(r.recapture.amberPower,100);
        assert.equal(r.recapture.offline,true);assert.equal(r.recapture.disabled,true);
        assert.equal(r.recaptureEmpty.after.targetHp,r.recaptureEmpty.before.targetHp);
        bill(r.recapturePaid);
    }else if(!build&&!power){
        assert.equal(r.neutral.owner,"@@NEUTRAL@@");
        assert.equal(r.captured.owner,"Blue");
        assert.equal(r.captured.bluePower,100);
    }
    if(build){
        assert.equal(r.buildup.ready,false);
        assert.equal(r.buildup.disabled,true);
        assert.deepEqual(r.buildup.tasks,["WaitForBuildUpTask"]);
        assert.equal(r.buildup.credits,800);
        assert.equal(r.buildupAttack.targetHp,5000);
        assert.deepEqual(r.buildupAttack.tasks,["WaitForBuildUpTask"]);
        assert.equal(r.everyBuildupDisabled,true);
        assert.equal(r.readyTicks,89);
        assert.equal(r.ready.ready,true);
        assert.equal(r.ready.disabled,!none);
    }
    assert.deepEqual(r.boarded.held,["RIDER"]);
    assert.equal(r.boarded.offline,false);
    assert.equal(r.boarded.disabled,power);
    assert.equal(r.operated.after.targetHp,r.operated.before.targetHp-(power?0:30));
    if(power){
        assert.equal(r.boarded.powered,false);
        assert.equal(r.restoredPower.powered,true);
        assert.equal(r.restoredPower.bluePower,100);assert.equal(r.restoredPower.blueDrain,50);
        assert.equal(r.restoredPower.disabled,false);
        assert.equal(r.poweredAttack.after.targetHp,r.poweredAttack.before.targetHp-30);
        assert.equal(r.generatorRemoved,true);
        assert.equal(r.lostPower.bluePower,0);assert.equal(r.lostPower.blueDrain,50);
        assert.equal(r.lostPower.powered,false);assert.equal(r.lostPower.disabled,true);
        assert.equal(r.lostPower.offline,false);
        assert.equal(r.unpoweredAttack.after.targetHp,r.unpoweredAttack.before.targetHp);
    }
}

export function assertPreplacedOperatorBuilding(mode:typeof preplacedBuildingOperatorCases[number],r:any){
    const none=mode==="building-omitted"||mode==="building-none";
    assert.equal(r.before.offline,!none);
    assert.equal(r.emptyAttack.attackDisabled,!none);
    assert.equal(r.emptyAttack.targetHp,r.before.targetHp-(none?30:0));
    assert.deepEqual(r.paid,{accepted:1,spent:100,delivered:1,power:100});
    assert.equal(r.boarded.offline,false);assert.equal(r.boarded.attackDisabled,false);
    assert.deepEqual(r.boarded.held,[mode==="building-vehicle"?"CARGO":"RIDER"]);
    assert.equal(r.boardedAttack.targetHp,r.boarded.targetHp-30);
}
