import {expect,test} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {GattlingTrait} from "@/game/gameobject/trait/GattlingTrait";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import {art,rules,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "@/test/helpers/AuthoredNpatchSkirmish";

// Evidence-only follow-on: actual rank earned during a staged engagement,
// and ordinary building opportunity fire. No injected rank, counter, task,
// weapon, damage or presentation state. Existing scoped F06 tests unchanged.
const staged=(cyclic:boolean)=>`IsGattling=yes
IsCyclicGattling=${cyclic?"yes":"no"}
WeaponCount=6
WeaponStages=3
Stage1=16
Stage2=40
Stage3=66
EliteStage1=10
EliteStage2=24
EliteStage3=45
RateUp=1
RateDown=4
${Array.from({length:6},(_,i)=>{const n="F06Stage"+(Math.floor(i/2)+1)+(i%2?"Air":"Ground");return `Weapon${i+1}=${n}\nEliteWeapon${i+1}=Elite${n}`;}).join("\n")}`;
const weapons=Array.from({length:6},(_,i)=>{
 const stage=Math.floor(i/2)+1;
 return [false,true].map(elite=>`[${elite?"Elite":""}F06Stage${stage}${i%2?"Air":"Ground"}]
Damage=${stage+(elite?3:0)}
ROF=4
Range=9
Speed=100
Projectile=${i%2?"F06AIR":"F06GROUND"}
Warhead=DAMAGE`).join("\n");
}).join("\n");
const base=`[General]
VeteranRatio=1
[DEPOT]
Strength=10000
Sight=12
CanPassiveAquire=no
CanRetaliate=no
[F06GROUND]
Inviso=yes
AG=yes
AA=no
[F06AIR]
Inviso=yes
AG=no
AA=yes
${weapons}
[Clear]
Track=100%
Wheel=100%`;
const mapHeader=`[Basic]
Name=Authored cyclic staged evidence
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=30026`;
const frame=(g:any,source:any,trait:GattlingTrait)=>({tick:g.currentTick,stage:trait.getStage(),counter:trait.getCounter(),rank:source.veteranLevel,
 primary:source.primaryWeapon?.name??null,secondary:source.secondaryWeapon?.name??null});
function waited(step:()=>void,until:()=>boolean,label:string,max=800){for(let i=0;i<max&&!until();i++)step();if(!until())throw Error("Actual F06 wait limit: "+label);}
function names(stage:number,rank:number){const name=(rank===2?"Elite":"")+"F06Stage"+(stage+1);return [name+"Ground",name+"Air"];}
function rankRun(edition:NpatchEdition,cyclic:boolean){
 const cfg=rules.clone().mergeWith(new IniFile(`${base}
[VAN]
Strength=200
Armor=steel
Cost=120
ROT=15
Turret=yes
Sight=15
Trainable=yes
CanPassiveAquire=no
CanRetaliate=no
${staged(cyclic)}
[BuildingTypes]
1=F06WEAK
2=F06HOLD
[F06WEAK]
Strength=22
Armor=steel
Cost=500
Owner=Indigo,Ochre
CanPassiveAquire=no
CanRetaliate=no
[F06HOLD]
Strength=10000
Armor=steel
Cost=500
Owner=Indigo,Ochre
CanPassiveAquire=no
CanRetaliate=no`));
 const graphics=art.clone().mergeWith(new IniFile("[F06WEAK]\nFoundation=1x1\n[F06HOLD]\nFoundation=1x1"));
 const map=new MapFile().fromString(`${mapHeader}
[Structures]
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,F06WEAK,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
3=Amber,F06HOLD,256,27,24,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,22,22,0,Guard,None,0,0,0,0,0`);
 const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
 const source=(game.world.getAllObjects() as any[]).find(o=>o.name==="VAN"&&o.owner===local&&o.tile.rx===22&&o.tile.ry===22);
 const first=(game.world.getAllObjects() as any[]).find(o=>o.name==="F06WEAK"),second=(game.world.getAllObjects() as any[]).find(o=>o.name==="F06HOLD");
 if(!source||!first||!second)throw Error("Missing actual F06 actors");
 const trait=source.traits.find(GattlingTrait) as GattlingTrait;
 const history:ReturnType<typeof frame>[]=[],promotions:ReturnType<typeof frame>[]=[],deaths:{tick:number;id:number;source:number|null}[]=[];
 const shots:{tick:number;weapon:string;rank:number;stage:number}[]=[];
 const off=[game.events.subscribe(EventType.UnitPromote,(e:any)=>{if(e.target===source)promotions.push(frame(game,source,trait));}),
  game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===source)shots.push({tick:game.currentTick,weapon:e.weapon.name,rank:source.veteranLevel,stage:trait.getStage()});}),
  game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===first||e.target===second)deaths.push({tick:game.currentTick,id:e.target.id,source:e.attackerInfo?.obj?.id??null});})];
 const step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());history.push(frame(game,source,trait));};
 try{
  expect(trait).toBeDefined();expect(source.owner).toBe(local);expect(first.owner.name).toBe("Amber");expect(second.owner.name).toBe("Amber");
  expect(source.veteranTrait.captureState()).toEqual({level:0,xp:0});expect(frame(game,source,trait)).toMatchObject({stage:0,counter:0,rank:0,primary:"F06Stage1Ground",secondary:"F06Stage1Air"});
  expect(first.healthTrait.getHitPoints()).toBe(22);expect(second.healthTrait.getHitPoints()).toBe(10000);
  actions.orderUnits([source.id],OrderType.Attack,first.id);waited(step,()=>first.isDestroyed&&promotions.length>0,"natural first kill and promotion");
  const earned=promotions[0];expect(promotions).toHaveLength(1);expect(deaths).toEqual([{tick:deaths[0].tick,id:first.id,source:source.id}]);
  expect(earned.rank).toBe(2);expect(earned.stage).toBeGreaterThan(0);expect(earned.counter).toBeGreaterThan(0);
  expect([earned.primary,earned.secondary]).toEqual(names(earned.stage,2));expect(shots.some(x=>x.rank===0&&x.stage>0)).toBe(true);
  expect(source.veteranTrait.captureState()).toEqual({level:2,xp:258});
  const start=history.length,shotStart=shots.length;actions.orderUnits([source.id],OrderType.Attack,second.id);
  waited(step,()=>second.healthTrait.getHitPoints()<10000,"fresh actual elite attack");for(let i=0;i<180;i++)step();
  const observed=history.slice(start),eliteShots=shots.slice(shotStart);expect(eliteShots.length).toBeGreaterThan(4);expect(eliteShots.every(s=>s.rank===2&&s.weapon===names(s.stage,2)[0])).toBe(true);
  expect(observed.every(s=>s.rank===2&&[s.primary,s.secondary].every((n,i)=>n===names(s.stage,2)[i]))).toBe(true);
  const firstHigh=observed.findIndex(s=>s.stage===2);expect(firstHigh).toBeGreaterThanOrEqual(0);
  const afterHigh=observed.slice(firstHigh+1);
  if(edition==="extended-169"&&cyclic){expect(afterHigh.some(s=>s.stage===0&&s.counter===0)).toBe(true);const hi=eliteShots.findIndex(s=>s.stage===2);expect(hi).toBeGreaterThanOrEqual(0);expect(eliteShots.slice(hi+1).some(s=>s.stage===0)).toBe(true);}
  else expect(afterHigh.every(s=>s.stage===2)).toBe(true);
  const hp=second.healthTrait.getHitPoints(),count=shots.length;actions.orderUnits([source.id],OrderType.Stop);for(let i=0;i<100;i++)step();
  expect(second.healthTrait.getHitPoints()).toBe(hp);expect(shots).toHaveLength(count);expect(frame(game,source,trait)).toMatchObject({rank:2,stage:0,counter:0,primary:"EliteF06Stage1Ground",secondary:"EliteF06Stage1Air"});
  return {edition,cyclic,actor:source.id,promotion:earned,first:deaths[0],shots:eliteShots,stopped:frame(game,source,trait)};
 }finally{off.forEach(f=>f());turns.dispose();game.dispose();}
}
function passiveRun(edition:NpatchEdition,cyclic:boolean){
 const cfg=rules.clone().mergeWith(new IniFile(`${base}
[General]
BuildupTime=.03
RefundPercent=50%
[BuildingTypes]
1=F06TOWER
[F06TOWER]
Strength=500
Armor=steel
Cost=200
Soylent=100
Owner=Indigo,Ochre
Sight=14
GuardRange=12
Turret=yes
CanPassiveAquire=yes
CanRetaliate=no
${staged(cyclic)}
[VehicleTypes]
1=F06DUMMY
[F06DUMMY]
Strength=10000
Armor=steel
Speed=6
Owner=Indigo,Ochre
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
ThreatPosed=100
CanPassiveAquire=no
CanRetaliate=no`));
 const graphics=art.clone().mergeWith(new IniFile("[F06TOWER]\nFoundation=1x1\n[F06DUMMY]\nVoxel=yes"));
 const map=new MapFile().fromString(`${mapHeader}
[Structures]
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Blue,F06TOWER,256,22,22,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Amber,F06DUMMY,256,26,23,0,Guard,None,0,0,0,0,0`);
 const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
 const host=(game.world.getAllObjects() as any[]).find(o=>o.name==="F06TOWER"),target=(game.world.getAllObjects() as any[]).find(o=>o.name==="F06DUMMY");
 if(!host||!target)throw Error("Missing actual F06 passive actors");
 const trait=host.traits.find(GattlingTrait) as GattlingTrait,history:ReturnType<typeof frame>[]=[],shots:{tick:number;weapon:string;stage:number}[]=[];
 const off=game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===host)shots.push({tick:game.currentTick,weapon:e.weapon.name,stage:trait.getStage()});});
 const step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());history.push(frame(game,host,trait));};
 try{
  expect(trait).toBeDefined();expect(host.owner).toBe(local);expect(target.owner.name).toBe("Amber");expect(target.healthTrait.getHitPoints()).toBe(10000);
  waited(step,()=>target.healthTrait.getHitPoints()<10000,"actual passive defensive fire");for(let i=0;i<210;i++)step();
  expect(shots.length).toBeGreaterThan(10);const hi=shots.findIndex(s=>s.stage===2);expect(hi).toBeGreaterThanOrEqual(0);
  expect(shots.every(s=>s.weapon===names(s.stage,0)[0])).toBe(true);
  const high=history.findIndex(s=>s.stage===2);expect(high).toBeGreaterThan(-1);
  if(edition==="extended-169"&&cyclic){expect(history.slice(high+1).some(s=>s.stage===0&&s.counter===0)).toBe(true);expect(shots.slice(hi+1).some(s=>s.stage===0)).toBe(true);}
  else expect(history.slice(high+1).every(s=>s.stage===2)).toBe(true);
  const money=local.credits;actions.sellBuilding(host.id);waited(step,()=>!host.isSpawned,"actual owner sale");const count=shots.length,hp=target.healthTrait.getHitPoints();for(let i=0;i<50;i++)step();
  expect(shots).toHaveLength(count);expect(target.healthTrait.getHitPoints()).toBe(hp);expect(local.credits).toBe(money+100);
  return {edition,cyclic,host:host.id,target:target.id,shots,closed:!host.isSpawned};
 }finally{off();turns.dispose();game.dispose();}
}
test("F06 actual ordinary kill promotes a running turret and the next ordered target sees elite cycle without stale normal pair",()=>{
 const a=rankRun("extended-169",true);console.log("NPATCH_F06_PROMOTION "+JSON.stringify(a));
});
test("F06 stock and explicit-off genuine promotion keep their noncycling stage clamp",()=>{
 rankRun("none",true);rankRun("extended-169",false);
});
test("F06 ordinary living building passively cycles its registered weapons, then actual owner sale ends fire",()=>{
 const a=passiveRun("extended-169",true);console.log("NPATCH_F06_PASSIVE "+JSON.stringify(a));
});
test("F06 stock and explicit off genuine passive cannon retain normal stage clamp",()=>{
 passiveRun("none",true);passiveRun("extended-169",false);
});
