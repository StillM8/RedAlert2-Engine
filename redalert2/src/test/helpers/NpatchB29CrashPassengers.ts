import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {art,rules,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
export type B29Mode="grounded"|"fall"|"grounded-noexplode"|"fall-noexplode"|"grounded-explodes"|"fall-explodes"|"grounded-uncrashable"|"immediate"|"chance100"|"chance100-explodes"|"chance0"|"grounded-chance100"|"grounded-chance0"|"ordinary-ground"|"other-jumpjet";
export function runB29CrashPassengers(edition:NpatchEdition,kind:B29Mode,mixedHeal?:boolean){
    const conventional=kind==="ordinary-ground",air=!kind.startsWith("grounded")&&!conventional;
    const explode=kind.endsWith("-explodes"),explicitNo=kind.endsWith("-noexplode");
    const chance=kind.includes("chance100")?100:kind.includes("chance0")?0:undefined;
    const cfg=rules.clone(),graphics=art.clone();
    const craftRules=conventional?
        "MovementZone=Normal\nSpeedType=Track\nLocomotor={4A582741-9839-11d1-B709-00A024DDAFD1}":
        `MovementZone=Fly
SpeedType=Winged
Locomotor={92612C46-F71F-11d1-AC9F-006008055BB5}
JumpJet=yes
ConsideredAircraft=${kind==="other-jumpjet"?"no":"yes"}
Landable=yes
BalloonHover=no
JumpjetHeight=400
JumpjetClimb=30
JumpjetCrash=25
Crashable=${kind==="immediate"||kind==="grounded-uncrashable"?"no":"yes"}`;
    cfg.mergeWith(new IniFile(`[General]
FlightLevel=400
ParachuteMaxFallRate=25
NoParachuteMaxFallRate=25
[VAN]
Primary=TestHit
Sight=12
ROT=15
Turret=yes
CanPassiveAquire=no
CanRetaliate=no
[TestHit]
Damage=25
ROF=600
Range=12
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[TestInstant]
Inviso=yes
AG=yes
AA=yes
[VehicleTypes]
1=CARRIER
[CARRIER]
Strength=10
Armor=steel
Cost=400
Points=10
Owner=Indigo,Ochre
Speed=12
ROT=15
Sight=6
MoveToShroud=yes
Passengers=2
SizeLimit=2
Selectable=yes
IsSelectableCombatant=yes
CanPassiveAquire=no
CanRetaliate=no
Primary=CarrierProbe
DeathWeapon=CarrierEffect
${craftRules}
${explode?"Explodes=yes":explicitNo?"Explodes=no":""}
${chance!==undefined?"Survivor.PassengerChance="+chance:""}
[CarrierProbe]
Damage=1
ROF=600
Range=1
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[CarrierEffect]
Damage=1
ROF=600
Range=1
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[InfantryTypes]
1=RIDER
[RIDER]
${mixedHeal===undefined?"":("SelfHealing="+(mixedHeal?"yes":"no")+"\nSelfHealing.Amount=7\nSelfHealing.Rate=0.2\nSelfHealing.Max=1.0\nSelfHealing.CombatDelay=0")}
Strength=100
Points=3
Armor=steel
Speed=6
Sight=3
Owner=Indigo,Ochre
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
SpeedType=Foot
Size=1
CanPassiveAquire=no
CanRetaliate=no
[Clear]
Track=100%
Wheel=100%
Foot=100%`));
    graphics.mergeWith(new IniFile("[CARRIER]\nVoxel=yes\n[RIDER]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored carrier survival lifecycle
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
1=26026
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,31,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,CARRIER,256,22,22,0,Guard,None,0,0,0,0,0,0
1=Amber,VAN,256,25,24,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,RIDER,256,21,22,1,Guard,0,None,0,0,0,0
1=Blue,RIDER,192,22,21,1,Guard,0,None,0,0,0,0
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const all=game.world.getAllObjects() as any[];
    const carrier=all.find(o=>o.name==="CARRIER"),riders=all.filter(o=>o.name==="RIDER"),shooter=all.find(o=>o.name==="VAN"&&o.owner!==local);
    if(!carrier||riders.length!==2||!shooter)throw Error("Missing fixture carrier, rider or opposing actor");
    const enemy=shooter.owner,ef=new ActionFactory(),eq=new ActionQueue();new ActionFactoryReg().register(ef,game,enemy.name);
    const enemyTurns=new SoloPlayTurnManager(game,enemy,eq,undefined,{recordActions(){}});enemyTurns.init();
    const enemyActions=new ActionsApi(game as any,ef,eq,enemy);
    const pos=(o:any)=>[o.tile.rx,o.tile.ry],events:any[]=[];
    const sample=(o:any)=>({id:o.id,at:pos(o),hp:o.healthTrait.getHitPoints(),elevation:o.position.worldPosition.y,zone:o.zone,owner:o.owner.name,
        limbo:!!o.limboData,spawned:o.isSpawned,dead:o.isDestroyed,registered:game.world.hasObjectId(o.id),owned:o.owner.getOwnedObjects(true).includes(o)});
    const heals:any[]=[];
    if(mixedHeal!==undefined)game.events.subscribe(EventType.HealthChange,(e:any)=>{if(riders.includes(e.target)&&e.currentHealth>e.prevHealth)heals.push({id:e.target.id,tick:game.currentTick,hp:e.target.healthTrait.getHitPoints(),spawned:e.target.isSpawned,registered:game.world.hasObjectId(e.target.id),held:carrier.transportTrait.units.includes(e.target)});});
    const score=()=>({vehicleKills:enemy.getUnitsKilled(ObjectType.Vehicle),infantryKills:enemy.getUnitsKilled(ObjectType.Infantry),
        vehicleLosses:local.getUnitsLost(ObjectType.Vehicle),infantryLosses:local.getUnitsLost(ObjectType.Infantry),points:enemy.score});
    const state=()=>({tick:game.currentTick,score:score(),carrier:{...sample(carrier),crashing:carrier.isCrashing,cargo:carrier.transportTrait.units.map(u=>u.id)},
        riders:riders.map(sample)});
    game.events.subscribe(EventType.EnterTransport,(e:any)=>{if(e.target===carrier)events.push({kind:"enter",tick:game.currentTick,...state()});});
    game.events.subscribe(EventType.LeaveTransport,(e:any)=>{if(e.target===carrier)events.push({kind:"leave",tick:game.currentTick,...state()});});
    game.events.subscribe(EventType.ObjectCrashing,(e:any)=>{if(e.gameObject===carrier)events.push({kind:"crash",tick:game.currentTick,...state()});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===carrier||riders.includes(e.target))events.push({kind:"destroy",id:e.target.id,tick:game.currentTick,elevation:e.target.position.worldPosition.y,zone:e.target.zone,attributed:e.attackerInfo?.obj===shooter});});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===shooter)events.push({kind:"shot",tick:game.currentTick,...state()});
        if(e.gameObject===carrier&&e.weapon.name==="CarrierEffect")events.push({kind:"carrier-effect",tick:game.currentTick,...state()});});
    let active=turns;const tick=()=>active.doGameTurn(game.currentTick*active.getTurnMillis());
    const wait=(p:()=>boolean,n:number,label:string)=>{for(let i=0;i<n&&!p();i++)tick();if(!p())throw Error(label+" "+JSON.stringify(state()));};
    try {
        const initial=state();
        if(carrier.zone!==ZoneType.Ground)throw Error("Grounded cargo fixture not on ground");
        for(const rider of riders){
            actions.orderUnits([rider.id],OrderType.EnterTransport,carrier.id);
            wait(()=>carrier.transportTrait.units.includes(rider),180,"Actual boarding failed");
        }
        const boarded=state();
        if(air){
            actions.orderUnits([carrier.id],OrderType.Move,27,22);
            wait(()=>carrier.zone===ZoneType.Air&&carrier.position.worldPosition.y>=400,220,"Actual movement did not take flight");
        }
        const preHit=state();
        active=enemyTurns;enemyActions.orderUnits([shooter.id],OrderType.Attack,carrier.id);
        wait(()=>carrier.isDestroyed,300,"Carrier not destroyed by actual hit");
        const atDeath=state();
        for(let i=0;i<100;i++)tick();
        const settled=state();
        const moveChecks:any[]=[];
        active=turns;
        for(const [i,rider] of riders.entries()){
            if(rider.isDestroyed||!rider.isSpawned)continue;
            const target=i===0?[20,21]:[20,24];
            actions.orderUnits([rider.id],OrderType.Move,target[0],target[1]);
            wait(()=>rider.tile.rx===target[0]&&rider.tile.ry===target[1],180,"Surviving original passenger could not move");
            moveChecks.push(sample(rider));
        }
        if(mixedHeal!==undefined)while(game.currentTick<545)tick();
        return {...(mixedHeal===undefined?{}:{heals,afterHealing:state()}),edition,kind,initial,boarded,preHit,atDeath,settled,moveChecks,finalScore:score(),events};
    }finally{enemyTurns.dispose();turns.dispose();game.dispose();}
}
