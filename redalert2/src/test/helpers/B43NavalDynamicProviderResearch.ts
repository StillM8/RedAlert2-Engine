import {IniFile} from '@/data/IniFile';
import {MapFile} from '@/data/MapFile';
import {ObjectType} from '@/engine/type/ObjectType';
import {TerrainType} from '@/engine/type/TerrainType';
import {GameFactory} from '@/game/GameFactory';
import {GameModes} from '@/game/ini/GameModes';
import {AiDifficulty} from '@/game/gameopts/GameOpts';
import {BoxedVar} from '@/util/BoxedVar';
import {ActionQueue} from '@/game/action/ActionQueue';
import {ActionFactory} from '@/game/action/ActionFactory';
import {ActionFactoryReg} from '@/game/action/ActionFactoryReg';
import {ActionType} from '@/game/action/ActionType';
import {UpdateType} from '@/game/action/UpdateQueueAction';
import {ActionsApi} from '@/game/api/ActionsApi';
import {OrderType} from '@/game/order/OrderType';
import {QueueType,QueueStatus} from '@/game/player/production/ProductionQueue';
import {FactoryType} from '@/game/rules/TechnoRules';
import {BuildStatus} from '@/game/gameobject/Building';
import {EventType} from '@/game/event/EventType';
import {SoloPlayTurnManager} from '@/network/gamestate/SoloPlayTurnManager';
import {rules,art,solidOverlayPack} from './AuthoredRelayContent';
import type {NpatchEdition} from '@/extensions/npatch/Edition';

/** Research-only witness; no runtime monkey patches, no direct owner/primary
 * mutation. Do not treat an unobserved transfer/placement as a pass. */
