import { expect, test } from "bun:test";
import { AmmoTrait } from "@/game/gameobject/trait/AmmoTrait";
import { DockableTrait } from "@/game/gameobject/trait/DockableTrait";
import { DockTrait } from "@/game/gameobject/trait/DockTrait";
import { UnitReloadTrait } from "@/game/gameobject/trait/UnitReloadTrait";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { GameSpeed } from "@/game/GameSpeed";

const minute = 60 * GameSpeed.BASE_TICKS_PER_SECOND;
function setup() {
    const building: any = { name: "Airport", owner: {}, warpedOutTrait: { isActive: () => false } };
    const air = (id: number, ticks?: number): any => {
        const link = new DockableTrait();
        return { id, name: "Fighter", owner: building.owner, isAircraft: () => true, zone: ZoneType.Ground,
            rules: { manualReload: true, aresUnit: { reload: { rate: ticks === undefined ? undefined : ticks / minute, reloadAmount: 4, emptyReloadAmount: 9 } } },
            ammoTrait: new AmmoTrait(10, 0), traits: { find: () => link, get: () => link }, link };
    };
    const dock = building.dockTrait = new DockTrait(building, { getByMapCoords: () => undefined }, 3, []);
    const reload = building.unitReloadTrait = new UnitReloadTrait();
    const a = air(10, 3), b = air(11);
    const world = { rules: { general: { repair: { reloadRate: 5 / minute } } } };
    const tick = (n = 1) => { for (let i = 0; i < n; i++) reload[NotifyTick.onTick](building, world); };
    return { a, b, dock, reload, tick };
}

test("each aircraft waits its full own or global interval from landing and gains only one round", () => {
    const { a,b,dock,tick }=setup(); dock.dockUnitAt(a, 0); tick(2);
    expect(a.ammoTrait.ammo).toBe(0); dock.dockUnitAt(b, 1); tick(1);
    expect([a.ammoTrait.ammo,b.ammoTrait.ammo]).toEqual([1,0]); tick(3);
    expect([a.ammoTrait.ammo,b.ammoTrait.ammo]).toEqual([2,0]); tick();
    expect([a.ammoTrait.ammo,b.ammoTrait.ammo]).toEqual([2,1]);
});
test("a departure and redock between two ticks starts a fresh reload", () => {
    const { a,dock,tick }=setup(); dock.dockUnitAt(a,0); tick(2);
    dock.undockUnit(a); dock.dockUnitAt(a,1); tick(2);
    expect(a.ammoTrait.ammo).toBe(0); tick(); expect(a.ammoTrait.ammo).toBe(1);
});
test("an airborne or full aircraft never banks partial reload time", () => {
    const { a,dock,tick }=setup(); dock.dockUnitAt(a,0); tick(2);
    a.zone=ZoneType.Air; tick(6); a.zone=ZoneType.Ground; tick(2);
    expect(a.ammoTrait.ammo).toBe(0); a.ammoTrait.ammo=10; tick(); a.ammoTrait.ammo=0;
    tick(2); expect(a.ammoTrait.ammo).toBe(0); tick(); expect(a.ammoTrait.ammo).toBe(1);
});
test("a restore rebinds actual docking and reservation links and continues the exact reload phase", () => {
    const source=setup(), target=setup();
    source.dock.dockUnitAt(source.a,0); source.dock.reserveDockAt(source.b,1); source.tick(2);
    const ctx={strict:true,resolveObjectById:(id:number)=>[target.a,target.b].find(u=>u.id===id)};
    target.dock.restoreState(JSON.parse(JSON.stringify(source.dock.captureState())),ctx);
    target.reload.restoreState(JSON.parse(JSON.stringify(source.reload.captureState())));
    expect(target.a.link.dock?.dockTrait).toBe(target.dock); expect(target.b.link.reservedDock?.dockTrait).toBe(target.dock);
    expect(target.dock.getHash()).toBe(source.dock.getHash()); expect(target.reload.getHash()).toBe(source.reload.getHash());
    source.tick(); target.tick(); expect(target.a.ammoTrait.ammo).toBe(1); expect(source.a.ammoTrait.ammo).toBe(1);
});
test("different same-type units in a slot and different reload phases have different hashes", () => {
    const x=setup(), y=setup(); x.dock.dockUnitAt(x.a,0); y.dock.dockUnitAt(y.b,0);
    expect(x.dock.getHash()).not.toBe(y.dock.getHash());
    y.dock.undockUnit(y.b); y.dock.dockUnitAt(y.a,0); x.tick(1); y.tick(2);
    expect(x.reload.getHash()).not.toBe(y.reload.getHash());
});

