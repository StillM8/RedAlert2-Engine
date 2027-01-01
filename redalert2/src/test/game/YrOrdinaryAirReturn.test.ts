import {test,expect} from "bun:test";
import {EngineType} from "@/engine/EngineType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {playAirReturn,playInitiallyUncachedAirReturn,replayAirReturn,type AirReturnCase} from "../helpers/YrOrdinaryAirReturn";
const cases:[string,AirReturnCase,"home"|"far"|"near"][]=[
 ["selected near primary",{},"near"],["selected four free slots",{fourDocks:true},"near"],["busy four-slot primary",{fourDocks:true,busy:true},"far"],["invalid powered-off nearer primary",{invalidNear:true},"far"],["cached home",{homeSurvives:true},"home"],
 ["far primary",{primaryFar:true},"far"],["explicit far user Dock",{explicitFar:true},"far"],
 ["busy near actual second paid wing",{busy:true},"far"],["symmetric near tie",{tie:true},"far"],
 ["unmounted",{profile:null},"far"],["RA2",{profile:{id:"ra2",engine:EngineType.RedAlert2,activeEngine:EngineType.RedAlert2}},"far"],
 ["named mod",{profile:{id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge,activeMod:"mental-omega"}},"far"],
 ["NPatch",{npatch:"extended-169"},"far"],["Phobos",{phobos:"0.4.0.2"},"far"],
];
for(const [label,c,expected] of cases)test(label+" actual paid airborne fighter recovery and independent viewer",()=>{
 const r=playAirReturn(c),a=r.bought.actors[0],chosen=r.assigned[expected];
 expect(r.births[0]).toMatchObject({id:a.id,paid:true,price:400,hp:100});
 expect(r.bought.bank).toEqual([600,1000]);expect(a.dock).toBe(r.bought.home.id);
 expect(r.shot.actors[0].ammo).toBe(2);expect(r.impacts[0]).toMatchObject({actor:a.id,hpBefore:2000,hpAfter:1975});
 expect(r.before.actors[0]).toMatchObject({zone:ZoneType.Air,dock:null,reserved:null,preferred:r.before.home.id,hp:100,ammo:2});
 expect(r.before.primary).toBe(c.primaryFar?r.before.far.id:r.before.near.id);
 if(c.homeSurvives){expect(r.loss.home.destroyed).toBe(false);}
 else{
  expect(r.loss.home).toMatchObject({destroyed:true,spawned:false,hp:0});
  expect(r.loss.actors[0]).toMatchObject({zone:ZoneType.Air,dock:null,reserved:null,preferred:null,hp:100,ammo:2});
  expect(r.impacts[1]).toMatchObject({target:r.loss.home.id,appliedDamage:500,hpBefore:400,hpAfter:0});
  expect(r.loss.far).toMatchObject({owner:"Blue",spawned:true,ready:1,powered:true,free:c.fourDocks?4:1});
  expect(r.loss.near).toMatchObject({owner:"Blue",spawned:true,ready:1,powered:!c.invalidNear,free:(c.fourDocks?4:1)-(c.busy?1:0)});
 }
 if(!c.primaryFar&&!c.homeSurvives&&!c.explicitFar&&!c.busy&&!c.tie){
  const pos=r.assigned.actors[0].position!,dist=(p:number[])=>Math.hypot(pos[0]-p[0],pos[1]-p[1]);
  expect(dist(r.assigned.near.position!)+256).toBeLessThan(dist(r.assigned.far.position!));
 }
 expect(r.assigned.actors[0].preferred).toBe(chosen.id);
 expect(r.landed.actors[0]).toMatchObject({id:a.id,hp:100,ammo:2,zone:ZoneType.Ground,dock:chosen.id,reserved:null,idle:true});
 expect(r.rearmed.actors[0]).toMatchObject({id:a.id,hp:100,ammo:3,zone:ZoneType.Ground,dock:chosen.id,reserved:null,idle:true});
 expect(r.rearmed.bank).toEqual([c.busy?200:600,1000]);
 expect(r.subsequentFlight.actors[0]).toMatchObject({id:a.id,hp:100,ammo:3,zone:ZoneType.Air,dock:null,reserved:null,preferred:chosen.id});
 expect(r.subsequentLand.actors[0]).toMatchObject({id:a.id,hp:100,ammo:3,zone:ZoneType.Ground,dock:chosen.id,reserved:null,preferred:chosen.id});
 expect(r.subsequentLand.bank).toEqual(r.rearmed.bank);
 expect(replayAirReturn(c,r.serial)).toEqual(r.rows);
},60000);

test("actual sole home destruction preserves no-airport crash and replay",()=>{
 const c={noAlternate:true},r=playAirReturn(c);
 expect(r.births[0]).toMatchObject({paid:true,price:400,hp:100});
 expect(r.loss.home).toMatchObject({hp:0,destroyed:true,spawned:false});
 expect(r.loss.actors[0]).toMatchObject({zone:ZoneType.Air,preferred:null,dock:null,reserved:null,crashing:false});
 expect(r.crash!.actors[0]).toMatchObject({zone:ZoneType.Air,preferred:null,dock:null,reserved:null,crashing:true});
 expect(r.destroyed!.actors).toEqual([]);expect(r.destroyed!.bank).toEqual([600,1000]);
 expect(replayAirReturn(c,r.serial)).toEqual(r.rows);
},60000);
test("actual initially unassigned map aircraft with three pads retains legacy route and replay",()=>{
 const r=playInitiallyUncachedAirReturn(),c={initialAbsent:true};
 expect(r.spawned.actors[0]).toMatchObject({zone:ZoneType.Ground,preferred:null,dock:null,reserved:null});
 expect(r.flight.actors[0]).toMatchObject({zone:ZoneType.Air,preferred:null,dock:null,reserved:null});
 expect(r.flight.primary).toBe(r.flight.near!.id);
 expect([r.flight.home,r.flight.far,r.flight.near].every(p=>p?.free===1)).toBe(true);
 expect(r.assigned.actors[0].reserved).toBe(r.assigned.home!.id);
 expect(r.landed.actors[0]).toMatchObject({zone:ZoneType.Ground,dock:r.landed.home!.id,preferred:r.landed.home!.id});
 expect(r.landed.bank).toEqual([1000,1000]);expect(replayAirReturn(c,r.serial)).toEqual(r.rows);
},60000);
