import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { PointerType } from "@/engine/type/PointerType";
import { OrderType } from "@/game/order/OrderType";
import { DeployOrder } from "@/game/order/DeployOrder";
import { QueueType, QueueStatus } from "@/game/player/production/ProductionQueue";
import { ActionType } from "@/game/action/ActionType";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayRecorder } from "@/network/gamestate/ReplayRecorder";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { captureWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState,restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { EventType } from "@/game/event/EventType";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

export interface DeployUnlockConfig {
    min?: string; max?: string; addOnDeploy?: string; undeployDelay?: number; stock?: boolean; npatch?: boolean;
    simple?: boolean; unlimited?: boolean; conversion?: boolean; actualConversion?: boolean; bunker?: boolean;
}
/** Genuine paid normal land vehicle, ordinary selected and targeted Deploy
 * actions, normal finite-ammo shot events and passive reload. No ammo,
 * deploy, owner, task or HP mutation by the fixture. */
export function deployUnlockBattle(cfg: DeployUnlockConfig = {},resume?:Replay) {
    const tags = (cfg.min === undefined ? "" : "Ammo.DeployUnlockMinimumAmount="+cfg.min+"\n")+
        (cfg.max === undefined ? "" : "Ammo.DeployUnlockMaximumAmount="+cfg.max+"\n")+
        (cfg.addOnDeploy === undefined ? "" : "Ammo.AddOnDeploy="+cfg.addOnDeploy+"\n")+
        (cfg.undeployDelay === undefined ? "" : "UndeployDelay="+cfg.undeployDelay+"\n");
    const ini = rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=.2
CloseEnough=0
[BuildingTypes]
1=FIELD
2=BUNKER
[DEPOT]
Sight=15
Strength=3000
Power=200
[FIELD]
Factory=UnitType
WeaponsFactory=yes
Owner=Indigo,Ochre
Strength=500
Cost=100
Power=0
Sight=15
[BUNKER]
Owner=Indigo,Ochre
Strength=500
TechLevel=-1
Bunker=yes
Sight=14
[VehicleTypes]
1=TOGGLE
2=ALTFORM
[TOGGLE]
Strength=300
Armor=steel
Cost=120
Owner=Indigo,Ochre
TechLevel=1
Prerequisite=DEPOT
Speed=7
ROT=10
Sight=15
Turret=yes
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Trainable=no
CanPassiveAquire=no
CanRetaliate=no
Primary=Probe
${cfg.simple===false?"Deployer=yes":"IsSimpleDeployer=yes"}
${cfg.unlimited?"":"Ammo=3\nInitialAmmo=3\nReload=300\nEmptyReload=300\nReloadAmount=1\nEmptyReloadAmount=1"}
${cfg.conversion||cfg.actualConversion?"Convert.Deploy=ALTFORM":""}
${cfg.actualConversion?"DeployFire=yes\nDeployFireWeapon=1\nSecondary=DeployProbe":""}
${tags}[ALTFORM]
Strength=300
Owner=Indigo,Ochre
Cost=900
TechLevel=-1
Speed=7
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[DeployProbe]
Damage=1
Range=1
ROF=60
Projectile=Flash
Warhead=DAMAGE
Speed=100
AreaFire=yes
FireOnce=yes
Ammo=0
[Probe]
Damage=9
Range=12
ROF=12
Projectile=Flash
Warhead=DAMAGE
Speed=100
FireOnce=yes
[Flash]
Inviso=yes
AG=yes
[Clear]
Track=100%
Foot=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[FIELD]\nFoundation=3x2\n[BUNKER]\nFoundation=1x1\n[TOGGLE]\nVoxel=yes\n[ALTFORM]\nVoxel=yes\n"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored deploy ammunition unlock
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
1=Amber,DEPOT,256,29,23,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
${cfg.bunker?"3=Blue,BUNKER,256,22,24,0,None,0,0,1,Guard,0,0,0,0,0":""}
`);
    const b=startAuthoredNpatchSkirmish(ini,map,cfg.npatch?"extended-169":"none",graphics,false,cfg.stock?"none":"0.4.0.2",1000);
    const {game,local,actions}=b;b.turns.dispose();
    const replay=new Replay();replay.gameOpts=game.gameOpts;if(resume)replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const turns=new SoloPlayTurnManager(game,local,b.queue,undefined,new ReplayRecorder(game,replay),resume?{
        records:resume.actionRecords,untilTick:resume.finishedTick,actionFactory:b.factory,worldState:resume.worldState,
        extensionState:resume.extensionState,restoreExtensionState:state=>restoreExtensionState(game,state,{strict:true})
    }:undefined);turns.init();
    const factory=local.getOwnedObjects().find(o=>o.name==="FIELD")!,target=game.getPlayerByName("Amber").getOwnedObjects().find(o=>o.name==="DEPOT")!;
    const bunker=local.getOwnedObjects().find(o=>o.name==="BUNKER");
    const queue=local.production.getQueue(QueueType.Vehicles);
    let unit:any;
    const deployed:any[]=[],denials:any[]=[],shots:any[]=[];
    game.events.subscribe(EventType.UnitDeployUndeploy,(e:any)=>{if(e.unit===unit)deployed.push({type:e.deployType,tick:game.currentTick,id:e.unit.id});});
    game.events.subscribe(EventType.DeployNotAllowed,(e:any)=>{if(e.target===unit)denials.push({tick:game.currentTick,id:e.target.id});});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===unit)shots.push({tick:game.currentTick,ammo:unit.ammo,weapon:e.weapon.name});});
    const step=(n=1)=>{while(n-->0){
        turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        if(resume&&!unit)unit=local.getOwnedObjects(true).find(o=>o.name==="TOGGLE");
    }};
    const cursor=(targeted=true)=>{ const o=new DeployOrder(game,targeted);o.set(unit,targeted?game.createTarget(unit,unit.tile):undefined);return {valid:o.isValid(),allowed:o.isAllowed(),pointer:PointerType[o.getPointerType()]};};
    const read=()=>({tick:game.currentTick,credits:local.credits,queue:QueueStatus[queue.status],id:unit?.id??null,
        hp:unit?.healthTrait.getHitPoints()??null,paid:unit?.purchaseValue??null,ammo:unit?.ammo??null,
        deployed:unit?.deployerTrait?.isDeployed()??false,spawned:unit?.isSpawned??false,tile:unit?[unit.tile.rx,unit.tile.ry]:null,
        targetHP:target.healthTrait.getHitPoints(),deployEvents:[...deployed],denials:[...denials],shots:[...shots],
        bunkerOccupied:bunker?.tankBunkerTrait?.isOccupied()??false,
        orders:(unit?.unitOrderTrait?.captureState().orders as any[] ?? []).map(o=>({orderType:o.orderType,queued:o.queued})),
        tasks:unit?.unitOrderTrait?.getTasks().map(t=>t.constructor.name)??[]});
    const wait=(p:()=>boolean,max=1000)=>{for(let n=0;n<max&&!p();n++)step();if(!p())throw Error("deploy ammo fixture timeout "+JSON.stringify(read()));};
    const buy=()=>{
        step(5);actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"TOGGLE",1);step();
        wait(()=>local.getOwnedObjects(true).some(o=>o.name==="TOGGLE"));
        unit=local.getOwnedObjects(true).find(o=>o.name==="TOGGLE")!;
        wait(()=>!factory.factoryTrait.deliveringUnit&&queue.currentSize===0);
        actions.orderUnits([unit.id],OrderType.Move,20,23);step();
        wait(()=>!unit.unitOrderTrait.hasTasks(),600);
        return read();
    };
    const deploy=(targeted:boolean)=>{actions.orderUnits([unit.id],targeted?OrderType.Deploy:OrderType.DeploySelected,targeted?unit.id:undefined);step(3);return read();};
    const fire=()=>{const previous=shots.length,hp=target.healthTrait.getHitPoints();
        actions.orderUnits([unit.id],OrderType.Attack,target.id);step();
        wait(()=>shots.length===previous+1&&target.healthTrait.getHitPoints()<hp,120);
        wait(()=>!unit.unitOrderTrait.hasTasks(),100);return read();
    };
    const enterBunker=()=>{if(!bunker)throw Error("No bunker");actions.orderUnits([unit.id],OrderType.Occupy,bunker.id);step();wait(()=>bunker.tankBunkerTrait.isOccupied()&&!unit.isSpawned,600);return read();};
    const leaveBunker=()=>{if(!bunker)throw Error("No bunker");actions.orderUnits([bunker.id],OrderType.DeploySelected);step();wait(()=>!bunker.tankBunkerTrait.isOccupied()&&unit.isSpawned,100);step(20);return read();};
    const queueDeploy=()=>{
        // Real encoded order, including queued flag and self target.
        const select=b.factory.create(ActionType.SelectUnits) as any;select.unitIds=[unit.id];
        const decodedSelect=b.factory.create(ActionType.SelectUnits);decodedSelect.unserialize(select.serialize());decodedSelect.player=local;b.queue.push(decodedSelect);
        const order=b.factory.create(ActionType.OrderUnits) as any;Object.assign(order,{orderType:OrderType.Deploy,target:game.createTarget(unit,unit.tile),queue:true});
        const decoded=b.factory.create(ActionType.OrderUnits);decoded.unserialize(order.serialize());decoded.player=local;b.queue.push(decoded);
    };
    const queueAttack=()=>actions.orderUnits([unit.id],OrderType.Attack,target.id);
    const conversion=()=>{const before=read();deploy(true);wait(()=>local.getOwnedObjects(true).some(o=>o.name==="ALTFORM"),100);
        const form=local.getOwnedObjects(true).find(o=>o.name==="ALTFORM")!;
        return {before,sourcePresent:game.world.hasObjectId(before.id!),form:{id:form.id,name:form.name,owner:form.owner.name,hp:form.healthTrait.getHitPoints(),paid:form.purchaseValue},credits:local.credits,deployEvents:[...deployed],denials:[...denials]};};
    return {...b,turns,step,wait,buy,cursor,read,deploy,fire,enterBunker,leaveBunker,queueDeploy,queueAttack,conversion,
        snap(){const r=new Replay();Object.assign(r,{gameOpts:replay.gameOpts,actionRecords:replay.actionRecords.map(a=>({...a})),worldState:captureWorldState(game),extensionState:captureExtensionState(game)});r.finish(game.currentTick);return r.serialize();},
        state(){return {world:captureWorldState(game),extension:captureExtensionState(game),hash:game.getHash()};},
        dispose(){turns.dispose();game.dispose();}};
}
