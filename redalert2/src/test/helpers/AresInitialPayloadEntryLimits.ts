import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {FactoryStatus} from "@/game/gameobject/trait/FactoryTrait";
import {startAuthoredNpatchSkirmish} from "@/test/helpers/AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";

export const payloadCases=["unrestricted","allow-only","disallowed","overcapacity","oversize","size-occupied",
    "filtered-overcapacity","filtered-oversize","filtered-size-occupied","filtered-seat","mixed-types","invalid-types","no-manual-enter","none"] as const;
export type PayloadCase=typeof payloadCases[number];
export function runInitialPayloadEntryLimits(mode:PayloadCase){
    const oversized=mode==="oversize"||mode==="filtered-oversize";
    const sizeCost=mode==="size-occupied"||mode==="filtered-size-occupied"||mode==="filtered-seat";
    const overflow=mode==="overcapacity"||mode==="filtered-overcapacity";
    const filtered=mode==="allow-only"||mode==="mixed-types"||mode==="invalid-types"||mode.startsWith("filtered-");
    const cargo=mode==="mixed-types"?"RIDER,CART,WORKER":mode==="invalid-types"?"DEPOT,MISSING,RECURSIVE,RIDER":"RIDER";
    const counts=mode==="mixed-types"?"1,1,1":mode==="invalid-types"?"1,1,1,2":overflow?"4":"2";
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.03
MaximumQueuedObjects=4
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Power=100
TechLevel=-1
Sight=12
[BuildingTypes]
1=FIELD
[FIELD]
Factory=UnitType
WeaponsFactory=yes
Owner=Indigo,Ochre
Strength=300
Cost=150
TechLevel=-1
Sight=8
[VehicleTypes]
1=CARRIER
2=CART
3=RECURSIVE
[CART]
Strength=100
Speed=6
ROT=10
Owner=Indigo,Ochre
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Size=1
CanPassiveAquire=no
[RECURSIVE]
Strength=100
Speed=6
ROT=10
Owner=Indigo,Ochre
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Size=1
Passengers=1
SizeLimit=1
InitialPayload.Types=WORKER
[CARRIER]
Strength=200
Cost=100
Speed=6
ROT=10
TechLevel=1
Owner=Indigo,Ochre
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Passengers=3
SizeLimit=${sizeCost?2:1}
${mode==="none"?"":`InitialPayload.Types=${cargo}\nInitialPayload.Nums=${counts}`}
${mode==="filtered-seat"?"Passengers.BySize=no":""}
${mode==="no-manual-enter"?"NoManualEnter=yes":""}
CanPassiveAquire=no
${filtered?"Passengers.Allowed=WORKER":mode==="disallowed"?"Passengers.Allowed=RIDER,WORKER\nPassengers.Disallowed=RIDER":""}
[InfantryTypes]
1=RIDER
2=WORKER
[RIDER]
Strength=100
Speed=6
Sight=6
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Size=${oversized||sizeCost?2:1}
TechLevel=1
CanPassiveAquire=no
[WORKER]
Strength=100
Speed=6
Sight=6
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Size=1
TechLevel=1
CanPassiveAquire=no
[Clear]
Track=100%`));
    graphics.mergeWith(new IniFile("[FIELD]\nFoundation=2x2\n[CARRIER]\nVoxel=yes\n[RIDER]\n[WORKER]\n[CART]\nVoxel=yes\n[RECURSIVE]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored preloaded carrier entry filters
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
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Blue,FIELD,256,25,24,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,CARRIER,256,22,22,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,RIDER,256,20,22,1,Guard,0,None,0,0,0,0,0
1=Blue,WORKER,256,21,21,1,Guard,0,None,0,0,0,0,0
2=Amber,WORKER,256,23,20,1,Guard,0,None,0,0,0,0,0`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics);
    const placed=local.getOwnedObjects().find(o=>o.name==="CARRIER")! as any;
    const rider=local.getOwnedObjects().find(o=>o.name==="RIDER")! as any;
    const worker=local.getOwnedObjects().find(o=>o.name==="WORKER")! as any;
    const field=local.getOwnedObjects().find(o=>o.name==="FIELD")! as any;
    const enemy=game.getPlayerByName("Amber"),hostile=enemy.getOwnedObjects().find(o=>o.name==="WORKER")! as any;
    const ef=new ActionFactory(),eq=new ActionQueue();new ActionFactoryReg().register(ef,game,enemy.name);
    const enemyTurns=new SoloPlayTurnManager(game,enemy,eq,undefined,{recordActions(){}});enemyTurns.init();
    const enemyActions=new ActionsApi(game as any,ef,eq,enemy);
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const step=(n:number)=>{while(n-->0)tick();};
    const enemyStep=(n:number)=>{while(n-->0)enemyTurns.doGameTurn(game.currentTick*enemyTurns.getTurnMillis());};
    const wait=(fn:()=>boolean,msg:string,n=900)=>{while(!fn()&&n-->0)tick();if(!fn())throw Error(msg)};
    const roster=(host:any)=>host.transportTrait.units.map((u:any)=>({id:u.id,name:u.name,owner:u.owner?.name,limbo:u.limboData?.inTransport??false,spawned:u.isSpawned,owned:local.getOwnedObjects(true).includes(u),inWorld:game.world.hasObjectId(u.id)}));
    let paid:any;
    let paidAtBirth:any[]=[];
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.name==="CARRIER"&&e.target.owner===local){paid=e.target;paidAtBirth=roster(paid);}});
    try {
        const initial=roster(placed);
        const initialOwned=local.getOwnedObjects(true).map((o:any)=>({id:o.id,name:o.name,limbo:!!o.limboData}));
        const initialOwnedIds=local.getOwnedObjects(true).filter((o:any)=>o.name==="RIDER").map((o:any)=>o.id);
        step(30);
        const hostileVisible=game.mapShroudTrait.getPlayerShroud(enemy)?.isShrouded(placed.tile,placed.tileElevation)===false;
        enemyActions.orderUnits([hostile.id],OrderType.EnterTransport,placed.id);enemyStep(180);
        const hostileAfter={spawned:hostile.isSpawned,owner:hostile.owner?.name,boarded:roster(placed).some((u:any)=>u.id===hostile.id),tile:[hostile.tile.rx,hostile.tile.ry]};
        actions.orderUnits([rider.id],OrderType.EnterTransport,placed.id);step(180);
        const afterRider=roster(placed),riderBoarded=afterRider.some((u:any)=>u.id===rider.id);
        actions.orderUnits([worker.id],OrderType.EnterTransport,placed.id);step(180);
        const afterWorker=roster(placed),workerBoarded=afterWorker.some((u:any)=>u.id===worker.id);
        actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"CARRIER",1);
        wait(()=>paid!==undefined,"Paid factory output didn't spawn");
        wait(()=>field.factoryTrait.status===FactoryStatus.Idle,"Paid carrier failed exit");
        const paidCargo=roster(paid),credits=local.credits;
        const paidOwned=local.getOwnedObjects(true).map((o:any)=>({id:o.id,name:o.name,limbo:!!o.limboData}));
        const payloadRefs=paid.transportTrait.units.slice();
        actions.orderUnits([paid.id],OrderType.DeploySelected);
        step(250);
        const afterUnload=roster(paid),unloaded=payloadRefs.map((u:any)=>({id:u.id,name:u.name,owner:u.owner?.name,live:u.isSpawned&&!u.isDestroyed&&game.world.hasObjectId(u.id),limbo:!!u.limboData,tile:[u.tile?.rx,u.tile?.ry]}));
        const settledOwned=local.getOwnedObjects(true).map((o:any)=>({id:o.id,name:o.name,limbo:!!o.limboData}));
        const released=payloadRefs.find((u:any)=>u.name==="RIDER");
        let reentry:null|{id:number;boarded:boolean;live:boolean;owner:string}=null;
        if(released){
            actions.orderUnits([released.id],OrderType.EnterTransport,paid.id);
            step(180);
            reentry={id:released.id,boarded:roster(paid).some((u:any)=>u.id===released.id),live:!released.isDestroyed&&!released.isDisposed,owner:released.owner?.name};
        }
        return {mode,initial,initialOwned,initialOwnedIds,hostileVisible,hostileAfter,riderBoarded,afterRider,workerBoarded,afterWorker,paidAtBirth,paidCargo,paidOwned,credits,afterUnload,unloaded,settledOwned,reentry};
    }finally{enemyTurns.dispose();turns.dispose();game.dispose();}
}
