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
import {OrderType} from "@/game/order/OrderType";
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
export type AiNavalBaselineMode="no-yard"|"ready-yard"|"land-only"|"unsupported"|"no-berth"|"human-yard"|"no-yard-no-berth"|"moving-berth"|"blocked-yard"|"income-dead"|"income-temporary"|"armory-yard";
export type AiNavalBaselineScenario={side:AiNavalBaselineSide; mode:AiNavalBaselineMode; policy?:unknown; bank?:number; shipTech?:number; buildLimit?:number; landLimit?:number; landTech?:number; buildupTime?:number; yardTech?:number; yardLimit?:number; yardPower?:number; yardAdjacent?:number; yardForbidden?:boolean; corePower?:number; coreSight?:number; ticks?:number; omitRefinery?:boolean; existingCloning?:boolean; yardCloning?:boolean; hullVariant?:"spawner"|"underwater"|"passenger"|"ship"};
const YARD_PRICE=200,SHIP_PRICE=150,LAND_PRICE=80,BANK=4000;
const TICKS=320, SEED=71, STAMP=1;
function assert(p:unknown,why:string):asserts p {if(!p)throw Error("Authored actual AI naval fixture HOLD: "+why);}
function makeGame({side,mode,policy,bank=BANK,shipTech=1,buildLimit=2,landLimit=1,landTech=1,buildupTime=0.05,yardTech=1,yardLimit,yardPower=-20,yardAdjacent=8,yardForbidden=false,corePower=600,coreSight,ticks=TICKS,omitRefinery=false,existingCloning=false,yardCloning=false,hullVariant}:AiNavalBaselineScenario, replayMode?:"viewer"|"resume", replay?:Replay, captureSnapshot=false){
    const viewer=replayMode==="viewer";
    const allied=side==="allied", yard=allied?"GAYARD":"NAYARD", ship=allied?"DEST":"HYD",
        war=allied?"GAWEAP":"NAWEAP",ref=allied?"GAREFN":"NAREFN",land=allied?"MTNK":"HTNK",
        house=allied?"Indigo":"Ochre",aiCountry=allied?0:1,humanCountry=mode==="human-yard"?aiCountry:allied?1:0;
    const hasYard=mode==="ready-yard"||mode==="unsupported"||mode==="no-berth";
    const incomeCase=mode==="income-dead"||mode==="income-temporary";
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=5
BuildupTime=${buildupTime}
MultipleFactory=1
${incomeCase?"SpyMoneyStealPercent=1":""}
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=${coreSight??11}
Power=${corePower}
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
TechLevel=${yardTech}
${yardLimit===undefined?"":"BuildLimit="+yardLimit}
${yardForbidden?"ForbiddenHouses="+house:""}
BuildCat=${mode==="armory-yard"?"Combat":"Tech"}
Factory=UnitType
Naval=yes
WaterBound=yes
${yardCloning?"Cloning=yes":""}
BaseNormal=yes
Adjacent=${yardAdjacent}
Sight=10
Power=${yardPower}
Prerequisite=DEPOT
[${war}]
Owner=${house}
Strength=1000
Cost=200
TechLevel=-1
Factory=UnitType
WeaponsFactory=yes
BaseNormal=yes
Sight=${coreSight??10}
[${ref}]
Owner=${house}
Strength=1000
Cost=${incomeCase?50:200}
TechLevel=${incomeCase?1:-1}
${incomeCase?"BuildLimit=1\nStorage=100\nSpyable=yes\nAdjacent=8\nBuildCat=Tech":""}
${mode==="income-temporary"?"ProduceCashAmount=1000\nProduceCashDelay=110":""}
Refinery=yes
BaseNormal=yes
Sight=${coreSight??10}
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
TechLevel=${landTech}
BuildLimit=${landLimit}
Prerequisite=${war}
Armor=steel
Speed=6
ROT=8
Sight=${coreSight??8}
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
    if(existingCloning)cfg.mergeWith(new IniFile(`[BuildingTypes]
20=CLONEPROBE
[CLONEPROBE]
Owner=${house}
Strength=1000
TechLevel=-1
Cloning=yes
Factory=InfantryType
BaseNormal=yes
Sight=10`));
    if(incomeCase)cfg.mergeWith(new IniFile(`[InfantryTypes]
20=SPYPROBE
[SPYPROBE]
Owner=Indigo,Ochre
Strength=100
Cost=120
TechLevel=-1
Speed=6
Sight=12
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Agent=yes
Infiltrate=yes
Selectable=yes
CanPassiveAquire=no
CanRetaliate=no
[VehicleTypes]
20=RAIDPROBE
[RAIDPROBE]
Owner=Indigo,Ochre
Strength=5000
TechLevel=-1
Cost=200
Speed=6
ROT=8
Sight=12
Armor=steel
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Selectable=yes
IsSelectableCombatant=yes
Primary=RaidProbeWeapon
CanPassiveAquire=no
CanRetaliate=no
[RaidProbeWeapon]
Range=6
Damage=2000
ROF=60
Speed=100
Projectile=TestInstant
Warhead=DAMAGE`));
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
    else if(hullVariant==="ship") cfg.mergeWith(new IniFile(`[${ship}]\nLocomotor={2BEA74E1-7CCA-11d3-BE14-00104B62A16C}`));
    const gfx=art.clone().mergeWith(new IniFile(`[${yard}]\nFoundation=4x4\n[${war}]\nFoundation=3x2\n[${ref}]\nFoundation=1x1\n[${ship}]\nVoxel=yes\n[${land}]\nVoxel=yes`));
    if(existingCloning)gfx.mergeWith(new IniFile("[CLONEPROBE]\nFoundation=1x1"));
    if(incomeCase)gfx.mergeWith(new IniFile("[RAIDPROBE]\nVoxel=yes"));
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
${omitRefinery?"":`3=Spawn2,${ref},256,30,19,0,None,0,0,1,Guard,0,0,0,0,0`}
${hasYard||mode==="human-yard"?`4=${hasYard?"Spawn2":"Blue"},${yard},256,27,24,0,None,0,0,1,Guard,0,0,0,0,0`:""}
${existingCloning?"5=Spawn2,CLONEPROBE,256,25,19,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Infantry]
${incomeCase?"0=Blue,SPYPROBE,256,30,18,0,Guard,0,None,0,0,0,0":""}
[Units]
${incomeCase?"1=Blue,RAIDPROBE,256,32,19,0,Guard,None,0,0,0,0,0,0":""}
${mode==="moving-berth"?`0=Blue,${ship},256,30,28,0,Guard,None,0,0,0,0,0,0`:mode==="blocked-yard"?`0=Blue,${ship},256,33,25,0,Guard,None,0,0,0,0,0,0`:""}`);
    // Author the terrain fixture before world initialization, not by changing
    // live terrain / shroud / occupancy. Generous adjacent water and exit strip.
    if(mode!=="land-only")for(const t of map.tiles){
        const pocket=t.rx>=27&&t.rx<31&&t.ry>=24&&t.ry<28;
        if ((mode==="no-berth"||mode==="no-yard-no-berth"||mode==="armory-yard")?pocket:
            mode==="blocked-yard"?(pocket||(t.ry===25&&t.rx>=31&&t.rx<=33)):
                t.rx>=20&&t.rx<=34&&t.ry>=23&&t.ry<=29) t.tileNum=1;
    }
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
            passengers:game.rules.getObject(ship,ObjectType.Vehicle).passengers,
            ...(hullVariant==="ship"?{locomotor:game.rules.getObject(ship,ObjectType.Vehicle).locomotor}:{})},
        waterCells,canPlace:worker.canPlaceAt(yard,anchor,{normalizedTile:true,paidPlacement:false}),
        legalFootprint:footprint,freeFloatBerths:exits.filter(e=>e.float&&e.clear),existing:existing?{id:existing.id,status:existing.buildStatus,factory:existing.factoryTrait?.type}:null,
        structures:available(QueueType.Structures),ships:available(QueueType.Ships),vehicles:available(QueueType.Vehicles)};
    const births:any[]=[],placements:any[]=[],humanBirths:any[]=[];
    const humanApi=new ActionsApi(game as any,factory,input,local);
    const fixtureBotApi=mode==="armory-yard"?new ActionsApi(game as any,factory,botQueue,bot):undefined;
    const armory=bot.production.getQueue(QueueType.Armory);
    let armoryPlacedRequested=false;
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{
        if(e.target.owner!==bot&&e.target.owner!==local)return;
        (e.target.owner===bot?births:humanBirths).push({tick:game.currentTick,id:e.target.id,name:e.target.name,paid:e.paid,purchaseValue:e.target.purchaseValue,
            tile:[e.target.tile.rx,e.target.tile.ry],float:game.map.terrain.getPassableSpeed(e.target.tile,SpeedType.Float,false,false)>0});
    });
    game.events.subscribe(EventType.BuildingPlace,(e:any)=>{if(e.target.owner===bot)placements.push({tick:game.currentTick,id:e.target.id,name:e.target.name,purchaseValue:e.target.purchaseValue,tile:[e.placementTile.rx,e.placementTile.ry]});});
    const queueData=(q:any)=>({status:q.status,size:q.currentSize,items:q.getAll().map((it:any)=>[it.rules.name,it.quantity,it.creditsSpent,it.creditsEach])});
    const pending:any[]=[],hashes:number[]=[],queues:any[]=[],yardPlans:any[]=[],boatMovement:any[]=[],failedPlacements:any[]=[];
    const movingBlocker=mode==="moving-berth"||mode==="blocked-yard"?
        local.getOwnedObjects().find((o:any)=>o.name===ship):undefined;
    if(mode==="moving-berth"||mode==="blocked-yard")assert(movingBlocker,"actual authored human boat");
    game.events.subscribe(EventType.BuildingFailedPlace,(e:any)=>{if(e.player===bot&&e.name===yard)failedPlacements.push({tick:game.currentTick,tile:[e.tile.rx,e.tile.ry]});});
    const spy=incomeCase?local.getOwnedObjects().find((o:any)=>o.name==="SPYPROBE"):undefined,
        raider=incomeCase?local.getOwnedObjects().find((o:any)=>o.name==="RAIDPROBE"):undefined,
        originalRef=incomeCase?getOwned(ref)[0]:undefined;
    const incomeRows:any[]=[];
    let raidOrdered=false;
    if(incomeCase)assert(spy&&raider&&originalRef,"genuine authored spy, ordinary raider and refinery");
    let readyWitness:any,landCoreWitness:any,readyTicks=0;
    const step=()=>{
        if(fixtureBotApi&&!replayMode&&game.currentTick===50)
            fixtureBotApi.queueForProduction(QueueType.Armory,yard,ObjectType.Building,1);
        if(fixtureBotApi&&!replayMode&&!armoryPlacedRequested&&armory.status===QueueStatus.Ready&&armory.getFirst()?.rules===yardRules){
            armoryPlacedRequested=true;
            fixtureBotApi.placeBuilding(yard,anchor.rx,anchor.ry);
        }
        if(incomeCase&&!replayMode&&game.currentTick===65)humanApi.orderUnits([spy.id],OrderType.Occupy,originalRef.id);
        if(mode==="income-dead"&&!replayMode&&!raidOrdered&&local.credits>bank&&originalRef.isSpawned&&!originalRef.isDestroyed){
            raidOrdered=true;humanApi.orderUnits([raider.id],OrderType.Attack,originalRef.id);
        }
        if(movingBlocker&&!replayMode&&game.currentTick===50){
            humanApi.orderUnits([movingBlocker.id],OrderType.Move,mode==="moving-berth"?30:29,mode==="moving-berth"?27:25);
        }
        if(mode==="human-yard"&&!replayMode&&game.currentTick===50){
            assert(local.production.getAvailableObjects().some(o=>o.name===ship),"human genuinely offered same paid ordinary ship");
            humanApi.queueForProduction(QueueType.Ships,ship,ObjectType.Vehicle,1);
        }
        const ordered=botQueue.peekAll().map((a:any)=>({type:a.actionType,owner:game.getPlayerNumber(a.player),bytes:Array.from(a.serialize()),print:a.print?.()}));
        if(ordered.length)pending.push({tick:game.currentTick,ordered});
        if(ordered.some((a:any)=>a.print?.includes(yard)&&(a.type===ActionType.UpdateQueue||a.type===ActionType.PlaceBuilding))){
            const committed=structures.status===QueueStatus.Ready;
            const stamp=()=>[game.getHash(),game.prng.getHash(),game.nextObjectId.value,bot.credits,game.world.getAllObjects().length];
            const before=stamp();
            const plan=manager.gameApi.findOrdinaryCoastalAiYardSite?.(bot.name,yardRules,committed?0:1200,committed);
            assert(JSON.stringify(stamp())===JSON.stringify(before),"yard site query leaves world/PRNG/ID/credit state unchanged");
            yardPlans.push({tick:game.currentTick,committed,site:plan??null,bank:bot.credits,queue:queueData(structures),
                blocker:movingBlocker?[movingBlocker.tile.rx,movingBlocker.tile.ry]:null});
        }
        turns.doGameTurn(game.currentTick*turns.getTurnMillis());hashes.push(game.getHash());
        if(movingBlocker){
            const pos=[movingBlocker.tile.rx,movingBlocker.tile.ry];
            if(!boatMovement.length||JSON.stringify(pos)!==JSON.stringify(boatMovement.at(-1).pos))
                boatMovement.push({tick:game.currentTick,pos});
        }
        const state={tick:game.currentTick,credits:bot.credits,structures:queueData(structures),ships:queueData(ships),vehicles:queueData(vehicles)};
        if(!queues.length||JSON.stringify({...state,tick:0})!==JSON.stringify({...queues.at(-1),tick:0}))queues.push(state);
        if(incomeCase){
            const row={tick:game.currentTick,bank:bot.credits,human:local.credits,refinery:getOwned(ref).filter((o:any)=>!o.isDestroyed&&o.isSpawned).length,
                originalRefAlive:originalRef.isSpawned&&!originalRef.isDestroyed,spyAlive:spy.isSpawned&&!spy.isDestroyed,
                harvesters:bot.getOwnedObjects().filter((o:any)=>o.rules.harvester).length,
                yardAvailable:available(QueueType.Structures).includes(yard),refineryAvailable:available(QueueType.Structures).includes(ref),structures:queueData(structures)};
            if(!incomeRows.length||JSON.stringify({...row,tick:0})!==JSON.stringify({...incomeRows.at(-1),tick:0}))incomeRows.push(row);
        }
        if(!landCoreWitness&&["DEPOT",war,ref].every(name=>getOwned(name).some((o:any)=>o.buildStatus===BuildStatus.Ready))){
            landCoreWitness={tick:game.currentTick,credits:bot.credits,lowPower:bot.powerTrait.isLowPower(),yardAvailable:available(QueueType.Structures).includes(yard),
                canPlace:worker.canPlaceAt(yard,anchor,{normalizedTile:true,paidPlacement:false})};
        }
        const liveYard=existing??getOwned(yard)[0];
        if(liveYard?.buildStatus===BuildStatus.Ready){
            readyTicks++;
            if(!readyWitness){
                const rally=liveYard.rallyTrait?.getRallyPoint();
                const internal=rally&&liveYard.factoryTrait.computeInternalRallyPoint(liveYard,FactoryType.NavalUnitType,rally,game.map);
                const legal=internal&&liveYard.rallyTrait.findOrdinaryNavalSpawnTile(internal,game.map,liveYard.tile.z);
                readyWitness={tick:game.currentTick,credits:bot.credits,shipAvailable:available(QueueType.Ships).includes(ship),status:liveYard.buildStatus,
                    factory:liveYard.factoryTrait.type,launchCell:legal?[legal.rx,legal.ry]:null,launchFloat:!!legal&&game.map.terrain.getPassableSpeed(legal,SpeedType.Float,false,false)>0,
                    queue:queueData(ships)};
            }
        }
    };
    try{
        assert(initial.credits===bank&&!initial.lowPower&&initial.yardFactory===FactoryType.NavalUnitType&&(initial.vehicles.includes(land)===(landTech!==-1)),"initial real funded land core and naval factory type");
        assert(game.getCombatants().length===2,"ordinary living human + AI match");
        if(mode==="no-yard"&&yardTech!==-1&&!yardForbidden&&yardAdjacent===8&&coreSight===undefined){assert(initial.structures.includes(yard)&&initial.canPlace&&footprint.length===16&&footprint.every(t=>t.float&&t.clear)&&initial.freeFloatBerths.length>=2,
            "stock-name authored yard really offered and ordinary legal, all16 float cells + exterior berth");}
        if(mode==="land-only"){assert(!initial.canPlace&&waterCells===0&&initial.structures.includes(yard),"offered yard but no legal water");}
        if(hasYard){assert(initial.existing?.factory===FactoryType.NavalUnitType&&(initial.ships.includes(ship)===(shipTech!==-1))&&footprint.length===16&&footprint.every(t=>t.float)&&(mode==="no-berth"?initial.freeFloatBerths.length===0:initial.freeFloatBerths.length>=2),
            "preplaced ordinary naval factory, available normal paid ship, Float water and free berth: "+JSON.stringify(initial));}
        for(let i=0;i<ticks;i++)step();
        if(!omitRefinery)assert(landCoreWitness&&!landCoreWitness.lowPower&&landCoreWitness.credits>=Math.min(2000,bank-80),"normal own land core completed buildup with spare funds");
        else assert(!landCoreWitness,"no ready refinery core");
        if(mode==="no-yard"&&yardTech!==-1&&!yardForbidden&&yardAdjacent===8&&coreSight===undefined&&!omitRefinery)assert(landCoreWitness.yardAvailable&&landCoreWitness.canPlace,"normal ready land core still has actual legal paid yard offer/site");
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
            yard,ship,land,readyWitness,readyTicks,landCoreWitness,processed,pending,queueCommands,queues,births,humanBirths,placements,hashes,yardPlans,boatMovement,failedPlacements,incomeRows,
            finalHash:game.getHash(),restoreCalls,
            replay:{engineVersion:record.engineVersion,actions:record.actionRecords.length,checkpoints:record.hashCheckpoints.map(h=>({...h})),finishedTick:record.finishedTick,
            policyMarkerPresent:"ordinaryNavalAi" in record.gameOpts,policy:record.gameOpts.ordinaryNavalAi}};
        return {result,replay:record};
    }finally{turns.dispose();game.dispose();}
}
export function observeAiNavalBaseline(s:AiNavalBaselineScenario, replay?:Replay, replayMode:"viewer"|"resume"="viewer", captureSnapshot=false){
    return makeGame(s,replay?replayMode:undefined,replay,captureSnapshot);
}
