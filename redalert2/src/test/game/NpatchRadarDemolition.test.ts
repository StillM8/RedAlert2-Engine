import {expect,test} from "bun:test";
import {runRadarDemolition} from "../helpers/NpatchRadarDemolition";
import {OrderType} from "@/game/order/OrderType";
import {PointerType} from "@/engine/type/PointerType";
for(const kind of ["ordinary","force","attack-move","mixed","mixed-reverse","friendly-force"] as const){
 test("#169 minimap prevents demolition order with "+kind,()=>{
    const r=runRadarDemolition("extended-169",kind);console.log("radar",JSON.stringify(r));
    expect(r.pointer).toBe(PointerType.Mini);expect(r.executed).toBe(false);expect(r.orders).toEqual([]);expect(r.pans).toEqual([{x:25,y:22}]);
    expect(r.begun.actorTask).toBe(null);expect(r.after.destroyed).toBe(false);expect(r.after.hp).toBe(r.before.hp);
    expect(r.after.charges).toEqual([]);expect(r.after.events).toEqual([]);expect(r.after.shots).toEqual([]);
 });
}
test("stock radar and #169 battlefield legacy action still perform the actual demolition lifecycle",()=>{
 for(const [edition,kind] of [["none","ordinary"],["none","force"],["none","attack-move"],["extended-169","battlefield"]] as const){
    const r=runRadarDemolition(edition,kind);console.log("unchanged-control",JSON.stringify(r));
    expect(r.pointer).toBe(PointerType.C4);expect(r.executed).toBe(true);expect(r.pans).toEqual([]);
    expect(r.orders[0].type).toBe(kind==="force"?OrderType.ForceAttack:kind==="attack-move"?OrderType.AttackMove:OrderType.Attack);
    expect(r.begun.actorTask).toBe("PlantC4Task");expect(r.after.destroyed).toBe(true);
    expect(r.after.charges.length).toBeGreaterThan(0);expect(r.after.events.filter(x=>x.kind==="destroy")).toHaveLength(1);
 }
});
test("#169 minimap still accepts ordinary gun against building, legacy unit gun against infantry and empty tile movement",()=>{
 for(const kind of ["gun","unit","move"] as const){
    const r=runRadarDemolition("extended-169",kind);console.log("unchanged-control",JSON.stringify(r));
    expect(r.executed).toBe(true);expect(r.pans).toEqual([]);expect(r.orders[0].type).toBe(kind==="move"?OrderType.Move:OrderType.Attack);
    expect(r.after.destroyed).toBe(false);expect(r.after.charges).toEqual([]);
    if(kind==="gun")expect(r.after.hp).toBeLessThan(r.before.hp);
    else if(kind==="unit")expect(r.after.unitHp).toBeLessThan(r.before.unitHp);
    else expect(r.after.actorAt).toEqual([22,20]);
 }
});
test("#169 radar preserves explicit valid non-demolition force-move, occupy and repair with an actual legacy actor",()=>{
 for(const kind of ["force-move","friendly-occupy","neutral-occupy","friendly-repair"] as const){
   const r=runRadarDemolition("extended-169",kind);console.log("non-demolition",JSON.stringify(r));
   expect(r.executed).toBe(true);expect(r.pans).toEqual([]);
   expect(r.orders[0].type).toBe(kind==="force-move"?OrderType.ForceMove:kind==="friendly-repair"?OrderType.Repair:OrderType.Occupy);
   expect(r.after.destroyed).toBe(false);expect(r.after.charges).toEqual([]);
   if(kind==="friendly-occupy"||kind==="neutral-occupy")expect(r.after.cargo).toEqual([r.ids.actor]);
   if(kind==="friendly-repair")expect(r.after.hp).toBe(1000);
 }
});
