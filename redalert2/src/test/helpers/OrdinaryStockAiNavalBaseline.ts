import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {ObjectType} from "@/engine/type/ObjectType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {AiDifficulty} from "@/game/gameopts/GameOpts";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionType} from "@/game/action/ActionType";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {FactoryType} from "@/game/rules/TechnoRules";
import {BuildStatus} from "@/game/gameobject/Building";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EventType} from "@/game/event/EventType";
import {SpeedType} from "@/game/type/SpeedType";
import {version} from "@/version";
import {composeOrdinaryNavalAiReplayIdentity} from "@/game/gameopts/OrdinaryNavalAiPolicy";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export type AiNavalBaselineSide="allied"|"soviet";
export type AiNavalBaselineMode="no-yard"|"ready-yard"|"land-only"|"unsupported"|"no-berth"|"human-yard";
export type AiNavalBaselineScenario={side:AiNavalBaselineSide; mode:AiNavalBaselineMode; policy?:unknown; bank?:number; shipTech?:number; buildLimit?:number; landLimit?:number; buildupTime?:number; hullVariant?:"spawner"|"underwater"|"passenger"};
const YARD_PRICE=200,SHIP_PRICE=150,LAND_PRICE=80,BANK=4000;
const TICKS=320, SEED=71, STAMP=1;
function assert(p:unknown,why:string):asserts p {if(!p)throw Error("Authored actual AI naval fixture HOLD: "+why);}
function makeGame({side,mode,policy,bank=BANK,shipTech=1,buildLimit=2,landLimit=1,buildupTime=0.05,hullVariant}:AiNavalBaselineScenario, replayMode?:"viewer"|"resume", replay?:Replay, captureSnapshot=false){
    const viewer=replayMode==="viewer";
    const allied=side==="allied", yard=allied?"GAYARD":"NAYARD", ship=allied?"DEST":"HYD",
        war=allied?"GAWEAP":"NAWEAP",ref=allied?"GAREFN":"NAREFN",land=allied?"MTNK":"HTNK",
        house=allied?"Indigo":"Ochre",aiCountry=allied?0:1,humanCountry=mode==="human-yard"?aiCountry:allied?1:0;
    const hasYard=mode==="ready-yard"||mode==="unsupported"||mode==="no-berth";
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=5
BuildupTime=${buildupTime}
MultipleFactory=1
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=11
Power=600
Strength=5000
TechLevel=-1
[VAN]
TechLevel=-1
[MECHANIC]
TechLevel=-1
[BuildingTypes]
1=${yard}
2=${war}
3=${ref}
[${yard}]
Owner=${house}
Strength=1000
Cost=${YARD_PRICE}
TechLevel=1
BuildCat=Tech
Factory=UnitType
Naval=yes
WaterBound=yes
BaseNormal=yes
Adjacent=8
Sight=10
Power=-20
Prerequisite=DEPOT
[${war}]
Owner=${house}
Strength=1000
Cost=200
TechLevel=-1
Factory=UnitType
WeaponsFactory=yes
BaseNormal=yes
Sight=10
[${ref}]
Owner=${house}
Strength=1000
Cost=200
TechLevel=-1
Refinery=yes
BaseNormal=yes
Sight=10
[VehicleTypes]
1=${ship}
2=${land}
[${ship}]
Owner=${house}
Strength=200
Cost=${SHIP_PRICE}
TechLevel=${shipTech}
BuildLimit=${buildLimit}
Prerequisite=${yard}
Armor=steel
Speed=7
ROT=8
Sight=8
Naval=yes
MovementZone=Water
SpeedType=Float
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Selectable=yes
IsSelectableCombatant=yes
Primary=SeaProbe
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
[${land}]
Owner=${house}
Strength=150
Cost=${LAND_PRICE}
TechLevel=1
BuildLimit=${landLimit}
Prerequisite=${war}
Armor=steel
Speed=6
ROT=8
Sight=8
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Selectable=yes
IsSelectableCombatant=yes
Primary=LandProbe
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
[SeaProbe]
Range=4
Damage=1
ROF=60
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[LandProbe]
Range=4
Damage=1
ROF=60
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[TestInstant]
Inviso=yes
AG=yes
[Clear]
Track=100%
Wheel=100%
Foot=100%
Float=0%
Buildable=yes
[Water]
Float=100%
Track=0%
Wheel=0%
Foot=0%`));
    if(hullVariant==="spawner")cfg.mergeWith(new IniFile(`[${ship}]
Spawns=TESTNAVALFLYER
SpawnsNumber=1
SpawnRegenRate=600
SpawnReloadRate=5
[SeaProbe]
Spawner=yes
[AircraftTypes]
0=TESTNAVALFLYER
[TESTNAVALFLYER]
Owner=${house}
Strength=40
Cost=120
TechLevel=-1
Armor=steel
Speed=12
ROT=15
Sight=8
Landable=yes
AirportBound=no
MovementZone=Fly
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
Spawned=yes
Trainable=no
Primary=LandProbe`));
    else if(hullVariant==="underwater") cfg.mergeWith(new IniFile(`[${ship}]\nUnderwater=yes`));
    else if(hullVariant==="passenger") cfg.mergeWith(new IniFile(`[${ship}]\nPassengers=1`));
    const gfx=art.clone().mergeWith(new IniFile(`[${yard}]\nFoundation=4x4\n[${war}]\nFoundation=3x2\n[${ref}]\nFoundation=1x1\n[${ship}]\nVoxel=yes\n[${land}]\nVoxel=yes`));
    if(hullVariant==="spawner")gfx.mergeWith(new IniFile("[TESTNAVALFLYER]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored ordinary AI naval production baseline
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
0=19017
1=20029
[Structures]
0=Blue,DEPOT,256,17,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Spawn2,DEPOT,256,29,20,0,None,0,0,1,Guard,0,0,0,0,0
2=Spawn2,${war},256,26,20,0,None,0,0,1,Guard,0,0,0,0,0
3=Spawn2,${ref},256,30,19,0,None,0,0,1,Guard,0,0,0,0,0
${hasYard||mode==="human-yard"?`4=${hasYard?"Spawn2":"Blue"},${yard},256,27,24,0,None,0,0,1,Guard,0,0,0,0,0`:""}`);
    // Author the terrain fixture before world initialization, not by changing
    // live terrain / shroud / occupancy. Generous adjacent water and exit strip.
    if(mode!=="land-only")for(const t of map.tiles)if(mode==="no-berth"?t.rx>=27&&t.rx<31&&t.ry>=24&&t.ry<28:t.rx>=20&&t.rx<=34&&t.ry>=23&&t.ry<=29)t.tileNum=1;
    const waterCells=map.tiles.filter(t=>t.tileNum===1).length;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Authored Standard,fixture.ini,standard,yes\n[ManBattle]\n8=Unsupported,Authored mode control,fixture.ini,naval,yes"),()=>cfg);
    const opts=replay?JSON.parse(JSON.stringify(replay.gameOpts)):{gameSpeed:5,gameMode:mode==="unsupported"?8:1,credits:bank,unitCount:0,maxSlots:2,
        shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers:[{name:"Blue",countryId:humanCountry,colorId:0,startPos:0,teamId:0}],
        aiPlayers:[{countryId:aiCountry,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Normal}],
        ...(policy===undefined?{}:{ordinaryNavalAi:policy,offlineSkirmishContentIdentity:"prepared-v1",mapDigest:"authored-ai-naval-fixture"})};
    const processed:string[]=[];
    const game=GameFactory.create(map as any,terrain,cfg,gfx,new IniFile(),new IniFile(),[],SEED,STAMP,opts as any,modes,true,{},undefined,
        new BoxedVar(false),new BoxedVar(-1),{debug:(text:string)=>processed.push(text)},"legacy","none","none");
    const local=game.getPlayerByName("Blue"),bot=game.getPlayerByName(game.getAiPlayerName(opts.aiPlayers[0]));
    game.init(viewer?undefined:local);game.start();
    const manager=game.botManager as any,adapter=manager.bots.get(bot),botQueue=manager.actionQueue as ActionQueue;
    assert(bot.isAi&&bot.aiDifficulty===AiDifficulty.Normal&&(adapter as any)?.innerBot?.profile?.id==="normal"&&
        botQueue instanceof ActionQueue,"canonical actual built-in Normal AI, not a stub");
    const factory=new ActionFactory(),input=new ActionQueue();new ActionFactoryReg().register(factory,game,viewer?undefined:local.name);
    const record=replay??new Replay();
    if(!replay){record.gameOpts=opts;record.gameId=String(SEED);record.gameTimestamp=STAMP;record.timestamp=0;record.name="Authored AI naval baseline";record.engineVersion=version;record.modHash=composeOrdinaryNavalAiReplayIdentity("authored-ai-naval-baseline",opts);}
    const restoreCalls={world:0,extension:0};
    const restoreWorld=(payload:unknown)=>{restoreCalls.world++;restoreWorldState(game,payload,{strict:true,
        createObject:(type,name)=>game.createObject(type,name),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t),
        unspawnObject:o=>game.restoreUnspawnedObject(o)});};
    const restoreExtension=(payload:unknown)=>{restoreCalls.extension++;restoreExtensionState(game,payload,{strict:true,superWeaponWorld:game,
        ...(viewer?{pendingSelectionPolicy:"viewer" as const}:{})});};
    const turns=viewer?new ReplayTurnManager(game,record,factory,undefined,restoreExtension,restoreWorld):
        new SoloPlayTurnManager(game,local,input,undefined,replayMode?undefined:new ReplayRecorder(game,record),
            replayMode==="resume"?{records:record.actionRecords,hashCheckpoints:record.hashCheckpoints,untilTick:record.finishedTick,actionFactory:factory,
              worldState:record.worldState,extensionState:record.extensionState,restoreWorldState:restoreWorld,restoreExtensionState:restoreExtension}:undefined);
    turns.init();
    const structures=bot.production.getQueue(QueueType.Structures), ships=bot.production.getQueue(QueueType.Ships),vehicles=bot.production.getQueue(QueueType.Vehicles);
    const yardRules=game.rules.getBuilding(yard);
    const worker=game.getConstructionWorker(bot),anchor=game.map.tiles.getByMapCoords(27,24)!;
    const getOwned=(name:string)=>bot.getOwnedObjects().filter(o=>o.name===name);
    const available=(type:QueueType)=>bot.production.getAvailableObjects().filter(o=>bot.production.getQueueTypeForObject(o)===type).map(o=>o.name).sort();
    const footprint=[] as {rx:number,ry:number,float:boolean,clear:boolean}[];
    const exits=[] as {rx:number,ry:number,float:boolean,clear:boolean}[];
    for(let x=26;x<=31;x++)for(let y=23;y<=28;y++){
        const tile=game.map.tiles.getByMapCoords(x,y);
        if(!tile)continue;
        const entry={rx:x,ry:y,float:game.rules.getLandRules(tile.landType).getSpeedModifier(SpeedType.Float)>0,clear:game.map.getGroundObjectsOnTile(tile).length===0};
        if(x>=27&&x<31&&y>=24&&y<28)footprint.push(entry);else exits.push(entry);
    }
    const existing=getOwned(yard)[0];
    const initial={mode:game.gameOpts.gameMode,modeType:game.gameModeType,country:bot.country.name,ai:bot.isAi,difficulty:bot.aiDifficulty,
        credits:bot.credits,lowPower:bot.powerTrait.isLowPower(),yardFactory:yardRules.factory,
        hull:{spawns:game.rules.getObject(ship,ObjectType.Vehicle).spawns,underwater:game.rules.getObject(ship,ObjectType.Vehicle).underwater,
            passengers:game.rules.getObject(ship,ObjectType.Vehicle).passengers},
        waterCells,canPlace:worker.canPlaceAt(yard,anchor,{normalizedTile:true,paidPlacement:false}),
        legalFootprint:footprint,freeFloatBerths:exits.filter(e=>e.float&&e.clear),existing:existing?{id:existing.id,status:existing.buildStatus,factory:existing.factoryTrait?.type}:null,
        structures:available(QueueType.Structures),ships:available(QueueType.Ships),vehicles:available(QueueType.Vehicles)};
    const births:any[]=[],placements:any[]=[],humanBirths:any[]=[];
    const humanApi=new ActionsApi(game as any,factory,input,local);
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{
        if(e.target.owner!==bot&&e.target.owner!==local)return;
        (e.target.owner===bot?births:humanBirths).push({tick:game.currentTick,id:e.target.id,name:e.target.name,paid:e.paid,purchaseValue:e.target.purchaseValue,
            tile:[e.target.tile.rx,e.target.tile.ry],float:game.map.terrain.getPassableSpeed(e.target.tile,SpeedType.Float,false,false)>0});
    });
    game.events.subscribe(EventType.BuildingPlace,(e:any)=>{if(e.target.owner===bot)placements.push({tick:game.currentTick,id:e.target.id,name:e.target.name,purchaseValue:e.target.purchaseValue,tile:[e.placementTile.rx,e.placementTile.ry]});});
    const queueData=(q:any)=>({status:q.status,size:q.currentSize,items:q.getAll().map((it:any)=>[it.rules.name,it.quantity,it.creditsSpent,it.creditsEach])});
    const pending:any[]=[],hashes:number[]=[],queues:any[]=[];
    let readyWitness:any,landCoreWitness:any,readyTicks=0;
    const step=()=>{
        if(mode==="human-yard"&&!replayMode&&game.currentTick===50){
            assert(local.production.getAvailableObjects().some(o=>o.name===ship),"human genuinely offered same paid ordinary ship");
            humanApi.queueForProduction(QueueType.Ships,ship,ObjectType.Vehicle,1);
        }
        const ordered=botQueue.peekAll().map((a:any)=>({type:a.actionType,owner:game.getPlayerNumber(a.player),bytes:Array.from(a.serialize()),print:a.print?.()}));
        if(ordered.length)pending.push({tick:game.currentTick,ordered});
        turns.doGameTurn(game.currentTick*turns.getTurnMillis());hashes.push(game.getHash());
        const state={tick:game.currentTick,credits:bot.credits,structures:queueData(structures),ships:queueData(ships),vehicles:queueData(vehicles)};
        if(!queues.length||JSON.stringify({...state,tick:0})!==JSON.stringify({...queues.at(-1),tick:0}))queues.push(state);
        if(!landCoreWitness&&["DEPOT",war,ref].every(name=>getOwned(name).some((o:any)=>o.buildStatus===BuildStatus.Ready))){
            landCoreWitness={tick:game.currentTick,credits:bot.credits,lowPower:bot.powerTrait.isLowPower(),yardAvailable:available(QueueType.Structures).includes(yard),
                canPlace:worker.canPlaceAt(yard,anchor,{normalizedTile:true,paidPlacement:false})};
        }
        if(existing?.buildStatus===BuildStatus.Ready){
            readyTicks++;
            if(!readyWitness){
                const rally=existing.rallyTrait?.getRallyPoint();
                const internal=rally&&existing.factoryTrait.computeInternalRallyPoint(existing,FactoryType.NavalUnitType,rally,game.map);
                const legal=internal&&existing.rallyTrait.findOrdinaryNavalSpawnTile(internal,game.map,existing.tile.z);
                readyWitness={tick:game.currentTick,credits:bot.credits,shipAvailable:available(QueueType.Ships).includes(ship),status:existing.buildStatus,
                    factory:existing.factoryTrait.type,launchCell:legal?[legal.rx,legal.ry]:null,launchFloat:!!legal&&game.map.terrain.getPassableSpeed(legal,SpeedType.Float,false,false)>0,
                    queue:queueData(ships)};
            }
        }
    };
    try{
        assert(initial.credits===bank&&!initial.lowPower&&initial.yardFactory===FactoryType.NavalUnitType&&initial.vehicles.includes(land),"initial real funded land core and naval factory type");
        assert(game.getCombatants().length===2,"ordinary living human + AI match");
        if(mode==="no-yard"){assert(initial.structures.includes(yard)&&initial.canPlace&&footprint.length===16&&footprint.every(t=>t.float&&t.clear)&&initial.freeFloatBerths.length>=2,
            "stock-name authored yard really offered and ordinary legal, all16 float cells + exterior berth");}
        if(mode==="land-only"){assert(!initial.canPlace&&waterCells===0&&initial.structures.includes(yard),"offered yard but no legal water");}
        if(hasYard){assert(initial.existing?.factory===FactoryType.NavalUnitType&&(initial.ships.includes(ship)===(shipTech!==-1))&&footprint.length===16&&footprint.every(t=>t.float)&&(mode==="no-berth"?initial.freeFloatBerths.length===0:initial.freeFloatBerths.length>=2),
            "preplaced ordinary naval factory, available normal paid ship, Float water and free berth: "+JSON.stringify(initial));}
        for(let i=0;i<TICKS;i++)step();
        assert(landCoreWitness&&!landCoreWitness.lowPower&&landCoreWitness.credits>=Math.min(2000,bank-80),"normal own land core completed buildup with spare funds");
        if(mode==="no-yard")assert(landCoreWitness.yardAvailable&&landCoreWitness.canPlace,"normal ready land core still has actual legal paid yard offer/site");
        if(hasYard)assert(readyWitness?.status===BuildStatus.Ready&&readyWitness.factory===FactoryType.NavalUnitType&&readyWitness.shipAvailable===(shipTech!==-1)&&readyWitness.launchFloat===(mode!=="no-berth")&&readyWitness.credits>=Math.min(2000,bank-80)&&readyTicks>=240,
            "actual ready operational naval yard and real legal launch tile observed for sustained spare-funds window: "+JSON.stringify({readyWitness,readyTicks}));
        if(!replayMode){
            if(captureSnapshot){record.worldState=captureWorldState(game);record.extensionState=captureExtensionState(game);}
            record.finish(game.currentTick);
        }
        if(viewer&&record.worldState!==undefined){
            const frontier=game.currentTick;
            assert(turns.doGameTurn(frontier*turns.getTurnMillis())===false&&game.currentTick===frontier,
                "viewer applies real strict snapshot at committed frontier without extra tick");
        }
        const queueCommands=pending.flatMap(frame=>frame.ordered.filter((a:any)=>a.type===ActionType.UpdateQueue&&a.bytes[1]===0).map((a:any)=>({tick:frame.tick,queue:a.bytes[0],owner:a.owner,command:a.print})));
        const result={initial, final:{tick:game.currentTick,credits:bot.credits,shipsAvailable:available(QueueType.Ships),
            ownedYards:getOwned(yard).length,ownedShips:getOwned(ship).length,ownedLand:getOwned(land).length,
            humanShips:local.getOwnedObjects().filter(o=>o.name===ship).length,humanCredits:local.credits},
            yard,ship,land,readyWitness,readyTicks,landCoreWitness,processed,pending,queueCommands,queues,births,humanBirths,placements,hashes,
            finalHash:game.getHash(),restoreCalls,
            replay:{engineVersion:record.engineVersion,actions:record.actionRecords.length,checkpoints:record.hashCheckpoints.map(h=>({...h})),finishedTick:record.finishedTick,
            policyMarkerPresent:"ordinaryNavalAi" in record.gameOpts,policy:record.gameOpts.ordinaryNavalAi}};
        return {result,replay:record};
    }finally{turns.dispose();game.dispose();}
}
export function observeAiNavalBaseline(s:AiNavalBaselineScenario, replay?:Replay, replayMode:"viewer"|"resume"="viewer", captureSnapshot=false){
    return makeGame(s,replay?replayMode:undefined,replay,captureSnapshot);
}
