import {test,expect} from "bun:test";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {PointerType} from "@/engine/type/PointerType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {runTechAircraftHeal,type TechAircraftHealCase} from "../helpers/NpatchTechAircraftHeal";
export const techHealCases:TechAircraftHealCase[]=["ordinary","cap","stock","unowned","no-grant","zero-amount","fractional-frames","no-frames","no-amount","multi"];
for(const mode of techHealCases)test("B32 captured machine shop aircraft "+mode,()=>{
    const r=runTechAircraftHeal(mode),initial=mode==="cap"?195:100;
    expect(r.origin).toMatchObject({country:"Civilian",neutral:true,passive:true,techLevel:-1,grant:mode!=="no-grant",unitRepair:false,garrison:false});
    expect(r.actualAircraft).toBe(true);expect(r.missileFlag).toBe(true);expect(r.missileTrait).toBe(true);expect(r.allIndependent).toBe(true);
    expect(r.type).toEqual([ObjectType.Aircraft,ObjectType.Aircraft,ObjectType.Vehicle,ObjectType.Aircraft]);
    expect(r.before.hp).toEqual([initial,100,100,100]);expect(r.before.zones[0]).toBe(ZoneType.Air);
    expect(r.before.airY).toBe(256);expect(r.pointer).toBe(PointerType.Occupy);
    expect(r.trace.every(t=>t.credits.every(c=>c===1000)&&t.alive.every(Boolean)&&t.hp.slice(1).every(h=>h===100))).toBe(true);
    if(mode==="unowned"){
        expect(r.captured).toEqual([]);expect(r.destroyed).toEqual([]);expect(r.orders).toEqual([]);expect(r.engConsumed).toBe(false);
        expect(r.after.owner).toBe("@@NEUTRAL@@");expect(r.after.sourceAlive).toBe(true);
    }else{
        expect(r.orders).toEqual([{type:OrderType.Capture,id:r.ids.shop}]);
        expect(r.captured).toEqual([{tick:50,old:"@@NEUTRAL@@",now:"Blue",id:r.ids.shop}]);
        expect(r.engConsumed).toBe(true);expect(r.capture.owner).toBe("Blue");expect(r.capture.tick).toBe(51);
        expect(r.capture.zones[0]).toBe(ZoneType.Air);expect(r.capture.hp).toEqual([initial,100,100,100]);
        expect(r.during.grants).toBe(mode==="multi"?2:mode==="no-grant"?0:1);
        expect(r.destroyed).toEqual([{tick:83,id:r.ids.shop}]);expect(r.shots).toEqual([83]);
        expect(r.loss.sourceAlive).toBe(false);expect(r.loss.tick).toBe(84);
        expect(r.after.hp).toEqual(r.loss.hp);
    }
    const positive=mode==="ordinary"||mode==="cap",expected=mode==="cap"?200:positive?128:100;
    const pulses=mode==="cap"?[[56,200]]:positive?[[56,107],[63,114],[70,121],[77,128]]:[];
    expect(r.health.map(e=>[e.tick,e.hp])).toEqual(pulses);
    expect(r.health.every(e=>e.id===r.ids.air&&e.owner==="Blue"&&e.shopOwner==="Blue"&&e.shopAlive&&e.zone===ZoneType.Air)).toBe(true);
    expect(r.during.hp).toEqual([expected,100,100,100]);expect(r.after.hp).toEqual([expected,100,100,100]);
    expect(r.trace).toEqual(runTechAircraftHeal(mode).trace);
},30000);

test("B32 captured fixture preserves existing strict ownership rejection before and after provider loss",()=>{
    const r=runTechAircraftHeal("ordinary",true);
    // Neither active nor settled captures in this particular fixture become
    // newly restorable; the consumed engineer ownership row stays unresolved.
    expect(r.checkpoints).toEqual([
        {stage:"in-flight active grant",tick:57,accepted:false,restoreStage:"world",error:"Cannot restore world state: object 4 ownership is unresolved",unchanged:true},
        {stage:"settled after provider loss",tick:119,accepted:false,restoreStage:"world",error:"Cannot restore world state: object 4 ownership is unresolved",unchanged:true},
    ]);
},30000);
