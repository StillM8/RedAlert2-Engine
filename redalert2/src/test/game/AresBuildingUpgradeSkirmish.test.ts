import {expect,test} from "bun:test";
import {buildingUpgradeSkirmish as run} from "../helpers/AresBuildingUpgradeSkirmish";
test("an actual queued incremental upgrade only installs over a compatible owned footprint, never standalone",()=>{
    const r=run();
    expect(r.initialAvailable).toBe(true);expect(r.initiallyScout).toBe(false);
    expect(r.preview).toEqual([true]);expect(r.placementChecks).toEqual([true,false,false]);
    expect(r.wrong1).toBe(false);expect(r.wrong2).toBe(false);expect(r.readyAfterInvalid).toBe(true);
    expect(r.installed).toBe(true);expect(r.paid).toBe(120);
    expect(r.slots).toEqual(["MODULE"]);expect(r.worldModule).toBe(0);expect(r.hostIdentity).toBe(true);
    expect(r.ownedCount).toBe(1);expect(r.unlocked).toBe(true);expect(r.unitDelivered).toBe(true);
    expect(r.advancedFirst).toBe(false);expect(r.basicFirst).toBe(true);
    expect(r.power).toEqual([150,0]);
});
test("two slots are occupied, costs remain exact, power combines, and selling the host removes the upgrade benefits",()=>{
    const r=run("capacity");
    expect(r.filled).toEqual(["MODULE","TOLL"]);expect(r.afterSecondCost).toBe(180);
    expect(r.canQueueAnother).toBe(false);expect(r.powerAfterSecond).toEqual([150,25]);
    expect(r.advancedSecond).toBe(true);expect(r.basicSecond).toBe(false);
    expect(r.hostGone).toBe(true);expect(r.afterSellPower).toEqual([0,0]);expect(r.afterSellCount).toBe(0);expect(r.scoutAfterSell).toBe(false);
});
test("positive BuildLimit counts a physical installed upgrade even when another compatible core exists",()=>{
    const r=run("limit");
    expect(r.ownedCount).toBe(1);expect(r.canQueueAnother).toBe(false);expect(r.queuedAgain).toBe(false);
});
test("a captured host carries installed slots, prerequisites, count and power to its new player",()=>{
    const r=run("capture");
    expect(r.owner).toBe("Amber");expect(r.afterSlots).toEqual(["MODULE"]);
    expect(r.blueUnlocked).toBe(false);expect(r.amberUnlocked).toBe(true);
    expect([r.blueCount,r.amberCount]).toEqual([0,1]);expect(r.bluePower).toEqual([0,0]);expect(r.amberPower).toEqual([250,0]);
});
test("unsupported multi-slot powers levels cannot be purchased as ordinary standalone structures",()=>{
    expect(run("unsupported")).toEqual({initialAvailable:false,queued:false});
});

test("independent upgrade cash intervals and negative startup flow through the parent, including a coincident payout",()=>{
    const r=run("cash");
    expect(r.startupFee).toBe(20);
    expect(r.final-r.afterToll).toBe(115);
    const after=r.incomeEvents.filter(e=>e.tick>=r.startTick);
    expect(after.filter(e=>e.amount===10).slice(0,3).map(e=>e.tick)).toEqual([165,175,185]);
    expect(after.filter(e=>e.amount===5).slice(0,2).map(e=>e.tick)).toEqual([177,194]);
    expect(after.some(e=>e.amount===15&&e.tick===245)).toBe(true);
});
test("two actual installed upgrades survive a fresh replay and strict snapshot restore, with displaced timers and power ledger",()=>{
    const r=run("restore");
    expect(r.originalTrace).toEqual(r.restoredTrace);
    expect(r.originalSlotState).toEqual(r.restoredSlotState);
    expect(r.restoredSlotState.slots.map(s=>[s.name,s.paidPrice])).toEqual([["MODULE",120],["TOLL",60]]);
    expect(r.restoredTrace.every(t=>JSON.stringify(t.power)==="[150,25]")).toBe(true);
});

test("capturing a two-upgrade cash source transfers both prerequisites, power and a restarted upgrade fee/payout schedule",()=>{
    const r=run("captureCash");
    expect(r.capturedAmber).toBe(r.oldAmber-20);
    expect(r.afterAmber-r.capturedAmber).toBe(40);
    expect(r.afterBlue).toBe(r.oldBlue);
    expect(r.amberPower).toEqual([250,25]);expect(r.bluePower).toEqual([0,0]);
    expect(r.amberAdvanced).toBe(true);expect(r.blueAdvanced).toBe(false);
    expect(r.incomeEvents.filter(e=>e.owner==="Amber").map(e=>e.amount)).toEqual([-20,10,5,10,10,5]);
});
