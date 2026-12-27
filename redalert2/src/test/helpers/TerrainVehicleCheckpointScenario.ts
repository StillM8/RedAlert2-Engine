import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {PointerType} from "@/engine/type/PointerType";
import {OrderType} from "@/game/order/OrderType";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {EventType} from "@/game/event/EventType";
import {DefaultActionHandler,ActionFilter} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {BuildStatus} from "@/game/gameobject/Building";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {SpeedType} from "@/game/type/SpeedType";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {BoxedVar} from "@/util/BoxedVar";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
export interface TerrainAccessConfig {passable?:string;buildable?:string;foot?:boolean;stock?:boolean;npatch?:boolean;occupied?:boolean;shape?:boolean;custom?:boolean;second?:boolean;mixed?:boolean;outside?:boolean;wall?:boolean;water?:boolean;waterTile?:boolean;ramp?:boolean;shortSight?:boolean;noManual?:boolean;partial?:boolean;crushable?:boolean;}
export function terrainVehicleCheckpointBattle(cfg:TerrainAccessConfig={},resume?:Replay){
    const rulesIni=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=5
CloseEnough=0
[BuildingTypes]
1=STATION
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
Power=100
Sight=${cfg.shortSight?1:12}
BaseNormal=yes
[STATION]
Strength=300
Cost=200
Owner=Indigo,Ochre
TechLevel=1
Prerequisite=DEPOT
Sight=5
Adjacent=6
BuildCat=Power
Factory=UnitType
Power=0
${cfg.wall?"Wall=yes":""}
${cfg.water?"WaterBound=yes":""}
[TerrainTypes]
0=GROVE
1=ROCK
2=BUILDGROVE
[GROVE]
Strength=300
SnowOccupationBits=${cfg.partial?1:7}
TemperateOccupationBits=${cfg.partial?1:7}
Crushable=${cfg.crushable?"yes":"no"}
${cfg.passable===undefined?"":"IsPassable="+cfg.passable}
${cfg.buildable===undefined?"":"CanBeBuiltOn="+cfg.buildable}
[BUILDGROVE]
Strength=300
SnowOccupationBits=7
TemperateOccupationBits=7
Crushable=no
IsPassable=no
CanBeBuiltOn=yes
[ROCK]
Strength=300
SnowOccupationBits=7
TemperateOccupationBits=7
[VehicleTypes]
1=DRIVER
[DRIVER]
Strength=200
Cost=100
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=${cfg.shortSight?1:12}
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
MoveToShroud=${cfg.shortSight?"no":"yes"}
NoManualMove=${cfg.noManual?"yes":"no"}
CanPassiveAquire=no
CanRetaliate=no
Primary=Probe
[InfantryTypes]
1=FOOT
[VehicleTypes]
2=SCOUT
[SCOUT]
Strength=100
Cost=75
Owner=Indigo,Ochre
TechLevel=1
Speed=7
ROT=8
Sight=5
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Prerequisite=STATION
BuildLimit=-2
CanPassiveAquire=no
[FOOT]
Strength=200
Cost=100
Owner=Indigo,Ochre
Speed=6
Sight=${cfg.shortSight?1:12}
SpeedType=Foot
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MoveToShroud=${cfg.shortSight?"no":"yes"}
NoManualMove=${cfg.noManual?"yes":"no"}
CanPassiveAquire=no
CanRetaliate=no
Primary=Probe
[Probe]
Damage=25
ROF=300
Range=10
Projectile=Flash
Warhead=DAMAGE
FireOnce=yes
[Flash]
Inviso=yes
AG=yes
[DAMAGE]
Wood=yes
Wall=yes
[Clear]
Wheel=100%
Track=100%
Foot=100%
[Water]
Track=0%
Wheel=0%
Foot=0%
Buildable=no`));
    const footprint=cfg.custom?"Custom\nFoundation.X=2\nFoundation.Y=2\nFoundation.0=0,0\nFoundation.1=1,0\nFoundation.2=0,1":cfg.shape?"2x2":"1x1";
    const artwork=art.clone().mergeWith(new IniFile(`[STATION]\nFoundation=${footprint}\n[DRIVER]\nVoxel=yes\n[FOOT]\n[GROVE]\n[ROCK]\n[BUILDGROVE]\n[SCOUT]\nVoxel=yes`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored terrain access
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
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,36,0,None,0,0,1,Guard,0,0,0,0,0
[Terrain]
22022=GROVE
24024=BUILDGROVE
24026=ROCK
${cfg.custom?"23023=ROCK\n22023="+(cfg.mixed?"ROCK":"GROVE"):cfg.second?"23023=ROCK":""}
${cfg.outside?"28030=GROVE":""}
[Units]
${cfg.foot?"":"0=Blue,DRIVER,256,19,22,0,Guard,None,0,0,0,0,0"}
${cfg.occupied?"1=Blue,DRIVER,256,23,22,0,Guard,None,0,0,0,0,0":""}
[Infantry]
${cfg.foot?"0=Blue,FOOT,256,19,22,1,Guard,0,None,0,0,0,0,0":""}
`);
    // Authored alternate tile image descriptors keep the tile itself water
    // or sloped rather than modifying a running world's terrain/occupancy.
    if(cfg.waterTile||cfg.ramp){for(const tile of map.tiles)if(tile.rx===22&&tile.ry===22)tile.tileNum=1;map.maxTileNum=1;}
    const terrain={getTileImage:(n:number)=>({terrainType:n===1&&cfg.waterTile?TerrainType.Water:TerrainType.Clear,rampType:n===1&&cfg.ramp?1:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Terrain,local.ini,standard,yes"),()=>rulesIni);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map,terrain,rulesIni,artwork,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"ares-authored",cfg.npatch?"extended-169":"none",cfg.stock?"none":"0.4.0.2");
    const local=game.getPlayerByName("Blue");game.init(local);game.start();
    const factory=new ActionFactory(),actionQueue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const actions=new ActionsApi(game as any,factory,actionQueue,local);
    const replay=new Replay();replay.gameOpts=game.gameOpts;if(resume)replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const turns=new SoloPlayTurnManager(game,local,actionQueue,undefined,new ReplayRecorder(game,replay),resume?{
        records:resume.actionRecords,untilTick:resume.finishedTick,actionFactory:factory,worldState:resume.worldState,extensionState:resume.extensionState,
        restoreExtensionState:state=>restoreExtensionState(game,state,{strict:true,superWeaponWorld:game})
    }:undefined);turns.init();
    const actor=local.getOwnedObjects().find(o=>o.name===(cfg.foot?"FOOT":"DRIVER"))!;
    const grove=game.world.getAllObjects().find(o=>o.isTerrain()&&o.tile.rx===22&&o.tile.ry===22)!;
    const model=game.getUnitSelection(),selector=new UnitSelectionHandler(undefined,undefined,local,model,undefined,2,cfg.npatch?"extended-169":"none",game);
    const mouse=DefaultActionHandler.factory({createTransientAnim:()=>{}},model,selector,local,game.map,game,game.rules.audioVisual);
    const selected=[actor],clicks:any[]=[],events:any[]=[];
    const pos=(o:any)=>[o.tile.rx,o.tile.ry];
    const readTerrain=(o:any)=>({id:o.id,name:o.name,at:pos(o),hp:o.healthTrait.getHitPoints(),spawned:o.isSpawned,world:game.world.hasObjectId(o.id),occupied:game.map.tileOccupation.isTileOccupiedBy(o.tile,o),dead:o.isDestroyed,disposed:o.isDisposed});
    const queue=local.production.getQueue(QueueType.Structures);
    game.events.subscribe(EventType.ObjectUnspawn,(e:any)=>{if(e.gameObject?.isTerrain?.())events.push({kind:"unspawn",id:e.gameObject.id,t:game.currentTick});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target?.isTerrain?.())events.push({kind:"destroy",id:e.target.id,t:game.currentTick});});
    game.events.subscribe(EventType.BuildingPlace,(e:any)=>events.push({kind:"place",id:e.target?.id??e.building?.id??null,t:game.currentTick}));
    game.events.subscribe(EventType.BuildingFailedPlace,(e:any)=>events.push({kind:"fail",t:game.currentTick}));
    const read=()=>({tick:game.currentTick,hash:game.getHash(),at:pos(actor),subcell:actor.position.desiredSubCell,task:actor.unitOrderTrait.getCurrentTask()?.constructor.name??null,
        terrain:readTerrain(grove),other:game.world.getAllObjects().filter(o=>o.isTerrain()&&o!==grove).map(readTerrain),wallet:local.credits,scores:[local.score,game.getPlayerByName("Amber").score],
        queue:QueueStatus[queue.status],ticket:queue.getFirst()?.creditsEach??null,building:local.getOwnedObjects().filter(o=>o.name==="STATION").map((o:any)=>({id:o.id,at:pos(o),paid:o.purchaseValue,status:BuildStatus[o.buildStatus]})),clicks:[...clicks],events:[...events]});
    const step=(n=1)=>{while(n-->0){if(!turns.doGameTurn(game.currentTick*turns.getTurnMillis()))throw Error("Turn failed");}};
    const wait=(p:()=>boolean,max=600)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error("Terrain scenario timed out "+JSON.stringify(read()));};
    selector.selectSingleUnit(actor);
    mouse.onOrder.subscribe(({orderType,target}:any)=>{clicks.push({order:OrderType[orderType],target:target.obj?.name??null,at:pos({tile:target.tile})});
        if(target.obj)actions.orderUnits(selected.map(o=>o.id),orderType,target.obj.id);else actions.orderUnits(selected.map(o=>o.id),orderType,target.tile.rx,target.tile.ry);});
    const terrainHover=()=>({gameObject:grove,tile:grove.tile});
    const cursor=(force=false)=>{mouse.update(terrainHover(),selected,false,force?{ctrlKey:true}:{});return PointerType[mouse.getPointerType(false)];};
    const click=(force=false)=>mouse.execute(terrainHover(),selected,ActionFilter.All,false,false,force?{ctrlKey:true}:{});
    const preview=(x=22,y=22,paidPlacement=true)=>{const tile=game.map.tiles.getByMapCoords(x,y),w=game.getConstructionWorker(local);return {can:w.canPlaceAt("STATION",tile,{normalizedTile:true,paidPlacement}),cells:w.getPlacementPreview("STATION",tile,{normalizedTile:true,paidPlacement})};};
    const scouts=()=>local.getOwnedObjects().filter(o=>o.name==="SCOUT") as any[];
    const station=()=>local.getOwnedObjects().find(o=>o.name==="STATION") as any;
    const buildGrove=game.world.getAllObjects().find(o=>o.isTerrain()&&o.name==="BUILDGROVE")!;
    const footQueue=local.production.getQueue(QueueType.Vehicles);
    const births:any[]=[];
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.owner===local&&e.target.name==="SCOUT")births.push({id:e.target.id,tick:game.currentTick,paid:e.target.purchaseValue});});
    const paidRead=()=>{const s=scouts().at(-1),h=station(),t=s?.unitOrderTrait.getCurrentTask();return {tick:game.currentTick,wallet:local.credits,
        initialScenery:readTerrain(grove),buildScenery:readTerrain(buildGrove),scores:[local.score,game.getPlayerByName("Amber").score],
        factory:h&&{id:h.id,at:pos(h),paid:h.purchaseValue,ready:h.buildStatus===BuildStatus.Ready,status:h.factoryTrait.status,member:h.factoryTrait.deliveringUnit?.id??null,
            rally:pos({tile:h.rallyTrait.getRallyPoint()})},member:s&&{id:s.id,price:s.purchaseValue,at:pos(s),hp:s.healthTrait.getHitPoints(),
            inside:h.factoryTrait.unitIsInsideFactory(s,h,game),task:t?.getDeterministicState(),move:s.moveTrait.captureState()},queue:footQueue.captureState(),
        history:local.captureBuildLimitState(),births:births.slice(),events:events.slice(),hash:game.getHash()};};
    return {game,local,actions,turns,replay,actor,grove,buildGrove,scouts,station,footQueue,births,paidRead,step,wait,read,cursor,click,preview,
        orderScout(){actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"SCOUT",1);},
        orderScoutMove(id:number,x:number,y:number){actions.orderUnits([id],OrderType.Move,x,y);},
        restore(s:unknown){restoreWorldState(game,s,{strict:true,createObject:(type,name)=>game.createObject(type,name),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t),unspawnObject:o=>game.restoreUnspawnedObject(o)});},
        repeat(s:unknown){const g=game as any,random=g.generateRandom,int=g.generateRandomInt;let draws=0;
            g.generateRandom=function(...args:any[]){draws++;return random.apply(this,args);};g.generateRandomInt=function(...args:any[]){draws++;return int.apply(this,args);};
            try{this.restore(s);this.restore(s);return draws;}finally{g.generateRandom=random;g.generateRandomInt=int;}},
        moveAway(){actions.orderUnits([actor.id],OrderType.Move,19,22);},
        moveTo(x:number,y:number){actions.orderUnits([actor.id],OrderType.Move,x,y);},
        settle(){wait(()=>!actor.unitOrderTrait.hasTasks()&&local.getOwnedObjects().filter(o=>o.name==="STATION").every((o:any)=>o.buildStatus===BuildStatus.Ready));return read();},
        snap(){const r=new Replay();Object.assign(r,{gameOpts:replay.gameOpts,actionRecords:replay.actionRecords.map(a=>({...a})),worldState:captureWorldState(game),extensionState:captureExtensionState(game)});r.finish(game.currentTick);return r.serialize();},
        state(){return {world:captureWorldState(game),extension:captureExtensionState(game),hash:game.getHash()};},
        shrouded:()=>game.mapShroudTrait.getPlayerShroud(local)!.isShrouded(grove.tile),
        speed:()=>game.map.terrain.getPassableSpeed(grove.tile,cfg.foot?SpeedType.Foot:SpeedType.Track,!!cfg.foot,false),
        obstacles:()=>game.map.terrain.findObstacles({tile:grove.tile,onBridge:false},actor).map(o=>({name:o.obj.name,static:o.static})),
        moveOnto(){actions.orderUnits([actor.id],OrderType.Move,22,22);},
        buy(){actions.queueForProduction(QueueType.Structures,ObjectType.Building,"STATION",1);wait(()=>queue.status===QueueStatus.Ready);return read();},
        place(x=22,y=22){actions.placeBuilding("STATION",x,y);step(2);return read();},
        dispose(){turns.dispose();game.dispose();}
    };
}