import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { createQualifiedWorld } from "@/test/helpers/DeterministicRestoreHarness";
import { NotifyOwnerChange } from "@/game/gameobject/trait/interface/NotifyOwnerChange";

test("capture detaches an aircraft from the old owner and does not bank its elapsed ticks", () => {
    const { a,dock,tick }=setup(); dock.dockUnitAt(a,0); tick(2);
    a.owner={}; a.link[NotifyOwnerChange.onChange](a);
    expect(dock.isDocked(a)).toBe(false);
    dock.dockUnitAt(a,0); tick(2); expect(a.ammoTrait.ammo).toBe(0);
});
test("invalid dock state or duplicate timers reject without mutating valid runtime state", () => {
    const x=setup(); x.dock.dockUnitAt(x.a,0); x.tick();
    const dock=x.dock.captureState(), timers=x.reload.captureState();
    const ctx={strict:true,resolveObjectById:(id:number)=>[x.a,x.b].find(u=>u.id===id)};
    expect(()=>x.dock.restoreState({...dock, reserved:[99,null,null]},ctx)).toThrow();
    expect(x.dock.captureState()).toEqual(dock); expect(x.a.link.dock?.dockTrait).toBe(x.dock);
    expect(()=>x.reload.restoreState({...timers, aircraft:[...timers.aircraft,...timers.aircraft]})).toThrow();
    expect(x.reload.captureState()).toEqual(timers);
});
test("production world checkpoint restores an independent pad and its aircraft mid-reload", () => {
    const make=()=>{
        const w=createQualifiedWorld({seed:47, objectCount:3});
        const [pad,plane,reserve]=w.actors as any[];
        pad.dockTrait=new DockTrait(pad,w.game.map.tiles,2,[]);
        pad.unitReloadTrait=new UnitReloadTrait(); pad.traits.add(pad.dockTrait); pad.traits.add(pad.unitReloadTrait);
        for(const unit of [plane,reserve]){
            unit.rules.manualReload=true; unit.zone=ZoneType.Ground; unit.isAircraft=()=>true;
            unit.traits.add(unit.dockableTrait=new DockableTrait());
            unit.traits.add(unit.ammoTrait=new AmmoTrait(8,1));
        }
        const tick=()=>pad.unitReloadTrait[NotifyTick.onTick](pad,{rules:{general:{repair:{reloadRate:3/minute}}}});
        return { w,pad,plane,reserve,tick };
    };
    const x=make(), y=make();
    x.pad.dockTrait.dockUnitAt(x.plane,0); x.pad.dockTrait.reserveDockAt(x.reserve,1);
    x.tick(); x.tick();
    const snapshot=JSON.parse(JSON.stringify(captureWorldState(x.w.game)));
    restoreWorldState(y.w.game,snapshot,{strict:true});
    expect(y.plane.dockableTrait.dock).toBe(y.pad);
    expect(y.reserve.dockableTrait.reservedDock).toBe(y.pad);
    for(let i=0;i<9;i++) {
        x.tick(); y.tick();
        expect(y.plane.ammoTrait.ammo).toBe(x.plane.ammoTrait.ammo);
        expect(y.pad.getHash()).toBe(x.pad.getHash());
    }
    expect(y.plane.ammoTrait.ammo).toBe(4);
});
