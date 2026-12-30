import {startBranchingCampaign} from "./BranchingCampaign";
import {IniFile} from "@/data/IniFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {Replay} from "@/network/gamestate/Replay";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {IS_ATTACK_TASK} from "@/game/gameobject/task/AttackTask";

export type RearmCase={local?:string;global?:string;stock?:boolean;mixed?:boolean;burst?:number;cloak?:boolean};
export function ordinaryRearmWorld(c:RearmCase,resume?:Replay){
 const overlay=new IniFile(`${c.global===undefined?"":"[CombatDamage]\n"+c.global+"\n"}${c.cloak?"[General]\nCloakDelay=0.04\n":""}[MECHANIC]
Engineer=no
Primary=Blank
Secondary=Beacon
CanPassiveAquire=no
CanRetaliate=no
${c.cloak?"Cloakable=yes":""}
[DEPOT]
Strength=1000
[Blank]
Damage=1
Range=7
Warhead=NOHIT
Projectile=Quick
[Beacon]
Damage=11
Range=7
ROF=28
Burst=${c.burst??1}
Speed=100
Warhead=DAMAGE
Projectile=Quick
${c.cloak?"DecloakToFire=yes":""}
${c.local??""}
[Quick]
Inviso=yes
AG=yes
[Warheads]
7=NOHIT
[NOHIT]
Verses=0%,0%,0%,0%,0%,0%,0%,0%,0%,0%,0%
`);
 const g=startBranchingCampaign(resume,undefined,1,undefined,{edition:c.stock?"none":"0.4.0.2",npatchEdition:c.mixed?"extended-169":"none",rulesOverlay:overlay});
 const host:any=g.game.world.getAllObjects().find(o=>o.name==="MECHANIC")!,depot:any=g.game.world.getAllObjects().find(o=>o.name==="DEPOT")!;
 const cloakChanges:{tick:number;active:boolean}[]=[];
 g.game.events.subscribe(EventType.ObjectCloakChange,(e:any)=>{if(e.target===host)cloakChanges.push({tick:g.game.currentTick,active:host.cloakableTrait.isCloaked()});});
 const shots:{tick:number;weapon:string;delay:number;burst:number;rng:any}[]=[];
 g.game.events.subscribe(EventType.WeaponFire,(e:any)=>{
  if(e.gameObject===host)shots.push({tick:g.game.currentTick,weapon:e.weapon.name,delay:e.weapon.getCooldownTicks(),burst:e.weapon.captureState().burstsLeft,rng:g.game.prng.captureState()});
 });
 const state=()=>{
  const task=host.unitOrderTrait.getTasks().find((x:any)=>x[IS_ATTACK_TASK]);
  return {tick:g.game.currentTick,hp:depot.healthTrait.getHitPoints(),task:task?.getDeterministicState()??null,
   equipped:task?task.getWeapon()===host.secondaryWeapon:false,weapon:host.secondaryWeapon.captureState(),attack:host.attackTrait.captureState(),
   rng:g.game.prng.captureState(),hash:g.game.getHash()};
 };
 const waitShots=(n:number)=>{for(let i=0;i<300&&shots.length<n;i++)g.step();if(shots.length!==n)throw Error("ordinary rearm shot deadline");};
 const checkpoint=()=>{const snapshot=new Replay();Object.assign(snapshot,{gameOpts:g.replay.gameOpts,actionRecords:g.replay.actionRecords.map(r=>({...r})),extensionState:captureExtensionState(g.game),worldState:captureWorldState(g.game)});
 snapshot.finish(g.game.currentTick);return snapshot.serialize();};
 return {...g,host,depot,state,shots,cloakChanges,waitShots,checkpoint,shoot:()=>g.actions.orderUnits([host.id],OrderType.Attack,depot.id)};
}
