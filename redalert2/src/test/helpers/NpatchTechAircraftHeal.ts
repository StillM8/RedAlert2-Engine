import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {ObjectType} from "@/engine/type/ObjectType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {DefaultActionHandler,ActionFilter} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export type TechAircraftHealCase="ordinary"|"stock"|"unowned"|"no-grant"|"zero-amount"|"fractional-frames"|"no-frames"|"no-amount"|"multi"|"cap";
export function runTechAircraftHeal(mode:TechAircraftHealCase="ordinary",probeCheckpoints=false){
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
FlightLevel=256
EngineerAlwaysCaptureTech=yes
${mode==="no-amount"?"":"SelfHealUnitAmount="+(mode==="zero-amount"?0:7)}
${mode==="no-frames"?"":"SelfHealUnitFrames="+(mode==="fractional-frames"?"7.5":"7")}
[BuildingTypes]
1=WORKSHOP
[WORKSHOP]
Strength=200
Armor=steel
Owner=Indigo,Ochre
TechLevel=-1
Capturable=yes
NeedsEngineer=yes
Power=0
UnitsGainSelfHeal=${mode==="no-grant"?0:1}
[InfantryTypes]
1=ENGINEER
[ENGINEER]
Strength=100
Owner=Indigo,Ochre
Engineer=yes
Selectable=yes
Speed=6
Sight=12
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[AircraftTypes]
0=FLYER
1=MISSILEMARK
[FLYER]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Cost=500
Speed=16
ROT=15
Sight=12
Landable=yes
AirportBound=no
MovementZone=Fly
SpeedType=Winged
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
MissileSpawn=no
Spawned=no
Selectable=yes
CanPassiveAquire=no
CanRetaliate=no
SelfHealing=no
MoveToShroud=yes
[MISSILEMARK]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Speed=16
ROT=15
Sight=8
Landable=no
AirportBound=no
MovementZone=Fly
SpeedType=Winged
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
MissileSpawn=yes
Spawned=yes
Selectable=no
CanPassiveAquire=no
CanRetaliate=no
SelfHealing=no
[VehicleTypes]
1=GROUND
2=OPPONENT
[GROUND]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Speed=6
Sight=10
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
SelfHealing=no
[OPPONENT]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=15
Turret=yes
Sight=15
Primary=BenchHit
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[BenchHit]
Damage=300
ROF=600
Range=12
Speed=100
FireOnce=yes
Projectile=BenchInstant
Warhead=DAMAGE
[BenchInstant]
Inviso=yes
AG=yes
AA=no
[Clear]
Foot=100%
Track=100%
Winged=100%
Wheel=100%
Amphibious=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[WORKSHOP]\nFoundation=1x1\n[ENGINEER]\n[FLYER]\nVoxel=yes\n[MISSILEMARK]\nVoxel=yes\n[GROUND]\nVoxel=yes\n[OPPONENT]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored neutral technical aircraft repair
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
2=Civilian,WORKSHOP,256,21,21,0,None,0,0,1,Guard,0,0,0,0,0
${mode==="multi"?"3=Blue,WORKSHOP,256,20,23,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Infantry]
0=Blue,ENGINEER,256,20,21,1,Guard,0,None,0,0,0,0,0
[Units]
0=Blue,GROUND,128,23,23,0,Guard,None,0,0,0,0,0,0
1=Amber,OPPONENT,256,26,21,0,Guard,None,0,0,0,0,0,0
[Aircraft]
0=Blue,FLYER,${mode==="cap"?250:128},25,24,0,None,None,0,0,0,Guard,None,0
1=Blue,MISSILEMARK,128,26,24,0,None,None,0,0,0,Guard,None,0
2=Amber,FLYER,128,28,24,0,None,None,0,0,0,Guard,None,0
`);
    const {game,local,actions,turns,factory,queue}=startAuthoredNpatchSkirmish(cfg,map,mode==="stock"?"none":"extended-169",graphics);
    const enemy=game.getPlayerByName("Amber"),source=game.world.getAllObjects().find(o=>o.name==="WORKSHOP"&&o.owner.isNeutral)!,
        eng=local.getOwnedObjects().find(o=>o.name==="ENGINEER")!,air=local.getOwnedObjects().find(o=>o.name==="FLYER")!,
        missile=local.getOwnedObjects().find(o=>o.name==="MISSILEMARK")!,ground=local.getOwnedObjects().find(o=>o.name==="GROUND")!,
        foreign=enemy.getOwnedObjects().find(o=>o.name==="FLYER")!,firer=enemy.getOwnedObjects().find(o=>o.name==="OPPONENT")!;
    if(!source||!eng||!air||!missile||!ground||!foreign||!firer)throw Error("Authored shop/aircraft control missing");
    const otherFactory=new ActionFactory(),otherQueue=new ActionQueue();new ActionFactoryReg().register(otherFactory,game,enemy.name);
    const otherTurns=new SoloPlayTurnManager(game,enemy,otherQueue,undefined,{recordActions(){}});otherTurns.init();
    const hostile=new ActionsApi(game as any,otherFactory,otherQueue,enemy);
    const subjects=[air,missile,ground,foreign],health:any[]=[],captured:any[]=[],destroyed:any[]=[],shots:any[]=[];
    game.events.subscribe(EventType.HealthChange,(e:any)=>{
        if(subjects.includes(e.target))health.push({tick:game.currentTick,id:e.target.id,name:e.target.name,owner:e.target.owner.name,
            hp:e.target.healthTrait.getHitPoints(),zone:e.target.zone,at:[e.target.tile.rx,e.target.tile.ry],shopOwner:source.owner.name,shopAlive:source.isSpawned&&!source.isDestroyed});
    });
    game.events.subscribe(EventType.BuildingCapture,(e:any)=>{if(e.target===source)captured.push({tick:game.currentTick,old:e.oldOwner?.name,now:source.owner.name,id:source.id});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===source)destroyed.push({tick:game.currentTick,id:source.id});});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===firer)shots.push(game.currentTick);});
    const read=()=>({tick:game.currentTick,hash:game.getHash(),hp:subjects.map(o=>o.healthTrait.getHitPoints()),credits:[local.credits,enemy.credits],
        owner:source.owner.name,sourceAlive:source.isSpawned&&!source.isDestroyed,sourceHp:source.healthTrait.getHitPoints(),grants:local.getOwnedObjects().filter(o=>o.name==="WORKSHOP"&&o.isSpawned&&!o.isDestroyed&&o.rules.aresSelfHealGrant?.units).length,
        alive:subjects.map(o=>o.isSpawned&&!o.isDestroyed),zones:subjects.map(o=>o.zone),airAt:[air.tile.rx,air.tile.ry],airY:air.position.worldPosition.y});
    let manager=turns;
    const trace:ReturnType<typeof read>[]=[];
    const step=(n=1)=>{while(n-->0){manager.doGameTurn(game.currentTick*manager.getTurnMillis());trace.push(read());}};
    const wait=(p:()=>boolean,max=400)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error("Actual tech repair condition timed out "+JSON.stringify(read()));};
    const checkpoints:any[]=[];
    const probe=(stage:string)=>{
        if(!probeCheckpoints)return;
        const liveHash=game.getHash(),snapshot=captureWorldState(game),ext=captureExtensionState(game);
        const fresh=startAuthoredNpatchSkirmish(cfg.clone(),map,mode==="stock"?"none":"extended-169",graphics.clone());
        const before=fresh.game.getHash();
        try{
            let restoreStage="world";
            try{
                restoreWorldState(fresh.game,snapshot,{strict:true,createObject:(type,name)=>fresh.game.createObject(type,name),
                    spawnObject:(o,t)=>fresh.game.restoreSpawnedObject(o,t),unspawnObject:o=>fresh.game.restoreUnspawnedObject(o)});
                restoreStage="extension";
                restoreExtensionState(fresh.game,ext,{strict:true,superWeaponWorld:fresh.game});
                checkpoints.push({stage,tick:game.currentTick,accepted:true,hashMatches:fresh.game.getHash()===liveHash,
                    hp:fresh.game.world.getObjectById(air.id).healthTrait.getHitPoints()});
            }catch(e){checkpoints.push({stage,tick:game.currentTick,accepted:false,restoreStage,error:String((e as Error).message),
                unchanged:fresh.game.getHash()===before});}
        }finally{fresh.turns.dispose();fresh.game.dispose();}
        if(game.getHash()!==liveHash)throw Error("Checkpoint probe mutated original match");
    };
    try{
        step(15);
        actions.orderUnits([air.id],OrderType.Move,31,20);
        wait(()=>air.zone===ZoneType.Air);
        step(14);
        const before=read(),origin={country:source.initialFactoryOwnerId,neutral:source.owner.isNeutral,playerIndex:source.initialReturnOwnerIndex,
            passive:source.owner.country.isMultiplayerPassive,techLevel:source.rules.techLevel,grant:source.rules.aresSelfHealGrant?.units??false,
            unitRepair:!!source.unitRepairTrait,garrison:!!source.garrisonTrait};
        const model=game.getUnitSelection(),selector=new UnitSelectionHandler(undefined,undefined,local,model,undefined,2,game.rules.npatchEdition,game);
        selector.selectSingleUnit(eng);
        const handler=DefaultActionHandler.factory({},model,selector,local,game.map,game,game.rules.audioVisual);
        const orders:any[]=[];handler.onOrder.subscribe(({orderType,target})=>{
            orders.push({type:orderType,id:target.obj?.id});actions.orderUnits([eng.id],orderType,target.obj.id);
        });
        const hover={tile:source.tile,gameObject:source};handler.update(hover,selector.getSelectedUnits(),false,{},false);
        const pointer=handler.getPointerType(false);
        if(mode!=="unowned"){
            handler.execute(hover,selector.getSelectedUnits(),ActionFilter.All,false,false,{});
            // Round-trip the genuine selected engineer + capture order.
            for(const out of queue.dequeueAll()){
                const input=factory.create((out as any).actionType);input.unserialize(out.serialize());queue.push(input);
            }
            wait(()=>source.owner===local&&!eng.isSpawned&&captured.length===1);
        }
        const capture=read();step(6);probe("in-flight active grant");step(22);const during=read();
        if(mode!=="unowned"){
            manager=otherTurns;hostile.orderUnits([firer.id],OrderType.Attack,source.id);
            wait(()=>source.isDestroyed&&destroyed.length===1);
        }
        const loss=read();step(35);const after=read();probe("settled after provider loss");
        return {mode,before,capture,during,loss,after,origin,trace,health,captured,destroyed,shots,orders,pointer,checkpoints,ids:{shop:source.id,eng:eng.id,air:air.id,missile:missile.id,ground:ground.id,foreign:foreign.id},
            type:[air.type,missile.type,ground.type,foreign.type],actualAircraft:air.type===ObjectType.Aircraft,
            missileFlag:missile.rules.missileSpawn,missileTrait:!!missile.missileSpawnTrait,allIndependent:!air.rules.spawned&&!foreign.rules.spawned,
            grantCount:local.getOwnedObjects().filter(o=>o.name==="WORKSHOP"&&o.isSpawned&&!o.isDestroyed).length,engConsumed:!eng.isSpawned};
    }finally{turns.dispose();otherTurns.dispose();game.dispose();}
}
