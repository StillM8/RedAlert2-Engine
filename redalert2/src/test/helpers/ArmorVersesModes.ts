import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type { PhobosEdition } from "@/extensions/phobos/MissionVariables";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

export type Mode="force"|"retaliate"|"passive";
export interface ArmorVersesConfig {edition?:NpatchEdition;mode:Mode;percent:number;custom?:"yes"|"no";flagsFirst?:boolean;namedOmitted?:boolean;armorDefault?:"steel"|"2%";flagLines?:string;phobosEdition?:PhobosEdition}
export function runArmorVersesModes({edition="extended-169",mode,percent,custom,flagsFirst=false,namedOmitted=false,armorDefault="steel",flagLines,phobosEdition="none"}:ArmorVersesConfig){
 const armor=custom?"magic":"steel";
 const array=Array(11).fill("100%");if(!custom)array[7]=percent+"%";
 // Independent custom modifiers intentionally author identical keys in two orders.
 const numeric=custom&&!namedOmitted?"Versus.magic="+percent+"%":"";
 const flags=custom?(flagLines??["ForceFire","Retaliate","PassiveAcquire"].map(f=>"Versus.magic."+f+"="+custom).join("\n")):"";
 const authored=flagsFirst?flags+"\n"+numeric:numeric+"\n"+flags;
 const cfg=rules.clone(),graphics=art.clone();
 cfg.mergeWith(new IniFile(`[General]
NormalTargetingDelay=1
GuardAreaTargetingDelay=1
[DEPOT]
Armor=concrete
Strength=4000
[ArmorTypes]
${custom?"magic="+armorDefault:""}
[VehicleTypes]
1=PROBE
2=MARKER
[PROBE]
Strength=500
Armor=steel
Owner=Indigo,Ochre
Sight=10
Speed=6
ROT=15
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Primary=Measure
ThreatPosed=20
CanPassiveAquire=${mode==="passive"?"yes":"no"}
CanRetaliate=${mode==="retaliate"?"yes":"no"}
[MARKER]
Strength=500
Armor=${armor}
Owner=Indigo,Ochre
Sight=10
Speed=6
ROT=15
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Primary=Signal
ThreatPosed=20
CanPassiveAquire=no
CanRetaliate=no
[Measure]
Damage=100
Range=6
ROF=1000
FireOnce=yes
Speed=100
Projectile=Instant
Warhead=MeasureWH
[Signal]
Damage=20
Range=6
ROF=1000
FireOnce=yes
Speed=100
Projectile=Instant
Warhead=SignalWH
[Instant]
Inviso=yes
AG=yes
AA=no
[Warheads]
1=MeasureWH
2=SignalWH
[MeasureWH]
Verses=${array.join(",")}
PreventScatter=yes
${authored}
[SignalWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
PreventScatter=yes
[Clear]
Track=100%
Wheel=100%`));
 // Depot concrete isn't a candidate for this particular authored probe.
 cfg.getSection("MeasureWH")!.set("Verses",array.map((v,i)=>i===8?"0%":v).join(","));
 graphics.mergeWith(new IniFile("[PROBE]\nVoxel=yes\n[MARKER]\nVoxel=yes"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored armor targeting gates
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
1=30026
[Structures]
0=Blue,DEPOT,256,18,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,PROBE,256,21,22,0,Guard,None,0,0,0,0,0,0
1=Amber,MARKER,256,24,22,0,Guard,None,0,0,0,0,0,0`);
 const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics,false,phobosEdition);
 const amber=game.getPlayerByName("Amber"),af=new ActionFactory(),aq=new ActionQueue();
 new ActionFactoryReg().register(af,game,amber.name);
 const at=new SoloPlayTurnManager(game,amber,aq,undefined,{recordActions(){}});at.init();
 const aa=new ActionsApi(game as any,af,aq,amber);
 const probe=local.getOwnedObjects().find(o=>o.name==="PROBE")!,target=amber.getOwnedObjects().find(o=>o.name==="MARKER")!;
 const shots:any[]=[],hits:any[]=[];
 game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===probe||e.gameObject===target)shots.push({id:e.gameObject.id,name:e.weapon.rules.name,tick:game.currentTick});});
 game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target===probe||e.target===target)hits.push({id:e.target.id,damage:e.damageHitPoints,tick:game.currentTick});});
 const cfgWarhead=probe.primaryWeapon!.warhead.rules;
 const observed={multiplier:cfgWarhead.verses.get(target.rules.armor),behavior:{...cfgWarhead.armorVersusBehavior.get(target.rules.armor)}};
 const before={probe:probe.healthTrait.getHitPoints(),target:target.healthTrait.getHitPoints()};
 let active=turns;
 const trace:number[]=[];
 const step=(n=1)=>{for(let i=0;i<n;i++){active.doGameTurn(game.currentTick*active.getTurnMillis());if(custom)trace.push(game.getHash());}};
 try{
    if(mode!=="passive")step(5);
    if(mode==="force")actions.orderUnits([probe.id],OrderType.ForceAttack,target.id);
    if(mode==="retaliate"){active=at;aa.orderUnits([target.id],OrderType.Attack,probe.id);}
    step(100);
    const after={probe:probe.healthTrait.getHitPoints(),target:target.healthTrait.getHitPoints(),tick:game.currentTick};
    return {edition,phobosEdition,mode,percent,custom:custom??null,flagsFirst,namedOmitted,armorDefault,flagLines:flagLines??null,ids:{probe:probe.id,target:target.id},
        observed,before,after,shots,hits,hash:game.getHash(),trace};
 }finally{at.dispose();turns.dispose();game.dispose();}
}