export type DynamicNavalMode='open-above7'|'normal-switch'|'gain-custom'|'gain-explicit'|'loss-primary'|'loss-only'|'construct-unready'|'initial-custom'|'initial-explicit'|'named-explicit';
export interface DynamicNavalOptions {
    mode:DynamicNavalMode;edition:NpatchEdition;phobos?:boolean;human?:boolean;limit?:number;limitSwitch?:boolean;
}
export function observeB43NavalDynamicProvider(o:DynamicNavalOptions){
    const {mode,edition,phobos=false,human=false,limit=-7,limitSwitch=true}=o;
    const paying=human?'Blue':'Spawn2',opponent=human?'Spawn2':'Blue',actorSlot=human?4475:4476,enemySlot=human?4476:4475;
    const gain=mode==='gain-custom'||mode==='gain-explicit',loss=mode==='loss-primary'||mode==='loss-only',transfer=gain||loss;
    const construct=mode==='construct-unready',wide=mode==='open-above7';
    const custom=mode==='gain-custom'||mode==='initial-custom',explicit=mode==='gain-explicit'||mode==='initial-explicit'||mode==='named-explicit';
    const bStartsEnemy=gain||mode==='loss-only',normalOpening=mode==='normal-switch'||mode==='loss-primary';
    const cfg=rules.clone(),graphics=art.clone(),cost=300,bank=3000;
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.5
MultipleFactory=0.5
MaximumQueuedObjects=6
BuildupTime=0.03
${limitSwitch===undefined?'':'EnableAIBuildLimitation='+(limitSwitch?'yes':'no')}
DisableAIParallelProduction=yes
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=15
Power=500
Strength=10000
TechLevel=-1
[BuildingTypes]
1=FIELD_A
2=FIELD_B
3=RIVAL_A
4=RIVAL_B
[FIELD_A]
Factory=UnitType
Naval=yes
WaterBound=yes
Owner=Indigo,Ochre
Strength=10000
Cost=200
TechLevel=-1
Sight=10
[FIELD_B]
Factory=UnitType
Naval=yes
WaterBound=yes
Owner=Indigo,Ochre
Strength=10000
Cost=200
TechLevel=${construct?1:-1}
BuildCat=Tech
Prerequisite=DEPOT
Adjacent=20
BaseNormal=yes
${construct?"BuildupTime=0.75":""}
Sight=10
${explicit?'Factory.ExplicitOnly=yes':''}
[RIVAL_A]
Factory=UnitType
Naval=yes
WaterBound=yes
Owner=Indigo,Ochre
Strength=10000
Cost=200
TechLevel=-1
Sight=10
[RIVAL_B]
Factory=UnitType
Naval=yes
WaterBound=yes
Owner=Indigo,Ochre
Strength=10000
Cost=200
TechLevel=-1
Sight=10
[VehicleTypes]
1=SKIFF
[SKIFF]
Owner=Indigo,Ochre
Strength=100
Armor=steel
Cost=${cost}
TechLevel=1
BuildLimit=${limit}
Prerequisite=DEPOT
${mode==='named-explicit'?'BuiltAt=FIELD_B':''}
Speed=7
ROT=10
Sight=8
MovementZone=Water
SpeedType=Float
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Naval=yes
Primary=UnitProbe
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
Selectable=yes
IsSelectableCombatant=yes
[UnitProbe]
Damage=1
ROF=1200
Range=1
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[TestInstant]
Inviso=yes
AG=yes
AA=yes
[Clear]
Track=100%
Wheel=100%
Foot=100%
Float=0%
[Water]
Float=100%
Track=0%
Wheel=0%
Foot=0%`));
    // Same footprint as the ordinary provider, but the Ares custom shape
    // predicate is genuinely parsed (existing source fixture syntax).
    const bArt=custom?'Foundation=Custom\nFoundation.X=1\nFoundation.Y=1\nFoundation.0=0,0\nFoundationOutline.Length=4\nFoundationOutline.0=-1,-1\nFoundationOutline.1=1,-1\nFoundationOutline.2=1,1\nFoundationOutline.3=-1,1':'Foundation=1x1';
    graphics.mergeWith(new IniFile(`[FIELD_A]\nFoundation=1x1\n[FIELD_B]\n${bArt}\n[RIVAL_A]\nFoundation=1x1\n[RIVAL_B]\nFoundation=1x1\n[SKIFF]\nVoxel=yes`));
    const structure=(house:string,name:string,x:number,y:number,tag='None')=>`${house},${name},256,${x},${y},0,${tag},0,0,1,Guard,0,0,0,0,0`;
    const records=[structure(opponent,'DEPOT',17,16),structure(opponent,'RIVAL_A',19,23),structure(opponent,'RIVAL_B',22,23),
        structure(paying,'DEPOT',29,20),structure(paying,'FIELD_A',24,26,loss?'HANDTAG':'None')];
    if(!construct)records.push(structure(bStartsEnemy?opponent:paying,'FIELD_B',28,26,gain?'HANDTAG':'None'));
    // Fixed slot numeric reference, not country/color inference. ElapsedTime
    // uses 15 base ticks/sec: 60s -> ~900 ticks, after the held ticket.
    const triggerSource=transfer?`\n[Tags]\nHANDTAG=0,Actual tagged provider,HAND\n[Triggers]\nHAND=Blue,<none>,Actual provider handover,0,1,1,1,0\n[Events]\nHAND=1,13,0,60\n[Actions]\nHAND=2,14,0,${gain?actorSlot:enemySlot},0,0,0,0,A,56,0,17,0,0,0,0,A\n[VariableNames]\n17=Handover occurred,0`:'';
    const map=new MapFile().fromString(`[Basic]\nName=Authored B43 dynamic naval provider\nMultiplayerOnly=yes
[Map]\nSize=0,0,24,24\nLocalSize=2,3,19,18\nTheater=SNOW\n[IsoMapPack5]\n[OverlayPack]\n1=${solidOverlayPack(255)}
[OverlayDataPack]\n1=${solidOverlayPack(0)}\n[Waypoints]\n0=${human?20029:15017}\n1=${human?15017:20029}
[Structures]\n${records.map((r,i)=>`${i}=${r}`).join('\n')}${triggerSource}\n`);
    // Eight water cells from the earlier genuine B42 overlap/hold witness;
    // nine for a provable normal alternate opening or construction footprint.
    const water=[[19,23],[20,23],[22,23],[23,23],[24,26],[25,26],[28,26],[29,26],...(normalOpening||construct?[[34,26]]:[])];
    for(const t of map.tiles)if(t&&t.ry>=22&&(wide||water.some(([x,y])=>t.rx===x&&t.ry===y)))t.tileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile('[Battle]\n0=Battle,Authored dynamic naval,fixture.ini,standard,yes'),()=>cfg);
    const aiPlayers=[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Brutal}],commands:string[]=[];
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:bank,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,
        humanPlayers:[{name:'Blue',countryId:0,colorId:0,startPos:0,teamId:0}],aiPlayers} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),{debug:(text:string)=>commands.push(text)},'legacy',edition,phobos?'0.4.0.2':'none');
    const blue=game.getPlayerByName('Blue'),bot=game.getPlayerByName(game.getAiPlayerName(aiPlayers[0]));game.init(blue);game.start();
    const payer=human?blue:bot,enemy=human?bot:blue;
    const input=new ActionQueue(),factory=new ActionFactory();new ActionFactoryReg().register(factory,game,payer.name);
    const turns=new SoloPlayTurnManager(game,payer,input,undefined,{recordActions(){}});turns.init();
    const api=new ActionsApi(game as any,factory,input,payer),type=game.rules.getObject('SKIFF',ObjectType.Vehicle),queue=payer.production.getQueue(QueueType.Ships),structures=payer.production.getQueue(QueueType.Structures);
    const objects=()=>game.world.getAllObjects() as any[];
    const provider=(name:string)=>objects().find(f=>f.isBuilding()&&f.name===name&&!f.isDestroyed&&!f.isDisposed);
    const shipOwned=()=>payer.getOwnedObjects().filter(u=>u.name==='SKIFF'&&!u.isDestroyed&&!u.isDisposed).map(u=>({id:u.id,at:[u.tile.rx,u.tile.ry],terrain:u.tile.terrainType,spawned:u.isSpawned}));
    const providerState=(f:any)=>f?{id:f.id,name:f.name,owner:f.owner.name,at:[f.tile.rx,f.tile.ry],status:f.buildStatus,terrain:f.tile.terrainType,
        custom:!!f.getFoundation().custom,explicit:!!f.rules.aresBuilding?.factoryExplicitOnly,waterBound:f.rules.waterBound,naval:f.rules.naval,
        factoryType:f.factoryTrait?.type??null,health:f.healthTrait.getHitPoints(),factoryStatus:f.factoryTrait?.status??null,
        delivering:f.factoryTrait?.deliveringUnit?.id??null,rally:[f.rallyTrait?.getRallyPoint()?.rx??null,f.rallyTrait?.getRallyPoint()?.ry??null]}:null;
    const births:any[]=[],deaths:any[]=[],wire:any[]=[],ownerEvents:any[]=[],primaryEvents:any[]=[],placementEvents:any[]=[],errors:string[]=[];
    let heldTicket:ReturnType<typeof queue.getFirst>;
    game.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>{if(['FIELD_A','FIELD_B'].includes(e.target?.name))ownerEvents.push({tick:game.currentTick,id:e.target.id,name:e.target.name,previous:e.prevOwner?.name??null,owner:e.target.owner.name,status:e.target.buildStatus});});
    game.events.subscribe(EventType.PrimaryFactoryChange,(e:any)=>{if(['FIELD_A','FIELD_B'].includes(e.target?.name))primaryEvents.push({tick:game.currentTick,id:e.target.id,name:e.target.name,owner:e.target.owner.name,status:e.target.buildStatus});});
    game.events.subscribe(EventType.BuildingPlace,(e:any)=>{if(e.target?.name==='FIELD_B')placementEvents.push({tick:game.currentTick,id:e.target.id,status:e.target.buildStatus,at:[e.target.tile.rx,e.target.tile.ry],owner:e.target.owner.name});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(['SKIFF','FIELD_A','FIELD_B'].includes(e.target?.name))deaths.push({tick:game.currentTick,id:e.target.id,name:e.target.name,owner:e.target.owner?.name??null});});
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{
        const u=e.target;if(u.name!=='SKIFF'||u.owner!==payer)return;
        const existing=game.map.terrain.findObstacles({tile:u.tile,onBridge:undefined},u);
        births.push({id:u.id,tick:game.currentTick,at:[u.tile.rx,u.tile.ry],terrain:u.tile.terrainType,passable:game.map.terrain.getPassableSpeed(u.tile,u.rules.speedType,false,false),
            obstacleIds:existing.map(x=>({id:(x.obj as any).id,name:(x.obj as any).name,static:x.static})),paid:queue.getFirst()?.creditsSpent??null,value:u.purchaseValue,
            bankAtBirth:payer.credits,fromHeldTicket:!!heldTicket&&queue.getFirst()===heldTicket,primary:payer.production.getPrimaryFactory(FactoryType.NavalUnitType)?.id??null,
            routed:payer.production.usesAresFactoryRouting(type),selectedBudget:payer.production.getNpatchAiOrdinaryBuildLimitBudget(type)??null});
    });
    function tick(){const first=births.length;turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        for(const b of births.slice(first)){const f=[...payer.buildings].find((yard:any)=>yard.factoryTrait?.deliveringUnit?.id===b.id);b.actualFactory=providerState(f);}}
    function step(n:number){while(n-->0)tick();}
    function until(predicate:()=>boolean,max:number){for(let i=0;i<max&&!predicate();i++)tick();return predicate();}
    function submit(kind:UpdateType,quantity:number){const encode=factory.create(ActionType.UpdateQueue);encode.queueType=QueueType.Ships;encode.updateType=kind;encode.item=type;encode.quantity=quantity;
        const decode=factory.create(ActionType.UpdateQueue);decode.unserialize(encode.serialize());input.push(decode);tick();wire.push({kind,quantity,tick:game.currentTick,size:queue.currentSize,max:queue.maxSize,status:queue.status,spent:queue.getFirst()?.creditsSpent??null});}
    const watch=()=>({tick:game.currentTick,bank:payer.credits,nextId:game.nextObjectId.value,history:payer.getLimitedUnitsBuilt('SKIFF'),built:payer.getUnitsBuilt(ObjectType.Vehicle),
        owned:shipOwned(),queue:queue.captureState(),structures:structures.captureState(),sameHeldTicket:!!heldTicket&&queue.getFirst()===heldTicket,
        available:payer.production.isAvailableForProduction(type),selectedBudget:payer.production.getNpatchAiOrdinaryBuildLimitBudget(type)??null,
        groupBudget:payer.production.getPhobosBuildLimitGroupBudget(type,true)??null,routed:payer.production.usesAresFactoryRouting(type),
        primary:payer.production.getPrimaryFactory(FactoryType.NavalUnitType)?.id??null,providerA:providerState(provider('FIELD_A')),providerB:providerState(provider('FIELD_B')),
        count:payer.production.getFactoryCount(FactoryType.NavalUnitType),flag:transfer?game.triggers?.getLocalVariable(17)??null:null,
        births:births.slice(),deaths:deaths.slice(),ownerEvents:ownerEvents.slice(),primaryEvents:primaryEvents.slice(),placementEvents:placementEvents.slice()});
    const capture:Record<string,ReturnType<typeof watch>>={};
    const snap=(label:string)=>capture[label]=watch();
    function chooseB(){const b=provider('FIELD_B');if(!b||b.owner!==payer){errors.push('No actual owned FIELD_B for primary command');return;}
        api.orderUnits([b.id],OrderType.DeploySelected);tick();snap('afterPrimaryCommand');
        if(payer.production.getPrimaryFactory(FactoryType.NavalUnitType)!==b||!primaryEvents.some(e=>e.id===b.id))errors.push('Actual DeploySelected primary switch not observed');}
    try{
        step(1);if(!until(()=>provider('FIELD_A')?.buildStatus===BuildStatus.Ready&&(construct||provider('FIELD_B')?.buildStatus===BuildStatus.Ready),150))errors.push('Initial preplaced actual providers did not reach Ready');snap('initial');submit(UpdateType.Add,3);submit(UpdateType.AddNext,9);snap('admitted');
        if(wide){
            if(!until(()=>payer.getUnitsBuilt(ObjectType.Vehicle)===7&&queue.currentSize===0,1500))errors.push('First seven actual paid products did not settle');
            snap('firstBatch');submit(UpdateType.Add,3);snap('secondAdmission');
            if(!until(()=>payer.getUnitsBuilt(ObjectType.Vehicle)===10&&queue.currentSize===0,1200))errors.push('Second three actual paid products did not settle');
        }else if(mode==='initial-custom'||mode==='initial-explicit'||mode==='named-explicit'){
            step(800);snap('initialExcludedSettled');
        }else{
            // For transfer cases never wait past authored handover (~t900)
            // before reading the pre-transition ticket. A failed precondition
            // is reported, not silently repaired or used as evidence.
            const beforeTick=850;if(game.currentTick<beforeTick)step(beforeTick-game.currentTick);
            heldTicket=queue.getFirst();snap('beforeHold');step(20);snap('held');
            if(!heldTicket||queue.status!==QueueStatus.Ready||heldTicket.creditsSpent!==cost||queue.getFirst()!==heldTicket)errors.push('Pre-transition actual fully paid Ready hold not established');
            if(transfer){
                const target=provider(gain?'FIELD_B':'FIELD_A'),expected=gain?payer:enemy;
                if(!target)errors.push('Tagged provider missing before authored handover');
                if(!until(()=>!!game.triggers?.getLocalVariable(17),140))errors.push('Authored elapsed-time handover flag not observed');
                snap('afterTransfer');
                if(!target||target.owner!==expected||!ownerEvents.some(ev=>ev.id===target.id&&ev.owner===expected.name))errors.push('Actual tagged provider owner change not observed');
                // Distinguish acquisition itself from an explicit primary
                // change: explicit-only acquisition can enable routed mode.
                step(10);snap('afterTransferBeforePrimary');
                if(gain)chooseB();
            }else if(construct){
                if(provider('FIELD_B'))errors.push('FIELD_B unexpectedly existed before ordinary construction request');
                else{
                    api.queueForProduction(QueueType.Structures,ObjectType.Building,'FIELD_B',1);tick();snap('constructionAdmission');
                    if(!until(()=>structures.status===QueueStatus.Ready,600)){errors.push('Actual construction ticket did not reach Ready');}
                    else{
                        const worker=game.getConstructionWorker(payer),tile=game.map.tiles.getByMapCoords(34,26);
                        if(!tile||!worker?.canPlaceAt('FIELD_B',tile,{normalizedTile:true}))errors.push('Actual authored water site failed existing construction placement');
                        else{
                            api.placeBuilding('FIELD_B',tile.rx,tile.ry);tick();snap('afterConstructionPlacement');
                            const b=provider('FIELD_B');if(!b||b.owner!==payer||b.buildStatus!==BuildStatus.BuildUp||!placementEvents.some(ev=>ev.id===b.id))errors.push('Actual placed BuildUp shipyard not observed');
                            else{chooseB();if(provider('FIELD_B')?.buildStatus!==BuildStatus.BuildUp)errors.push('Selected actual provider was no longer BuildUp at command boundary');}
                        }
                    }
                }
            }else chooseB();
            step(120);snap('afterTransitionWindow');
            if(construct){step(850);snap('afterPossibleCompletion');}
        }
        const final=snap('final');
        return {opts:o,waterTiles:[...map.tiles].filter(t=>t&&t.tileNum===1).length,ai:payer.isAi,actor:payer.name,enemy:enemy.name,expectedTransfer:transfer?{id:gain?capture.initial.providerB?.id:capture.initial.providerA?.id,to:gain?payer.name:enemy.name}:null,
            errors,capture,wire,autonomousOrders:commands.filter(c=>c.includes('Add to queue SKIFF')),births,ownerEvents,primaryEvents,placementEvents,deaths,
            physicalGaps:births.filter(b=>b.terrain!==TerrainType.Water||b.passable<=0||b.obstacleIds.length>0),
            nonReadySources:births.filter(b=>b.actualFactory?.status!==BuildStatus.Ready),
            currentDistinct:new Set(final.owned.map(u=>u.at.join(','))).size};
    }finally{turns.dispose();game.dispose();}
}
