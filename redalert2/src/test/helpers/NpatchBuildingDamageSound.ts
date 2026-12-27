import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {HealthLevel} from "@/game/gameobject/unit/HealthLevel";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {SoundHandler} from "@/gui/screen/game/SoundHandler";
import {WorldSound} from "@/engine/sound/WorldSound";
import {SoundKey} from "@/engine/sound/SoundKey";
import {ChannelType} from "@/engine/sound/ChannelType";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

export function runBuildingDamageSound(edition:NpatchEdition="extended-169",kind:"building"|"wall"|"unit"="building",direct:false|true|"yellow"=false){
 const shooters=[["HEAVY",75],["LIGHT",2],["RED",45],["CROSS",120],["LETHAL",150],["REDLIGHT",4],["DIP",80]] as const;
 const cfg=rules.clone().mergeWith(new IniFile(`[General]
RepairRate=0.05
RepairStep=4
RepairPercent=0
[AudioVisual]
ConditionYellow=0.5
ConditionRed=0.2
[DEPOT]
Strength=150
Armor=steel
Cost=150
Wall=${kind==="wall"?"yes":"no"}
Repairable=yes
ClickRepairable=yes
CanPassiveAquire=no
CanRetaliate=no
[VAN]
Strength=150
Armor=steel
CanPassiveAquire=no
CanRetaliate=no
[VehicleTypes]
${shooters.map(([n],i)=>`${i+1}=${n}`).join("\n")}
${shooters.map(([n,d])=>`[${n}]
Strength=150
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=15
Turret=yes
Sight=12
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
MovementZone=Normal
SpeedType=Track
Primary=${n}Shot
CanPassiveAquire=no
CanRetaliate=no
[${n}Shot]
Range=12
ROF=8
Damage=${d}
Speed=100
Projectile=BenchInstant
Warhead=DAMAGE`).join("\n")}
[BenchInstant]
Inviso=yes
AG=yes
[DAMAGE]
Wall=yes
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[Clear]
Track=100%
Wheel=100%`));
 const graphics=art.clone().mergeWith(new IniFile(shooters.map(([n])=>`[${n}]\nVoxel=yes`).join("\n")));
 const map=new MapFile().fromString(`[Basic]
Name=Authored building damage threshold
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
1=27024
[Structures]
0=Blue,DEPOT,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,29,25,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,24,23,0,Guard,None,0,0,0,0,0,0
${shooters.map(([n],i)=>`${i+1}=Amber,${n},256,${27+Math.floor(i/5)},${22+i%5},0,Guard,None,0,0,0,0,0,0`).join("\n")}`);
 const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
 const amber=game.getPlayerByName("Amber");
 const objects=game.world.getAllObjects() as any[];
 const target=objects.find(o=>o.owner===local&&o.name===(kind==="unit"?"VAN":"DEPOT"));
 if(!target)throw Error("Authored target missing");
 const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
 const remote=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});remote.init();
 const enemy=new ActionsApi(game as any,factory,queue,amber);
 const damage:any[]=[],heals:any[]=[],shots:any[]=[],calls:any[]=[];
 const hp=()=>target.healthTrait.getHitPoints();
 game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target===target)damage.push({tick:game.currentTick,source:e.attacker?.obj?.id??e.attacker?.id??null,owner:e.attacker?.player?.name??null,amount:e.damageHitPoints,before:e.prevHealth,after:e.currentHealth,hp:hp(),level:target.healthTrait.level});});
 game.events.subscribe(EventType.HealthChange,(e:any)=>{if(e.target===target&&e.currentHealth>e.prevHealth)heals.push({tick:game.currentTick,before:e.prevHealth,after:e.currentHealth,hp:hp()});});
 game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject.owner===amber)shots.push({tick:game.currentTick,id:e.gameObject.id,name:e.weapon.name});});
 let soundTarget:any,soundOwner:any;
 // Only the final playback device is replaced: record the authored generic
 // event name, no audio files, clips, music, synthesis or playback.
 const specs=new Map<any,any>(),sink={
  getSoundSpec(id:any){if(!specs.has(id))specs.set(id,{name:String(id),type:[],control:new Set(),volume:100,limit:0});return specs.get(id);},
  playWithOptions(spec:any,channel:any,volume:number,_pan:number,_limit:number,loops:number){
    if(spec.name===String(SoundKey.BuildingDamageSound))calls.push({tick:game.currentTick,target:soundTarget?.id??null,owner:soundOwner?.name??null,channel,volume,loops,hp:hp()});
  },play(){}
 };
 const worldSound=new WorldSound(sink as any,local,undefined as any,undefined as any,undefined as any,game.world as any,undefined as any,undefined as any);
 const observed={playEffect(key:any,obj:any,owner:any,gain?:number,loopGain?:number){
   soundTarget=obj;soundOwner=owner;try{return worldSound.playEffect(key,obj,owner,gain,loopGain);}finally{soundTarget=undefined;soundOwner=undefined;}
 }};
 const sound=new SoundHandler(game,observed,{play(){}},sink,game.events,{}, {},local);sound.init();
 let active=turns;
 const tick=()=>active.doGameTurn(game.currentTick*active.getTurnMillis());
 const step=(n:number)=>{for(let i=0;i<n;i++)tick();};
 const until=(p:()=>boolean,label:string,n=250)=>{for(let i=0;i<n&&!p();i++)tick();if(!p())throw Error(label+" "+JSON.stringify({hp:hp(),damage,shots,heals,calls}));};
 const read=()=>({tick:game.currentTick,id:target.id,hp:hp(),level:target.healthTrait.level,hash:game.getHash(),wall:!!target.wallTrait,dead:target.isDestroyed,
   damage:damage.slice(),heals:heals.slice(),shots:shots.slice(),calls:calls.slice()});
 const hit=(name:string,want:number)=>{
   const shooter=objects.find(o=>o.owner===amber&&o.name===name);if(!shooter)throw Error("Missing shooter "+name);
   active=remote;const before=damage.length;
   enemy.orderUnits([shooter.id],OrderType.Attack,target.id);until(()=>damage.length>before,"No actual shot "+name);
   if(!target.isDestroyed){enemy.orderUnits([shooter.id],OrderType.Stop);step(2);}
   if(hp()!==want)throw Error("Wrong actual damage "+name+" "+JSON.stringify(read()));
   const result=read();step(10);return result;
 };
 try{
   step(5);const initial=read();
   if(direct==="yellow"){const crossed=hit("DIP",70);return {initial,crossed,effectChannel:ChannelType.Effect,levels:HealthLevel};}
   if(direct){const crossed=hit("CROSS",30);const lethal=hit("LETHAL",0);return {initial,crossed,lethal,effectChannel:ChannelType.Effect,levels:HealthLevel};}
   const half=hit("HEAVY",75),below=hit("LIGHT",73);
   if(kind!=="building")return {initial,half,below,effectChannel:ChannelType.Effect,levels:HealthLevel};
   active=turns;actions.toggleRepairWrench(target.id);until(()=>hp()===77,"Actual repair did not restore green");actions.toggleRepairWrench(target.id);step(3);
   const repaired=read(),recross=hit("LIGHT",75),red=hit("RED",30),belowRed=hit("REDLIGHT",26),lethal=hit("LETHAL",0);
   return {initial,half,below,repaired,recross,red,belowRed,lethal,effectChannel:ChannelType.Effect,levels:HealthLevel};
 }finally{sound.dispose();turns.dispose();remote.dispose();game.dispose();}
}
