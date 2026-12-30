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

export interface RoutedNavalHoldOptions {
    edition:NpatchEdition;phobos?:boolean;human?:boolean;limit:number;limitSwitch?:boolean;mode:'hold'|'open'|'cancel';underwater?:boolean;shipLocomotor?:boolean;
}
/** Exact ordinary winning provider after an unrelated explicit-only shipyard
 * is gained. Real tagged transfer, real wire orders and actual production /
 * presentation dispatch; no direct owner/primary mutation or audio asset. */
export function runOrdinaryRoutedNavalReadyHold(o:RoutedNavalHoldOptions){
    const {edition,phobos=false,human=false,limit,limitSwitch=true,mode,underwater=false,shipLocomotor=false}=o;
    const paying=human?'Blue':'Spawn2',opponent=human?'Spawn2':'Blue',actorSlot=human?4475:4476;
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
Factory.ExplicitOnly=yes
Owner=Indigo,Ochre
Strength=10000
Cost=200
TechLevel=-1
Sight=10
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
    const structure=(house:string,name:string,x:number,y:number,tag='None')=>`${house},${name},256,${x},${y},0,${tag},0,0,1,Guard,0,0,0,0,0`;
    const records=[structure(opponent,'DEPOT',17,16),structure(opponent,'RIVAL_A',19,23),structure(opponent,'RIVAL_B',22,23),
        structure(paying,'DEPOT',29,20),structure(paying,'FIELD_A',24,26),structure(opponent,'FIELD_B',28,26,'HANDTAG')];
    const map=new MapFile().fromString(`[Basic]\nName=Authored ordinary routed naval Ready hold\nMultiplayerOnly=yes
[Map]\nSize=0,0,24,24\nLocalSize=2,3,19,18\nTheater=SNOW\n[IsoMapPack5]\n[OverlayPack]\n1=${solidOverlayPack(255)}
[OverlayDataPack]\n1=${solidOverlayPack(0)}\n[Waypoints]\n0=${human?20029:15017}\n1=${human?15017:20029}
[Structures]\n${records.map((r,i)=>`${i}=${r}`).join('\n')}
[Units]\n${mode==='open'?`0=${opponent},VAN,256,22,20,0,Guard,None,0,0,0,0,0,0`:''}
[Tags]\nHANDTAG=0,Actual tagged provider,HAND\n[Triggers]\nHAND=Blue,<none>,Actual provider handover,0,1,1,1,0\n[Events]\nHAND=1,13,0,60\n[Actions]\nHAND=2,14,0,${actorSlot},0,0,0,0,A,56,0,17,0,0,0,0,A\n[VariableNames]\n17=Handover occurred,0\n`);
    const water=[[19,23],[20,23],[22,23],[23,23],[24,26],[25,26],[28,26],[29,26]];
    for(const t of map.tiles)if(t&&water.some(([x,y])=>t.rx===x&&t.ry===y))t.tileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile('[Battle]\n0=Battle,Authored routed naval fixture,fixture.ini,standard,yes'),()=>cfg);
    const aiPlayers=[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Brutal}],commands:string[]=[];
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:bank,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,
         humanPlayers:[{name:'Blue',countryId:0,colorId:0,startPos:0,teamId:0}],aiPlayers} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),{debug:(text:string)=>commands.push(text)},'legacy',edition,phobos?'0.4.0.2':'none');
    const blue=game.getPlayerByName('Blue'),bot=game.getPlayerByName(game.getAiPlayerName(aiPlayers[0]));game.init(blue);game.start();
    const payer=human?blue:bot,enemy=human?bot:blue;
    const setup=(p:any)=>{const q=new ActionQueue(),f=new ActionFactory();new ActionFactoryReg().register(f,game,p.name);const turns=new SoloPlayTurnManager(game,p,q,undefined,{recordActions(){}});turns.init();return {q,f,turns,api:new ActionsApi(game as any,f,q,p)};};
    const own=setup(payer),other=setup(enemy),type=game.rules.getObject('SKIFF',ObjectType.Vehicle),queue=payer.production.getQueue(QueueType.Ships);
    const yard=(name:string)=>game.world.getAllObjects().find((f:any)=>f.isBuilding()&&f.name===name) as any;
    const a=yard('FIELD_A'),b=yard('FIELD_B');
    const ownerEvents:any[]=[],primaryEvents:any[]=[],births:any[]=[],spawns:any[]=[],createCues:any[]=[],paidCues:any[]=[],deaths:any[]=[],wire:any[]=[];
    let heldTicket:ReturnType<typeof queue.getFirst>;
    // Actual SoundHandler production/spawn presentation seam, stopping at
    // symbolic author-created keys. No sound data, PCM or devices touched.
    const handlers=[payer,enemy].map(listener=>{
        const worldSink={playEffect:(key:any,obj:any)=>{if(key==='AuthoredNavalCreateCue')createCues.push({listener:listener.name,key,id:obj.id,tick:game.currentTick});}};
        const eva={play(){}};
        const sound={play:(key:any)=>{if(key==='AuthoredNavalPaidCue')paidCues.push({listener:listener.name,key,tick:game.currentTick});},getSoundSpec(){return undefined;}};
        const handler=new SoundHandler(game,worldSink,eva,sound,game.events,{addSystemMessage(){}},{get:(key:string)=>key},listener);handler.init();return handler;
    });
    game.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>{if(e.target===b)ownerEvents.push({id:b.id,tick:game.currentTick,previous:e.prevOwner?.name,owner:b.owner.name,status:b.buildStatus});});
    game.events.subscribe(EventType.PrimaryFactoryChange,(e:any)=>{if(e.target===b)primaryEvents.push({id:b.id,tick:game.currentTick,owner:b.owner.name,status:b.buildStatus});});
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{const u=e.gameObject;if(u?.name==='SKIFF'&&u.owner===payer)spawns.push({id:u.id,tick:game.currentTick,at:[u.tile.rx,u.tile.ry]});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target?.name==='SKIFF'&&e.target.owner===payer)deaths.push({id:e.target.id,tick:game.currentTick});});
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{const u=e.target;if(u.name!=='SKIFF'||u.owner!==payer)return;
        births.push({id:u.id,tick:game.currentTick,at:[u.tile.rx,u.tile.ry],terrain:u.tile.terrainType,paid:e.paid===true,cost:queue.getFirst()?.creditsSpent??null,
            value:u.purchaseValue,bankAtBirth:payer.credits,fromHeldTicket:!!heldTicket&&queue.getFirst()===heldTicket,
            obstacles:game.map.terrain.findObstacles({tile:u.tile,onBridge:undefined},u).map(x=>(x.obj as any).id),
            passable:game.map.terrain.getPassableSpeed(u.tile,u.rules.speedType,false,false),
            primary:payer.production.getPrimaryFactory(FactoryType.NavalUnitType)?.id??null,routed:payer.production.usesAresFactoryRouting(type),
            ...(underwater?{submergible:!!u.submergibleTrait,submergedAtBirth:u.submergibleTrait?.isSubmerged()??null}: {})});
    });
    function tick(which=own){const i=births.length;which.turns.doGameTurn(game.currentTick*which.turns.getTurnMillis());
        for(const birth of births.slice(i)){const f=[...payer.buildings].find((f:any)=>f.factoryTrait?.deliveringUnit?.id===birth.id);birth.actualFactory=f?.id??null;birth.actualFactoryStatus=f?.buildStatus??null;}}
    function step(n:number){while(n-->0)tick();}
    function until(p:()=>boolean,max:number,why:string){for(let n=0;n<max&&!p();n++)tick();if(!p())throw Error(why);}
    function submit(kind:UpdateType,quantity:number){const out=own.f.create(ActionType.UpdateQueue);out.queueType=QueueType.Ships;out.updateType=kind;out.item=type;out.quantity=quantity;
        const incoming=own.f.create(ActionType.UpdateQueue);incoming.unserialize(out.serialize());own.q.push(incoming);tick();wire.push({kind,quantity,size:queue.currentSize,max:queue.maxSize,status:queue.status});}
    const owned=()=>payer.getOwnedObjects().filter(u=>u.name==='SKIFF'&&!u.isDestroyed&&!u.isDisposed).map(u=>({id:u.id,at:[u.tile.rx,u.tile.ry],terrain:u.tile.terrainType,...(underwater?{submerged:u.submergibleTrait?.isSubmerged()??null}: {})}));
    const factoryState=(f:any)=>({id:f.id,owner:f.owner.name,status:f.buildStatus,custom:!!f.getFoundation().custom,explicit:!!f.rules.aresBuilding?.factoryExplicitOnly,health:f.healthTrait.getHitPoints()});
    const watch=()=>({tick:game.currentTick,credits:payer.credits,built:payer.getUnitsBuilt(ObjectType.Vehicle),history:payer.getLimitedUnitsBuilt('SKIFF'),nextId:game.nextObjectId.value,
        owned:owned(),queue:queue.captureState(),sameHeld:!!heldTicket&&queue.getFirst()===heldTicket,primary:payer.production.getPrimaryFactory(FactoryType.NavalUnitType)?.id??null,
        routed:payer.production.usesAresFactoryRouting(type),winner:payer.production.getAresRoutedFactory(type)?.id??null,selectedBudget:payer.production.getNpatchAiOrdinaryBuildLimitBudget(type)??null,
        a:factoryState(a),b:factoryState(b),flag:game.triggers.getLocalVariable(17),births:births.slice(),spawns:spawns.slice(),createCues:createCues.slice(),paidCues:paidCues.slice(),deaths:deaths.slice(),enemyKills:enemy.getUnitsKilled(ObjectType.Vehicle)});
    try{
        until(()=>a.buildStatus===BuildStatus.Ready&&b.buildStatus===BuildStatus.Ready,150,'No actual Ready preplaced providers');
        const initial=watch();submit(UpdateType.Add,3);submit(UpdateType.AddNext,9);const admitted=watch();
        if(game.currentTick<850)step(850-game.currentTick);heldTicket=queue.getFirst();const before=watch();step(20);const held=watch();
        if(!heldTicket||heldTicket.creditsSpent!==cost||queue.status!==QueueStatus.Ready)throw Error('No actual fully paid Ready hold before transfer');
        until(()=>game.triggers.getLocalVariable(17),140,'No actual authored owner transfer');const transferred=watch();step(10);const beforePrimary=watch();
        if(b.owner!==payer||!ownerEvents.some(e=>e.id===b.id&&e.owner===payer.name))throw Error('Tagged provider did not actually change owner');
        apiInvariant();
        own.api.orderUnits([b.id],OrderType.DeploySelected);tick();const selected=watch();step(100);const routedHold=watch();
        function apiInvariant(){if(b.buildStatus!==BuildStatus.Ready||!payer.production.usesAresFactoryRouting(type))throw Error('No actual routed Ready provider after acquisition');}
        let afterAction=routedHold,lost:number|null=null,lossCell:number[]|null=null;
        if(mode==='open'){
            const target=payer.getOwnedObjects().find(u=>u.name==='SKIFF'&&!u.isDestroyed),attacker=enemy.getOwnedObjects().find(u=>u.name==='VAN');
            if(!target||!attacker)throw Error('Missing actual hostile loss actors');lost=target.id;lossCell=[target.tile.rx,target.tile.ry];
            other.api.orderUnits([attacker.id],OrderType.Attack,target.id);tick(other);
            until(()=>target.isDestroyed,300,'Actual hostile loss did not occur');
            until(()=>births.length>routedHold.births.length,60,'No actual legal opening delivery after loss');afterAction=watch();step(150);
        }else if(mode==='cancel'){submit(UpdateType.Cancel,queue.currentSize);afterAction=watch();step(100);}
        return {...(shipLocomotor?{parsedShipLocomotor:type.locomotor}:{}),initial,admitted,before,held,transferred,beforePrimary,selected,routedHold,afterAction,after:watch(),ownerEvents,primaryEvents,wire,lost,lossCell,
            actor:payer.name,enemy:enemy.name,ai:payer.isAi,autonomousOrders:commands.filter(c=>c.includes('Add to queue SKIFF'))};
    }finally{for(const handler of handlers)handler.dispose();other.turns.dispose();own.turns.dispose();game.dispose();}
}
