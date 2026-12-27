import {expect,test} from "bun:test";
import {DockTrait} from "@/game/gameobject/trait/DockTrait";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {NotifySpawn} from "@/game/gameobject/trait/interface/NotifySpawn";
import {dockSaleSkirmish as run} from "../helpers/AresDockSaleSkirmish";
const sold={beforeDenied:true,afterAllowed:true,sold:true,refund:120,depotRemains:true,slotFreed:true,atRealDock:true};
const blocked={...sold,afterAllowed:false,sold:false,refund:0,slotFreed:false};
test("a 4×3 repair structure sells a vehicle at its actual dock through the ordinary sell cursor",()=>expect(run()).toEqual(sold));
test("a repair structure can refuse direct sales by rule",()=>expect(run("UnitSell=no","","",true)).toEqual(blocked));
test("an unsellable vehicle cannot be sold by a direct order even at a sale-enabled dock",()=>expect(run("UnitSell=yes","Unsellable=yes","",true)).toEqual(blocked));
test("the global default can block sales but an explicit per-unit opt-in wins",()=>{
    expect(run("UnitSell=yes","","UnitsUnsellable=yes",true)).toEqual(blocked);
    expect(run("UnitSell=yes","Unsellable=no","UnitsUnsellable=yes")).toEqual(sold);
});
test("an explicitly sale-enabled non-repair dock permits a normal sale",()=>expect(run("UnitRepair=no\nUnitSell=yes")).toEqual(sold));
test("a non-repair dock does not sell by default",()=>expect(run("UnitRepair=no","","",true)).toEqual(blocked));

test("a reservation, another unit's dock tile and a stale link are not occupied sale slots",()=>{
    const cells=[{rx:0},{rx:1}], link=new DockableTrait();
    const unit:any={name:"Service",tile:cells[0],rules:{unsellable:false}, traits:{find:()=>link,get:()=>link}};
    const building:any={rules:{unitSell:true},position:{getMapPosition:()=>({x:0,y:0})},warpedOutTrait:{isActive:()=>false}};
    const slots=building.dockTrait=new DockTrait(building,{getByMapCoords:x=>cells[x]},2,[{x:0,z:0},{x:256,z:0}]);
    slots[NotifySpawn.onSpawn]();
    slots.reserveDockAt(unit,0);expect(link.canSellAtDock(unit)).toBe(false);
    slots.unreserveDockAt(0); slots.dockUnitAt(unit,0); expect(link.canSellAtDock(unit)).toBe(true);
    unit.tile=cells[1];expect(link.canSellAtDock(unit)).toBe(false);
    slots.undockUnitAt(0);unit.tile=cells[0];link.dock=building;expect(link.canSellAtDock(unit)).toBe(false);
});
