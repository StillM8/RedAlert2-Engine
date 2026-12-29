import {expect,test} from "bun:test";
import {SuperWeaponStatus} from "@/game/SuperWeapon";
import {upgradeSuperWeaponSkirmish as run} from "../helpers/AresUpgradeSuperWeaponSkirmish";

const granted=["AUXGATED","BASIC","COUNTRYONLY","DELIVERY","NEGSLOT","PLAIN","SHELLOFF"];
test("an actual paid installed module grants all configured available provider slots through the same host",()=>{
    const r=run();
    expect(r.initial).toEqual(["BASIC"]);
    expect(r.after).toEqual(granted);
    expect(r.paid).toBe(120);
    expect(r.standalone).toBe(false);
    expect(r.sameBasic).toBe(true);
    expect(r.first).toEqual({status:SuperWeaponStatus.Charging,charge:44,shots:0});
    expect(r.farLaunch).toEqual({delivered:0,sw:{status:SuperWeaponStatus.Ready,charge:0,shots:0}});
    expect(r.nearLaunch).toEqual({delivered:1,sw:{status:SuperWeaponStatus.Charging,charge:41,shots:1}});
});
test("capture transfers availability but not foreign country permission or charge, then a genuine power source and separate aux building restore eligibility",()=>{
    const r=run();
    expect(r.previousAfterCapture).toEqual([]);
    expect(r.nextAfterCapture).toEqual(["BASIC","DELIVERY","NEGSLOT","PLAIN","SHELLOFF"]);
    expect(r.paused).toEqual({status:SuperWeaponStatus.Paused,charge:45,shots:0});
    expect(r.plainPaused).toEqual({status:SuperWeaponStatus.Paused,charge:900,shots:0});
    expect(r.unavailableLaunch).toEqual({delivered:0,sw:r.paused});
    expect(r.afterAux).not.toContain("AUXGATED");
    expect(r.afterBoth).toContain("AUXGATED");
    expect(r.capturedLaunch.delivered).toBe(1);
    expect(r.afterSale).toEqual([]);
    expect(r.soldLaunch).toEqual({delivered:0,sw:null});
});
test("neither legacy AuxBuilding nor SW.AuxBuildings can be satisfied by an installed slot, and SW.NegBuildings is not triggered by it",()=>{
    const r=run();
    expect(r.after).not.toContain("LEGACYSLOT");
    expect(r.after).not.toContain("LISTSLOT");
    expect(r.after).toContain("NEGSLOT");
    expect(r.after).toContain("AUXGATED");
});
test("duplicate aliases across host and repeated paid slots never replace the existing logical weapon or restart its timer",()=>{
    const r=run("duplicate");
    expect(r.slots).toEqual(["MODULE","MODULE"]);
    expect(r.sameBasic).toBe(true);
    expect(r.sameDelivery).toBe(true);
    expect(r.afterDuplicate).toEqual(granted);
});
test("multiplayer shell switch disables only the marked provided special while leaving its upgrade and other specials usable",()=>{
    const r=run("shell-off");
    expect(r.paid).toBe(120);
    expect(r.after).toEqual(granted.filter(name=>name!=="SHELLOFF"));
    expect(r.nextAfterCapture).not.toContain("SHELLOFF");
    expect(r.nearLaunch.delivered).toBe(1);
});
test("after an independently recreated game displaced the provider charge timer, strict world plus extension snapshot restores it and the same actual delivery",()=>{
    const r=run("restore");
    expect(r.checkpointState).toEqual({status:SuperWeaponStatus.Charging,charge:37,shots:0});
    expect(r.restored.displaced.charge).toBe(32);
    expect(r.restored.restored).toEqual(r.checkpointState);
    expect(r.result.delivered).toBe(1);
    expect(r.restored.result).toEqual(r.result);
});

test("paid installed provider, transferred power ledger and named powered armor agree across capture and cold recovery",()=>{
    const r=run("phobos-power");
    expect(r.paid).toBe(120);expect(r.standalone).toBe(false);
    expect([r.online.damage,r.offline.damage,r.recovered.damage]).toEqual([20,40,20]);
    expect([r.online.state.owner,r.offline.state.owner,r.recovered.state.owner]).toEqual(["Blue","Amber","Amber"]);
    expect([r.offline.state.hostId,r.recovered.state.hostId]).toEqual([r.online.state.hostId,r.online.state.hostId]);
    expect([r.online.state.isPowered,r.offline.state.isPowered,r.recovered.state.isPowered]).toEqual([true,false,true]);
    expect([r.online.state.effect.times[0].online,r.offline.state.effect.times[0].online,r.recovered.state.effect.times[0].online]).toEqual([true,false,true]);
    expect([r.online.state.bluePower,r.offline.state.amberPower,r.recovered.state.amberPower]).toEqual([[115,25],[13,25],[112,25]]);
    expect([r.blueDelivery.delivered,r.offlineDelivery.delivered,r.amberDelivery.delivered,r.sold.delivered]).toEqual([1,0,1,0]);
    expect([r.online.state.paidSlots,r.offline.state.paidSlots,r.recovered.state.paidSlots]).toEqual(Array.from({length:3},()=>[["MODULE",120]]));
    expect(r.cold.displaced.tick).toBe(r.boundary.tick+5);
    // Canonical world/extension and full hash must agree immediately,
    // including radar cadence after the deliberate five-tick displacement.
    expect(r.cold.restored).toEqual(r.boundary);
    expect(r.cold.restoreDiff.world).toEqual([]);expect(r.cold.restoreDiff.extension).toEqual([]);
    expect(r.cold.restoreDiff.parts).toEqual([]);
    expect(r.cold.idleTrace).toEqual(r.idleTrace);
    expect(r.cold.recovered).toEqual(r.recovered);expect(r.cold.afterRecovery).toEqual(r.afterRecovery);
    expect(r.cold.sold).toEqual(r.sold);expect(r.afterSale).toEqual([]);expect(r.powerAfterSale).toEqual([100,0]);
},30000);
