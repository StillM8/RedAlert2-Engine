import assert from "node:assert/strict";
import type { IfvEmptyKind } from "./AresIfvEmptyMode";
export function assertIfvEmpty(kind:IfvEmptyKind,r:any){
    assert.equal(r.initial.credits-r.booked.credits,260);
    assert.equal(r.booked.hostValue,160);
    assert.equal(r.booked.passengerValue,100);
    assert.equal(r.booked.engineer,true);
    assert.equal(r.booked.contained,true);
    assert.equal(r.booked.passengerSpawned,false);
    assert.equal(r.booked.weapon,"MEND");
    assert.equal(r.booked.slot,2);
    assert.equal(r.booked.mode,2);
    assert.equal(r.booked.turret,2);
    assert.ok(r.normal.after.normal>r.normal.before.normal,"Occupied normal repair did not heal");
    if(kind!=="stock")assert.ok(r.booked.ui.includes("AuthoredRepair"));
    assert.equal(r.unloaded.passengerSpawned,true);
    assert.deepEqual(r.unloaded.passengers,[]);
    assert.equal(r.unloaded.mode,0);
    assert.equal(r.unloaded.weapon,"STANDARD");
    assert.equal(r.unloaded.slot,0);
    assert.equal(r.unloaded.turret,1);
    assert.equal(r.defaultMode.weapon,"STANDARD");
    assert.equal(r.defaultMode.slot,0);
    assert.equal(r.defaultMode.turret,1);
    if(kind!=="stock"){
        assert.ok(r.defaultMode.ui.includes("AuthoredBase"));
        assert.ok(r.unloaded.ui.includes("AuthoredBase"));
    }
    assert.equal(r.standardAttack.selected,"STANDARD");
    assert.ok(r.standardAttack.after<r.standardAttack.before);
    assert.ok(r.standardAttack.shots.length&&r.standardAttack.shots.every((s:any)=>s.name==="STANDARD"));
}
