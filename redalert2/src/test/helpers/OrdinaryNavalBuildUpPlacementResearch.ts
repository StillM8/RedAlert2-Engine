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
import {SoundHandler} from '@/gui/screen/game/SoundHandler';
import {rules,art,solidOverlayPack} from './AuthoredRelayContent';
import type {NpatchEdition} from '@/extensions/npatch/Edition';

export type NavalBuildUpResearchMode='hold'|'legal-open'|'cancel-buildup'|'cancel-ready'|'loss-ready'|'loss-buildup'|'alternate'|'keep-primary'|'explicit-control';
export interface NavalBuildUpResearchOptions {
    edition:NpatchEdition;phobos?:boolean;human?:boolean;limit:number;limitSwitch?:boolean;mode:NavalBuildUpResearchMode;underwater?:boolean;shipLocomotor?:boolean;
}
/** Fixture-only raw observer. Actual paid structure/ship actions, placement,
 * ordinary DeploySelected, BuildStatus transitions, hostile Attack and paid
 * symbolic event seam; no direct primary, terrain, health or ledger mutation
 * after game creation. No runtime code or asserted candidate behavior here. */
export function observeOrdinaryNavalBuildUpPlacement(o:NavalBuildUpResearchOptions){
    const {edition,phobos=false,human=false,limit,limitSwitch=true,mode,underwater=false,shipLocomotor=false}=o;
    const paying=human?'Blue':'Spawn2',opponent=human?'Spawn2':'Blue';
    const hasLoss=mode==='loss-ready'||mode==='loss-buildup'||mode==='alternate';
    const cfg=rules.clone(),graphics=art.clone(),cost=300,bank=3000;
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.5
MultipleFactory=0.5
MaximumQueuedObjects=6
BuildupTime=0.03
EnableAIBuildLimitation=${limitSwitch?'yes':'no'}
DisableAIParallelProduction=yes
[AudioVisual]
IsVoiceCreatedGlobal=no
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=15
Power=500
Strength=10000
TechLevel=-1
[VAN]
TechLevel=-1
Strength=1000
Primary=TestProbe
Sight=18
ROT=15
Turret=yes
CanPassiveAquire=no
CanRetaliate=no
[TestProbe]
Damage=200
ROF=60
Range=20
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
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
TechLevel=1
BuildCat=Tech
Prerequisite=DEPOT
Adjacent=20
BaseNormal=yes
BuildupTime=0.75
Sight=10
${mode==='explicit-control'?'Factory.ExplicitOnly=yes':''}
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
Speed=7
ROT=10
Sight=8
MovementZone=Water
SpeedType=Float
Locomotor=${shipLocomotor?"{2BEA74E1-7CCA-11d3-BE14-00104B62A16C}":"{4A582741-9839-11d1-B709-00A024DDAFD1}"}
Naval=yes
CreateSound=AuthoredNavalCreateCue
VoiceCreated=AuthoredNavalPaidCue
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
    if(underwater)cfg.mergeWith(new IniFile('[General]\nCloakDelay=0.01\n[SKIFF]\nUnderwater=yes\n[VAN]\nNavalTargeting=5\nSensors=yes\nSensorsSight=20'));
    graphics.mergeWith(new IniFile('[FIELD_A]\nFoundation=1x1\n[FIELD_B]\nFoundation=1x1\n[RIVAL_A]\nFoundation=1x1\n[RIVAL_B]\nFoundation=1x1\n[SKIFF]\nVoxel=yes'));
    const structure=(house:string,name:string,x:number,y:number)=>`${house},${name},256,${x},${y},0,None,0,0,1,Guard,0,0,0,0,0`;
    const records=[structure(opponent,'DEPOT',17,16),structure(opponent,'RIVAL_A',19,23),structure(opponent,'RIVAL_B',22,23),
        structure(paying,'DEPOT',29,20),structure(paying,'FIELD_A',24,26)];
    const map=new MapFile().fromString(`[Basic]\nName=Authored actual selected ordinary BuildUp naval placement witness\nMultiplayerOnly=yes
[Map]\nSize=0,0,24,24\nLocalSize=2,3,19,18\nTheater=SNOW
[IsoMapPack5]
[OverlayPack]\n1=${solidOverlayPack(255)}
[OverlayDataPack]\n1=${solidOverlayPack(0)}
[Waypoints]\n0=${human?20029:15017}\n1=${human?15017:20029}
[Structures]\n${records.map((r,i)=>`${i}=${r}`).join('\n')}
[Units]\n${hasLoss?`0=${opponent},VAN,256,22,20,0,Guard,None,0,0,0,0,0,0`:''}
`);
    // Nine-water-cell closed witness (B's actual paid footprint is [34,26]);
    // legal-open adds two cells outside A's existing radius, including [33,26]
    // which the earlier genuine baseline delivered on Clear with speed zero.
    const water=[[19,23],[20,23],[22,23],[23,23],[24,26],[25,26],[28,26],[29,26],[34,26],...(mode==='legal-open'?[[32,26],[33,26]]:[])];
    for(const t of map.tiles)if(t&&water.some(([x,y])=>t.rx===x&&t.ry===y))t.tileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile('[Battle]\n0=Battle,Authored selected BuildUp naval fixture,fixture.ini,standard,yes'),()=>cfg);
    const aiPlayers=[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Brutal}],commands:string[]=[];
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:bank,unitCount:0,maxSlots:2,shortGame:false,cratesAppear:false,superWeapons:false,
         humanPlayers:[{name:'Blue',countryId:0,colorId:0,startPos:0,teamId:0}],aiPlayers} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),{debug:(text:string)=>commands.push(text)},'legacy',edition,phobos?'0.4.0.2':'none');
    const blue=game.getPlayerByName('Blue'),bot=game.getPlayerByName(game.getAiPlayerName(aiPlayers[0]));game.init(blue);game.start();
    const payer=human?blue:bot,enemy=human?bot:blue;
    const setup=(p:any)=>{const q=new ActionQueue(),f=new ActionFactory();new ActionFactoryReg().register(f,game,p.name);const turns=new SoloPlayTurnManager(game,p,q,undefined,{recordActions(){}});turns.init();return {q,f,turns,api:new ActionsApi(game as any,f,q,p)};};
    const own=setup(payer),other=setup(enemy),type=game.rules.getObject('SKIFF',ObjectType.Vehicle),queue=payer.production.getQueue(QueueType.Ships),structures=payer.production.getQueue(QueueType.Structures);
    const yard=(name:string)=>game.world.getAllObjects().find((f:any)=>f.isBuilding()&&f.name===name&&!f.isDestroyed&&!f.isDisposed) as any;
    const a=yard('FIELD_A');
    const births:any[]=[],spawns:any[]=[],createCues:any[]=[],paidCues:any[]=[],deaths:any[]=[],wire:any[]=[],placementEvents:any[]=[],statusEvents:any[]=[],primaryEvents:any[]=[],errors:string[]=[];
    let heldItem:ReturnType<typeof queue.getFirst>;
    let heldQuantity:number|null=null;
    const handlers=[payer,enemy].map(listener=>{
        const worldSink={playEffect:(key:any,obj:any)=>{if(key==='AuthoredNavalCreateCue')createCues.push({listener:listener.name,key,id:obj.id,tick:game.currentTick});}};
        const eva={play(){}};
        const sound={play:(key:any)=>{if(key==='AuthoredNavalPaidCue')paidCues.push({listener:listener.name,key,tick:game.currentTick});},getSoundSpec(){return undefined;}};
        const handler=new SoundHandler(game,worldSink,eva,sound,game.events,{addSystemMessage(){}},{get:(key:string)=>key},listener);handler.init();return handler;
    });
    game.events.subscribe(EventType.BuildingPlace,(e:any)=>{if(e.target?.name==='FIELD_B')placementEvents.push({id:e.target.id,tick:game.currentTick,owner:e.target.owner.name,status:e.target.buildStatus,at:[e.target.tile.rx,e.target.tile.ry]});});
    game.events.subscribe(EventType.BuildStatusChange,(e:any)=>{if(e.target?.name==='FIELD_B')statusEvents.push({id:e.target.id,tick:game.currentTick,status:e.status});});
    game.events.subscribe(EventType.PrimaryFactoryChange,(e:any)=>{if(['FIELD_A','FIELD_B'].includes(e.target?.name))primaryEvents.push({id:e.target.id,tick:game.currentTick,owner:e.target.owner.name,status:e.target.buildStatus});});
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{const u=e.gameObject;if(u?.name==='SKIFF'&&u.owner===payer)spawns.push({id:u.id,tick:game.currentTick,at:[u.tile.rx,u.tile.ry]});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target?.name==='SKIFF'&&e.target.owner===payer)deaths.push({id:e.target.id,tick:game.currentTick});});
    const factoryState=(f:any)=>f?{id:f.id,owner:f.owner.name,status:f.buildStatus,custom:!!f.getFoundation().custom,explicit:!!f.rules.aresBuilding?.factoryExplicitOnly,
        at:[f.tile.rx,f.tile.ry],health:f.healthTrait.getHitPoints(),rally:cell(f.rallyTrait?.getRallyPoint()),delivering:f.factoryTrait?.deliveringUnit?.id??null}:null;
    function cell(t:any){return t?[t.rx,t.ry]:null;}
    function legalWitness(f:any){
        const rally=f?.rallyTrait?.getRallyPoint();if(!f||!rally)return null;
        const internal=f.factoryTrait.computeInternalRallyPoint(f,FactoryType.NavalUnitType,rally,game.map);
        const legal=internal&&f.rallyTrait.findOrdinaryNavalSpawnTile(internal,game.map,f.tile.z);
        return {internal:cell(internal),legal:cell(legal),terrain:legal?.terrainType??null,passable:legal?game.map.terrain.getPassableSpeed(legal,type.speedType,false,false):null};
    }
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{const u=e.target;if(u.name!=='SKIFF'||u.owner!==payer)return;
        const head=queue.getFirst();
        births.push({id:u.id,tick:game.currentTick,at:[u.tile.rx,u.tile.ry],terrain:u.tile.terrainType,paid:e.paid===true,cost:head?.creditsSpent??null,
            value:u.purchaseValue,bankAtBirth:payer.credits,samePaidItem:!!heldItem&&head===heldItem,headQuantity:head?.quantity??null,
            originalHeldQuantity:heldQuantity,fromOriginalHeldQuantity:!!heldItem&&head===heldItem&&head?.quantity===heldQuantity,
            obstacles:game.map.terrain.findObstacles({tile:u.tile,onBridge:undefined},u).map(x=>(x.obj as any).id),
            passable:game.map.terrain.getPassableSpeed(u.tile,u.rules.speedType,false,false),
            primary:payer.production.getPrimaryFactory(FactoryType.NavalUnitType)?.id??null,routed:payer.production.usesAresFactoryRouting(type),
            ...(underwater?{submergible:!!u.submergibleTrait,submergedAtBirth:u.submergibleTrait?.isSubmerged()??null}: {})});
    });
    function tick(which=own){const i=births.length;which.turns.doGameTurn(game.currentTick*which.turns.getTurnMillis());
        for(const birth of births.slice(i)){const f=[...payer.buildings].find((f:any)=>f.factoryTrait?.deliveringUnit?.id===birth.id);birth.actualFactory=factoryState(f);}}
    function step(n:number){for(let i=0;i<n;i++)tick();}
    function until(predicate:()=>boolean,max:number){for(let i=0;i<max&&!predicate();i++)tick();return predicate();}
    function submit(kind:UpdateType,quantity:number){const out=own.f.create(ActionType.UpdateQueue);out.queueType=QueueType.Ships;out.updateType=kind;out.item=type;out.quantity=quantity;
        const incoming=own.f.create(ActionType.UpdateQueue);incoming.unserialize(out.serialize());own.q.push(incoming);tick();wire.push({kind,quantity,tick:game.currentTick,size:queue.currentSize,max:queue.maxSize,status:queue.status});}
    const owned=()=>payer.getOwnedObjects().filter(u=>u.name==='SKIFF'&&!u.isDestroyed&&!u.isDisposed).map(u=>({id:u.id,at:[u.tile.rx,u.tile.ry],terrain:u.tile.terrainType,...(underwater?{submerged:u.submergibleTrait?.isSubmerged()??null}: {})}));
    const watch=()=>({tick:game.currentTick,credits:payer.credits,built:payer.getUnitsBuilt(ObjectType.Vehicle),history:payer.getLimitedUnitsBuilt('SKIFF'),nextId:game.nextObjectId.value,
        owned:owned(),queue:queue.captureState(),structures:structures.captureState(),samePaidItem:!!heldItem&&queue.getFirst()===heldItem,
        originalHeldQuantity:heldQuantity,headQuantity:queue.getFirst()?.quantity??null,
        primary:payer.production.getPrimaryFactory(FactoryType.NavalUnitType)?.id??null,routed:payer.production.usesAresFactoryRouting(type),
        routedWinner:payer.production.usesAresFactoryRouting(type)?payer.production.getAresRoutedFactory(type)?.id??null:null,
        selectedBudget:payer.production.getNpatchAiOrdinaryBuildLimitBudget(type)??null,groupBudget:payer.production.getPhobosBuildLimitGroupBudget(type,true)??null,
        a:factoryState(a),b:factoryState(yard('FIELD_B')),legalA:legalWitness(a),legalB:legalWitness(yard('FIELD_B')),
        births:births.slice(),spawns:spawns.slice(),createCues:createCues.slice(),paidCues:paidCues.slice(),deaths:deaths.slice(),enemyKills:enemy.getUnitsKilled(ObjectType.Vehicle)});
    const capture:Record<string,ReturnType<typeof watch>>={};
    function snap(label:string){capture[label]=watch();return capture[label];}
    let lost:number|null=null,lossCell:number[]|null=null,openingBirthObserved=false;
    function choose(f:any,label:string){if(!f||f.owner!==payer){errors.push('No actual owned provider for '+label);return false;}
        own.api.orderUnits([f.id],OrderType.DeploySelected);tick();snap(label);
        if(payer.production.getPrimaryFactory(FactoryType.NavalUnitType)!==f||!primaryEvents.some(e=>e.id===f.id)){errors.push('Real primary change not observed: '+label);return false;}return true;}
    function killAt(coords:number[]){const target=payer.getOwnedObjects().find(u=>u.name==='SKIFF'&&!u.isDestroyed&&u.tile.rx===coords[0]&&u.tile.ry===coords[1]);
        const attacker=enemy.getOwnedObjects().find(u=>u.name==='VAN');if(!target||!attacker){errors.push('Expected real held-cell hostile target/attacker unavailable');return false;}
        lost=target.id;lossCell=[target.tile.rx,target.tile.ry];other.api.orderUnits([attacker.id],OrderType.Attack,target.id);tick(other);
        if(!until(()=>target.isDestroyed,300)){errors.push('Actual hostile attack did not kill target');return false;}return true;}
    function completeB(b:any){if(!until(()=>b.buildStatus===BuildStatus.Ready,1000)||!statusEvents.some(e=>e.id===b.id&&e.status===BuildStatus.Ready)){errors.push('Actual B BuildUp→Ready event not observed');return false;}snap('completed');return true;}
    try{
        if(!a||!until(()=>a.buildStatus===BuildStatus.Ready,150)){errors.push('No actual Ready initial A');return result();}
        snap('initial');submit(UpdateType.Add,3);submit(UpdateType.AddNext,9);snap('admitted');
        if(game.currentTick<850)step(850-game.currentTick);heldItem=queue.getFirst();heldQuantity=heldItem?.quantity??null;snap('beforeHold');step(20);snap('held');
        if(!heldItem||heldQuantity!==2||queue.status!==QueueStatus.Ready||heldItem.creditsSpent!==cost||queue.getFirst()!==heldItem||births.length!==5){errors.push('Did not establish actual five ships and paid head quantity2');return result();}
        if(yard('FIELD_B')){errors.push('B unexpectedly present before real construction');return result();}
        own.api.queueForProduction(QueueType.Structures,ObjectType.Building,'FIELD_B',1);tick();snap('constructionAdmission');
        if(!until(()=>structures.status===QueueStatus.Ready,600)){errors.push('Actual construction ticket not Ready');return result();}
        snap('constructionReady');
        const worker=game.getConstructionWorker(payer),tile=game.map.tiles.getByMapCoords(34,26);
        if(!tile||!worker?.canPlaceAt('FIELD_B',tile,{normalizedTile:true})){errors.push('Actual water construction site not placeable');return result();}
        own.api.placeBuilding('FIELD_B',tile.rx,tile.ry);tick();snap('placed');
        const b=yard('FIELD_B');if(!b||b.owner!==payer||b.buildStatus!==BuildStatus.BuildUp||!placementEvents.some(e=>e.id===b.id)){errors.push('Actual paid BuildUp B not observed');return result();}
        if(mode!=='keep-primary'){
            if(!choose(b,'selectedB'))return result();
            if(b.buildStatus!==BuildStatus.BuildUp){errors.push('B was not BuildUp at actual selection boundary');return result();}
        }else snap('keptA');
        // The earlier raw baseline must be allowed to deliver illegally so we
        // can observe its genuine failure. Do not assert candidate behavior here.
        if(mode==='cancel-buildup'){
            if(queue.currentSize)submit(UpdateType.Cancel,queue.currentSize);snap('cancelled');step(100);snap('afterCancel');return result();
        }
        const beforeOpening=births.length;
        if(mode==='loss-buildup'||mode==='alternate'){
            if(!killAt(mode==='alternate'?[25,26]:[29,26]))return result();snap('afterLoss');
            if(mode==='alternate'){
                step(10);snap('blockedBeforeAlternate');if(!choose(a,'selectedA'))return result();
            }
            openingBirthObserved=until(()=>births.length>beforeOpening,60);snap('afterOpening');step(150);snap('afterTail');
            completeB(b);return result();
        }
        step(120);snap('transitionWindow');
        if(!completeB(b))return result();
        if(mode==='cancel-ready'){
            if(queue.currentSize)submit(UpdateType.Cancel,queue.currentSize);snap('cancelled');step(100);snap('afterCancel');
        }else if(mode==='loss-ready'){
            const before=births.length;if(!killAt([29,26]))return result();snap('afterLoss');
            openingBirthObserved=until(()=>births.length>before,60);snap('afterOpening');step(150);snap('afterTail');
        }else {step(100);snap('afterCompletionHold');}
        return result();
    }finally{for(const handler of handlers)handler.dispose();other.turns.dispose();own.turns.dispose();game.dispose();}
    function result(){return {...(shipLocomotor?{parsedShipLocomotor:type.locomotor}:{}),opts:o,waterTiles:water.length,actor:payer.name,enemy:enemy.name,ai:payer.isAi,errors,capture,final:watch(),births,spawns,createCues,paidCues,deaths,wire,
        primaryEvents,placementEvents,statusEvents,lost,lossCell,openingBirthObserved,autonomousOrders:commands.filter(c=>c.includes('Add to queue SKIFF'))};}
}
