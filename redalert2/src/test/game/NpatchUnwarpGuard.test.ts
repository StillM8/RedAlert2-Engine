import {test,expect} from "bun:test";
import {runUnwarpGuard as run} from "../helpers/NpatchUnwarpGuard";
import {PointerType} from "@/engine/type/PointerType";
import {OrderType} from "@/game/order/OrderType";
for(const cfg of [{},{infantry:true},{allied:true},{selectClick:true}])test("#169 actual incomplete unwarp shows guard cursor "+JSON.stringify(cfg),()=>{
    const r=run(cfg);
    expect(r.friendly).toBe(true);expect(r.before.at).toEqual([23,22]);expect(r.before.active).toBe(true);expect(r.before.invulnerable).toBe(false);
    expect(r.teleports.length).toBeGreaterThanOrEqual(1);
    expect(r.pointer).toBe(PointerType.Guard);expect(r.accepted).toBe(true);expect(r.selectedAfter).toEqual([r.actorId]);
    expect(r.earlyOrders).toEqual([]);expect(r.earlyShots).toEqual([]);expect(r.rawShots).toEqual([]);
    expect(r.afterRaw.active).toBe(true);expect(r.afterRaw.hp).toBe(r.before.hp);
    expect(r.expired.active).toBe(false);expect(r.settledPointer).toBe(PointerType.Guard);
    expect(r.settledAccepted).toBe(true);expect(r.settledOrders).toEqual([OrderType.GuardArea]);
});
for(const cfg of [{stock:true},{enemy:true},{plainCtrl:true},{plainAlt:true},{minimap:true}])test("unrelated incomplete warp cursor control "+JSON.stringify(cfg),()=>{
    const r=run(cfg);expect(r.before.active).toBe(true);expect(r.pointer).not.toBe(PointerType.Guard);
    expect(r.earlyOrders).toEqual([]);expect(r.rawShots).toEqual([]);expect(r.afterRaw.hp).toBe(r.before.hp);
});
test("ordinary settled nonwarp Ctrl+Alt still sends guard area",()=>{
    const r=run({normal:true});expect(r.before.active).toBe(false);expect(r.pointer).toBe(PointerType.Guard);
    expect(r.earlyOrders).toEqual([OrderType.GuardArea]);expect(r.earlyShots).toEqual([]);
});

test("guard preview click during active arrival does not change any subsequent simulation state",()=>{
    const clicked=run(),untouched=run({noClick:true});
    expect(clicked.afterClick.hash).toBe(untouched.afterClick.hash);
    expect(clicked.afterRaw.hash).toBe(untouched.afterRaw.hash);
    expect(clicked.hashes).toEqual(untouched.hashes);
});
