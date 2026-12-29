import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { OrderType } from "@/game/order/OrderType";
import { QueueType,QueueStatus } from "@/game/player/production/ProductionQueue";
import { EventType } from "@/game/event/EventType";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayRecorder } from "@/network/gamestate/ReplayRecorder";
import { captureWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState,restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";
import { rules,art,solidOverlayPack } from "./AuthoredRelayContent";

export interface PromoteSpawnsConfig {
    include?: string; stock?: boolean; npatch?: boolean;
    starterVeteran?: boolean; childTrainable?: boolean; parentTrainable?: boolean;
    childCost?: number; ownerModifier?: string; aa?: boolean; veteranCap?: number; spawnCount?: number; specialPromotion?: boolean; conversionTag?: boolean;
}
const childType="TESTFLYER",carrierType="CARRIER";
/** Real ordinary paid carrier with its own spawn manager. The only authored
 * aircraft appears from that manager, never a synthetic map rider. The
 * existing Ares spawn-owner modifier deliberately makes the two differently
 * priced owners' normalized XP distinct after a genuine child kill.
 * Reading roster/private rules-derived thresholds is diagnostic only; no
 * fixture mutates ranks, health, spawn storage, tasks, or ownership. */
export function promoteSpawnsBattle(cfg:PromoteSpawnsConfig={},resume?:Replay) {
    const childCost=cfg.childCost??400,carrierCost=120;
    const ini=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=.2
CloseEnough=0
FlightLevel=400
VeteranRatio=1
VeteranCap=${cfg.veteranCap??2}
VeteranCombat=1
VeteranSpeed=1
VeteranSight=1
VeteranArmor=1
VeteranROF=1
[Indigo]
${cfg.starterVeteran?"VeteranUnits=CARRIER":""}
[BuildingTypes]
1=FIELD
2=TARGET1
3=TARGET2
4=TARGET3
[DEPOT]
Strength=3000
Sight=15
Power=200
[FIELD]
Factory=UnitType
WeaponsFactory=yes
Owner=Indigo,Ochre
Strength=500
Power=0
Sight=15
[TARGET1]
Strength=10
Armor=steel
Cost=150
Owner=Indigo,Ochre
TechLevel=-1
[TARGET2]
Strength=10
Armor=steel
Cost=100
Owner=Indigo,Ochre
TechLevel=-1
[TARGET3]
Strength=200
Armor=steel
Cost=100
Owner=Indigo,Ochre
TechLevel=-1
[VehicleTypes]
1=CARRIER
2=INTERCEPT
[CARRIER]
Strength=300
Armor=steel
Cost=120
Owner=Indigo,Ochre
TechLevel=1
Prerequisite=DEPOT
Speed=7
ROT=15
Sight=15
Turret=yes
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Trainable=${cfg.parentTrainable===false?"no":"yes"}
CanPassiveAquire=no
CanRetaliate=no
Primary=Dispatch
ElitePrimary=Dispatch
Spawns=TESTFLYER
SpawnsNumber=${cfg.spawnCount??1}
SpawnRegenRate=35
SpawnReloadRate=5
${cfg.include===undefined?"":"Promote.IncludeSpawns="+cfg.include}
${cfg.ownerModifier===undefined?"":"Experience.SpawnOwnerModifier="+cfg.ownerModifier}
[INTERCEPT]
Strength=200
Armor=steel
Cost=100
Owner=Indigo,Ochre
TechLevel=-1
Speed=7
ROT=15
Sight=15
Turret=yes
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
Primary=AAProbe
[Dispatch]
Damage=1
ROF=30
Range=12
Speed=100
Spawner=yes
Projectile=Flash
Warhead=DAMAGE
[Flash]
Inviso=yes
AG=yes
AA=no
[AircraftTypes]
0=TESTFLYER
${cfg.conversionTag?"1=ALTFORM":""}
[TESTFLYER]
Strength=40
Armor=steel
Cost=${childCost}
Owner=Indigo,Ochre
Speed=12
ROT=15
Sight=8
Landable=yes
AirportBound=no
MovementZone=Fly
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
Trainable=${cfg.childTrainable===false?"no":"yes"}
Spawned=yes
Ammo=3
FlightLevel=400
Primary=ChildProbe
ElitePrimary=EliteChildProbe
CanPassiveAquire=no
CanRetaliate=no
${cfg.specialPromotion?"VeteranAbilities=CLOAK":""}
${cfg.conversionTag?"Promote.VeteranType=ALTFORM":""}
${cfg.conversionTag?`[ALTFORM]
Strength=40
Cost=400
Owner=Indigo,Ochre
Speed=12
ROT=15
Landable=yes
AirportBound=no
MovementZone=Fly
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
Spawned=yes
Ammo=3`:""}
[ChildProbe]
Damage=25
ROF=30
Range=5
Speed=100
Projectile=Flash
Warhead=DAMAGE
[EliteChildProbe]
Damage=45
ROF=30
Range=5
Speed=100
Projectile=Flash
Warhead=DAMAGE
[AAProbe]
Damage=100
ROF=60
Range=15
Speed=100
Projectile=AirFlash
Warhead=DAMAGE
[AirFlash]
Inviso=yes
AA=yes
AG=no
[Clear]
Track=100%
Foot=100%
Wheel=100%`));
    const artwork=art.clone().mergeWith(new IniFile("[FIELD]\nFoundation=3x2\n[TARGET1]\nFoundation=1x1\n[TARGET2]\nFoundation=1x1\n[TARGET3]\nFoundation=1x1\n[CARRIER]\nVoxel=yes\n[TESTFLYER]\nVoxel=yes\n[INTERCEPT]\nVoxel=yes\n[ALTFORM]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored spawned aircraft veterancy floor
MultiplayerOnly=yes
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=36036
[Structures]
0=Blue,FIELD,256,23,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,DEPOT,256,36,36,0,None,0,0,1,Guard,0,0,0,0,0
3=Amber,TARGET1,256,26,23,0,None,0,0,1,Guard,0,0,0,0,0
4=Amber,TARGET2,256,26,25,0,None,0,0,1,Guard,0,0,0,0,0
5=Amber,TARGET3,256,27,27,0,None,0,0,1,Guard,0,0,0,0,0
${cfg.aa?"[Units]\n0=Amber,INTERCEPT,256,29,23,64,Guard,None,0,0,0,0,0":""}
`);
    const b=startAuthoredNpatchSkirmish(ini,map,cfg.npatch?"extended-169":"none",artwork,false,cfg.stock?"none":"0.4.0.2",1000);
    const {game,local,actions}=b,amber=game.getPlayerByName("Amber");b.turns.dispose();
    const replay=new Replay();replay.gameOpts=game.gameOpts;if(resume)replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const turns=new SoloPlayTurnManager(game,local,b.queue,undefined,new ReplayRecorder(game,replay),resume?{
        records:resume.actionRecords,untilTick:resume.finishedTick,actionFactory:b.factory,worldState:resume.worldState,
        extensionState:resume.extensionState,restoreExtensionState:state=>restoreExtensionState(game,state,{strict:true})
    }:undefined);turns.init();
    const remoteFactory=new ActionFactory(),remoteQueue=new ActionQueue();
    new ActionFactoryReg().register(remoteFactory,game,local.name);
    const remoteTurns=new SoloPlayTurnManager(game,amber,remoteQueue,undefined,{recordActions(){}});remoteTurns.init();
    const remoteActions=new ActionsApi(game as any,remoteFactory,remoteQueue,amber);
    let active=turns,carrier:any;
    const factory=local.getOwnedObjects().find(o=>o.name==="FIELD")!;
    const targets=[1,2,3].map(i=>amber.getOwnedObjects().find(o=>o.name==="TARGET"+i)!);
    const interceptor=amber.getOwnedObjects().find(o=>o.name==="INTERCEPT");
    const queue=local.production.getQueue(QueueType.Vehicles);
    const shots:any[]=[],kills:any[]=[],promotions:any[]=[],births:any[]=[];
    const manager=()=>carrier?.airSpawnTrait as any;
    // The actual manager owns unlaunched and returning limboed aircraft
    // even before a world-spawn event. Observe its existing roster only.
    const currentChildren=():any[]=>[...(manager()?.spawns??[])].filter(o=>!o.isDestroyed&&!o.isDisposed);
    const storedChildren=():any[]=>[...(manager()?.storage??[])];
    const isOurChild=(unit:any)=>unit?.name===childType&&unit.owner===local&&
        (currentChildren().includes(unit)||unit.spawnLinkTrait?.getParent()===carrier);
    const rank=(unit:any)=>{
        const trait=unit?.veteranTrait;
        if(!trait)return null;
        const state=trait.captureState(),threshold=trait.promotionThresh;
        return {...state,threshold,normalized:Math.min(cfg.veteranCap??2,state.level+state.xp/threshold)};
    };
    const identity=(u:any)=>({id:u.id,name:u.name,owner:u.owner.name,paid:u.purchaseValue,
        hp:u.healthTrait.getHitPoints(),spawned:u.isSpawned,ammo:u.ammo??null,
        rank:rank(u),weapon:u.primaryWeapon?.name??null,
        parent:u.spawnLinkTrait?.getParent()?.id??null,air:u.zone===ZoneType.Air,
        at:u.tile?[u.tile.rx,u.tile.ry]:null,tasks:u.unitOrderTrait?.getTasks()?.map(t=>t.constructor.name)??[]});
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{
        if(e.target?.name===carrierType&&e.target.owner===local)births.push({tick:game.currentTick,id:e.target.id,paid:e.target.purchaseValue});
    });
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{
        if(e.gameObject===carrier||isOurChild(e.gameObject))
            shots.push({tick:game.currentTick,id:e.gameObject.id,unit:e.gameObject.name,weapon:e.weapon.name,air:e.gameObject.zone===ZoneType.Air,rank:rank(e.gameObject)});
    });
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{
        if(targets.includes(e.target)||isOurChild(e.target)){
            const attacker=e.attackerInfo?.obj;
            kills.push({tick:game.currentTick,id:e.target.id,name:e.target.name,attacker:attacker?.id??null,
                attackerType:attacker?.name??null,linked:attacker?.spawnLinkTrait?.getParent()===carrier});
        }
    });
    game.events.subscribe(EventType.UnitPromote,(e:any)=>{
        if(e.target===carrier||isOurChild(e.target))promotions.push({tick:game.currentTick,id:e.target.id,level:e.level,silent:e.silent});
    });
    const read=()=>({tick:game.currentTick,credits:local.credits,queue:QueueStatus[queue.status],
        carrier:carrier?identity(carrier):null,children:currentChildren().map(identity),stored:storedChildren().map(o=>o.id),
        targets:targets.map(o=>({id:o.id,name:o.name,hp:o.healthTrait.getHitPoints(),destroyed:o.isDestroyed})),
        shots:[...shots],kills:[...kills],promotions:[...promotions],births:[...births]});
    const step=(n=1)=>{while(n-->0){
        active.doGameTurn(game.currentTick*active.getTurnMillis());
        if(resume&&!carrier)carrier=local.getOwnedObjects().find(o=>o.name===carrierType);
    }};
    const wait=(pred:()=>boolean,max=900)=>{for(let n=0;n<max&&!pred();n++)step();if(!pred())throw Error("spawn floor fixture timeout "+JSON.stringify(read()));};
    const buy=()=>{
        active=turns;step(5);actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,carrierType,1);step();
        wait(()=>local.getOwnedObjects().some(o=>o.name===carrierType));
        carrier=local.getOwnedObjects().find(o=>o.name===carrierType)!;
        wait(()=>!factory.factoryTrait.deliveringUnit&&queue.currentSize===0);
        actions.orderUnits([carrier.id],OrderType.Move,20,23);step();
        wait(()=>!carrier.unitOrderTrait.hasTasks(),600);
        wait(()=>currentChildren().length===(cfg.spawnCount??1)&&storedChildren().length===(cfg.spawnCount??1));
        return read();
    };
    const attackTarget=(index:number)=>{
        active=turns;const target=targets[index];if(!target||target.isDestroyed)throw Error("Invalid live target");
        actions.orderUnits([carrier.id],OrderType.Attack,target.id);step();
    };
    const kill=(index:number)=>{
        attackTarget(index);
        wait(()=>targets[index].isDestroyed,600);
        // Native SpawnManager comparison is a periodic update, not kill
        // attribution. Give the ordinary manager several real ticks.
        step(3);return read();
    };
    const hit=(index:number)=>{
        const target=targets[index],hp=target.healthTrait.getHitPoints(),old=shots.filter(s=>s.unit===childType).length;
        attackTarget(index);wait(()=>target.healthTrait.getHitPoints()<hp&&shots.filter(s=>s.unit===childType).length>old,600);
        return read();
    };
    const returnToCarrier=()=>{
        active=turns;actions.orderUnits([carrier.id],OrderType.Stop);step();
        wait(()=>storedChildren().length===1&&currentChildren().length===1&&!currentChildren()[0].isSpawned,700);
        // Ensure an actual return has replenished the finite magazine.
        wait(()=>currentChildren()[0].ammo===3,120);return read();
    };
    const destroyChild=()=>{
        if(!interceptor)throw Error("No authored enemy interceptor");
        const child=currentChildren()[0];if(!child?.isSpawned||child.zone!==ZoneType.Air)throw Error("Child is not an actual airborne target");
        const id=child.id;active=remoteTurns;remoteActions.orderUnits([interceptor.id],OrderType.Attack,id);step();
        wait(()=>child.isDestroyed,350);active=turns;actions.orderUnits([carrier.id],OrderType.Stop);step();
        wait(()=>currentChildren().length===1&&currentChildren()[0].id!==id&&storedChildren().length===1,350);
        return {old:id,new:read()};
    };
    return {...b,turns,carrier:()=>carrier,child:()=>currentChildren()[0],read,step,wait,buy,attackTarget,kill,hit,returnToCarrier,destroyChild,
        snap(){const r=new Replay();Object.assign(r,{gameOpts:replay.gameOpts,actionRecords:replay.actionRecords.map(a=>({...a})),worldState:captureWorldState(game),extensionState:captureExtensionState(game)});r.finish(game.currentTick);return r.serialize();},
        state(){return {world:captureWorldState(game),extension:captureExtensionState(game),hash:game.getHash()};},
        dispose(){turns.dispose();remoteTurns.dispose();game.dispose();}};
}
