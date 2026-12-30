import {IniFile} from '@/data/IniFile';
import {MapFile} from '@/data/MapFile';
import {TerrainType} from '@/engine/type/TerrainType';
import {ObjectType} from '@/engine/type/ObjectType';
import {GameFactory} from '@/game/GameFactory';
import {GameModes} from '@/game/ini/GameModes';
import {AiDifficulty} from '@/game/gameopts/GameOpts';
import {BoxedVar} from '@/util/BoxedVar';
import {ActionType} from '@/game/action/ActionType';
import {UpdateType} from '@/game/action/UpdateQueueAction';
import {ActionQueue} from '@/game/action/ActionQueue';
import {ActionsApi} from '@/game/api/ActionsApi';
import {ActionFactory} from '@/game/action/ActionFactory';
import {ActionFactoryReg} from '@/game/action/ActionFactoryReg';
import {OrderType} from '@/game/order/OrderType';
import {QueueType,QueueStatus} from '@/game/player/production/ProductionQueue';
import {FactoryType} from '@/game/rules/TechnoRules';
import {EventType} from '@/game/event/EventType';
import {SoloPlayTurnManager} from '@/network/gamestate/SoloPlayTurnManager';
import {ReplayTurnManager} from '@/network/gamestate/ReplayTurnManager';
import {ReplayRecorder} from '@/network/gamestate/ReplayRecorder';
import {Replay} from '@/network/gamestate/Replay';
import {version} from '@/version';
import {SpeedType} from '@/game/type/SpeedType';
import {rules,art,solidOverlayPack} from './AuthoredRelayContent';
import type {NpatchEdition} from '@/extensions/npatch/Edition';

export type NavalHoldOptions={edition:NpatchEdition,phobos?:boolean,limit:number,factories?:1|2,human?:boolean,
    mode:'hold'|'open'|'cancel'|'switch'|'wide'|'zero',limitSwitch?:boolean,gate?:boolean,underwater?:boolean,shipLocomotor?:boolean};
export function runOrdinaryNavalReadyHold({edition,phobos=false,limit,factories=2,human=false,mode,limitSwitch=true,gate=false,underwater=false,shipLocomotor=false}:NavalHoldOptions,replayInput?:Replay){
    const inspectPlacement=underwater||shipLocomotor;
    if(replayInput&&!inspectPlacement)throw Error("The record-only viewer fixture is underwater or Ship-locomotor only");
    const cfg=rules.clone(),graphics=art.clone(),cost=300,bank=3000;
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.5
MultipleFactory=0.5
MaximumQueuedObjects=6
EnableAIBuildLimitation=${limitSwitch?'yes':'no'}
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
3=SEA_GATE
[SEA_GATE]
Gate=yes
GateDownSound=MixedOpen
GateUpSound=MixedClose
Naval=yes
WaterBound=yes
Owner=Indigo,Ochre
Strength=1000
TechLevel=-1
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
    // Authored ordinary submarine: no payload, spawner,
    // transport or extension. Natural SubmergibleTrait cooldown is observable.
    if(underwater) cfg.mergeWith(new IniFile('[General]\nCloakDelay=0.01\n[SKIFF]\nUnderwater=yes\n[VAN]\nNavalTargeting=5\nSensors=yes\nSensorsSight=20'));
    graphics.mergeWith(new IniFile('[FIELD_A]\nFoundation=1x1\n[FIELD_B]\nFoundation=1x1\n[SKIFF]\nVoxel=yes\n[SEA_GATE]\nFoundation=1x1'));
    const paying=human?'Blue':'Spawn2',opponent=human?'Spawn2':'Blue';
    const objects=[[opponent,'DEPOT',17,16],[opponent,'FIELD_A',19,23],[opponent,'FIELD_B',22,23],
        [paying,'DEPOT',29,20],[paying,'FIELD_A',24,26],...(factories===2?[[paying,'FIELD_B',28,26]]:[]),...(gate?[[paying,'SEA_GATE',26,25]]:[])];
    const map=new MapFile().fromString(`[Basic]\nName=Authored ordinary paid naval Ready hold\nMultiplayerOnly=yes
[Map]\nSize=0,0,24,24\nLocalSize=2,3,19,18\nTheater=SNOW\n[IsoMapPack5]\n[OverlayPack]\n1=${solidOverlayPack(255)}
[OverlayDataPack]\n1=${solidOverlayPack(0)}\n[Waypoints]\n0=${human?20029:15017}\n1=${human?15017:20029}
[Structures]\n${objects.map(([house,type,x,y],i)=>`${i}=${house},${type},256,${x},${y},0,None,0,0,1,Guard,0,0,0,0,0`).join('\n')}
[Units]\n${mode==='open'?`0=${opponent},VAN,256,22,20,0,Guard,None,0,0,0,0,0,0`:''}\n`);
    const water=mode==='zero'?[[19,23],[22,23],[24,26],[28,26]]:[[19,23],[20,23],[22,23],[23,23],[24,26],[25,26],[28,26],[29,26],...(mode==='switch'?[[34,26]]:[])];
    for(const t of map.tiles)if(t&&t.ry>=22&&(mode==='wide'||water.some(([x,y])=>t.rx===x&&t.ry===y)))t.tileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile('[Battle]\n0=Battle,Authored naval factory,fixture.ini,standard,yes'),()=>cfg);
    const aiPlayers=[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Brutal}],commands:string[]=[];
    const opts=replayInput?JSON.parse(JSON.stringify(replayInput.gameOpts)):{gameSpeed:5,gameMode:0,credits:bank,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,
        humanPlayers:[{name:'Blue',countryId:0,colorId:0,startPos:0,teamId:0}],aiPlayers};
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,opts as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),{debug:(text:string)=>commands.push(text)},'legacy',edition,phobos?'0.4.0.2':'none');
    const blue=game.getPlayerByName('Blue'),bot=game.getPlayerByName(game.getAiPlayerName(opts.aiPlayers[0]));game.init(replayInput?undefined:blue);game.start();
    const player=human?blue:bot,enemy=human?bot:blue;
    const submarine=inspectPlacement?{rules:{} as any,turns:[] as any[],hashes:[] as any[],shots:[] as any[],hits:[] as any[],
        target:null as any,zeroProbe:null as any,replayWire:'',checkpoints:[] as any[],settledObstacles:[] as any[],probeInvariant:false}:undefined;
    const replay=inspectPlacement?(replayInput??new Replay()):undefined;
    if(replay&&!replayInput) {
        replay.gameOpts=JSON.parse(JSON.stringify(opts));replay.gameId='71';replay.gameTimestamp=1;
        replay.name=shipLocomotor?'Authored paid Ship-locomotor placement':'Authored paid underwater placement';replay.engineVersion=version;replay.modHash=shipLocomotor?'authored-paid-ship-locomotor-v5':'authored-paid-underwater-v4';
    }
    const recorder=replay&&!replayInput?new ReplayRecorder(game,replay):undefined;
    let viewerTurns:ReplayTurnManager|undefined;
    if(replayInput){
        const factory=new ActionFactory();new ActionFactoryReg().register(factory,game,undefined);
        viewerTurns=new ReplayTurnManager(game,replayInput,factory);viewerTurns.init();
        submarine!.turns=replayInput.actionRecords.map(a=>({tick:a.tick,player:a.playerId,type:a.actionType,wire:Array.from(a.data)}));
    }
    const setup=(p:any)=>{const q=new ActionQueue(),f=new ActionFactory();new ActionFactoryReg().register(f,game,p.name);
        const turns=new SoloPlayTurnManager(game,p,q,undefined,{recordActions(tick,actions){
            if(submarine) for(const a of actions) submarine.turns.push({tick,player:p.playerListIndex,type:a.actionType,wire:Array.from(a.serialize())});
            recorder?.recordActions(tick,actions);
        },recordPreTurn(tick){recorder?.recordPreTurn(tick);}});turns.init();return {q,f,turns,api:new ActionsApi(game as any,f,q,p)};};
    const own=setup(player),other=setup(enemy),type=game.rules.getObject('SKIFF',ObjectType.Vehicle),queue=player.production.getQueue(QueueType.Ships);
    let heldTicket:ReturnType<typeof queue.getFirst>;
    let currentProbe:any,preHead:ReturnType<typeof queue.getFirst>;
    const cell=(t:any)=>t?[t.rx,t.ry]:null;
    const heads=()=>({status:queue.status,size:queue.currentSize,quantity:queue.getFirst()?.quantity??null,paid:queue.getFirst()?.creditsSpent??null,
        progress:queue.getFirst()?.progress??null,bank:player.credits,nextId:game.nextObjectId.value,built:player.getUnitsBuilt(ObjectType.Vehicle)});
    function placementProbe(){
        const f=player.production.getPrimaryFactory(FactoryType.NavalUnitType);
        const rally=f?.rallyTrait?.getRallyPoint(),internal=rally&&f.factoryTrait.computeInternalRallyPoint(f,FactoryType.NavalUnitType,rally,game.map);
        const legal=internal&&f.rallyTrait.findOrdinaryNavalSpawnTile(internal,game.map,f.tile.z);
        return {tick:game.currentTick,...heads(),factory:f?.id??null,ready:f?.buildStatus??null,
            rally:cell(rally),internal:cell(internal),legal:cell(legal),available:player.production.isAvailableForProduction(type)};
    }
    if(submarine) {
        submarine.rules={underwater:type.underwater,naval:type.naval,locomotor:type.locomotor,speedType:type.speedType,movementZone:type.movementZone,
            organic:type.organic,spawns:type.spawns??null,passengers:type.passengers,...(shipLocomotor?{locomotorClsId:type.locomotorClsId}:{})};
        game.events.subscribe(EventType.WeaponFire,(e:any)=>{
            if(e.gameObject?.owner===enemy&&e.gameObject.name==='VAN') submarine.shots.push({tick:game.currentTick,source:e.gameObject.id,weapon:e.weapon.rules.name});
        });
        game.events.subscribe(EventType.InflictDamage,(e:any)=>{
            if(e.target?.owner===player&&e.target.name==='SKIFF') submarine.hits.push({tick:game.currentTick,target:e.target.id,source:e.attacker?.obj?.id??null,
                weapon:e.attacker?.weapon?.rules?.name??null,damage:e.damageHitPoints,prev:e.prevHealth,current:e.currentHealth});
        });
    }
    const births:any[]=[],deaths:any[]=[],wire:any[]=[],obstacles={checked:0,blocked:0,open:0,reserved:0,static:0,gate:0,disagreements:[] as any[]};
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{
        const unit=e.target;if(unit.name!=='SKIFF'||unit.owner!==player)return;
        const existing=game.map.terrain.findObstacles({tile:unit.tile,onBridge:undefined},unit);
        births.push({id:unit.id,tick:game.currentTick,at:[unit.tile.rx,unit.tile.ry],terrain:unit.tile.terrainType,paid:queue.getFirst()?.creditsSpent??null,
            value:unit.purchaseValue,bankAtBirth:player.credits,fromHeldTicket:!!heldTicket&&queue.getFirst()===heldTicket,obstacleIds:existing.map(x=>(x.obj as any).id),passableSpeed:game.map.terrain.getPassableSpeed(unit.tile,SpeedType.Float,false,false),
            primary:player.production.getPrimaryFactory(FactoryType.NavalUnitType)?.id,
            ...(submarine?{submarine:{hasTrait:!!unit.submergibleTrait,atBirth:unit.submergibleTrait?.isSubmerged()??null,zone:unit.zone,
                pre:currentProbe,samePreHead:!!preHead&&preHead===queue.getFirst(),event:heads()}}:{})});
        // The freshly born real ordinary mover has not acquired a movement
        // task/reservation yet. Omit its own cell (existing query skips its
        // own identity, pure pre-allocation query sees all live occupants).
        // Check every other real map cell against the live existing query.
        for(const tile of game.map.tiles.getAll()){
            if(tile===unit.tile)continue;
            const onBridge=game.map.tileOccupation.getBridgeOnTile(tile),node={tile,onBridge};
            const actual=game.map.terrain.findObstacles(node,unit),pure=game.map.terrain.hasOrdinaryNavalSpawnObstacle(node);
            obstacles.checked++;if(actual.length)obstacles.blocked++;else obstacles.open++;
            if(actual.some(o=>o.static))obstacles.static++;
            if(actual.some(o=>o.obj.isBuilding()&&o.obj.rules.gate))obstacles.gate++;
            if(actual.some(o=>o.obj.isUnit()&&o.obj.tile!==tile))obstacles.reserved++;
            if(pure!==!!actual.length)obstacles.disagreements.push({at:[tile.rx,tile.ry],unit:unit.id,actual:actual.map(o=>(o.obj as any).id),pure});
        }
    });
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target?.owner===player&&e.target.name==='SKIFF')deaths.push({id:e.target.id,tick:game.currentTick});});
    function tick(which=own){const i=births.length;
        if(submarine){preHead=queue.getFirst();currentProbe=placementProbe();}
        const turns=viewerTurns??which.turns;
        if(!turns.doGameTurn(game.currentTick*turns.getTurnMillis()))throw Error('Actual authored turn did not commit');for(const b of births.slice(i)){
        const f=[...player.buildings].find((x:any)=>x.factoryTrait?.deliveringUnit?.id===b.id);b.actualFactory=f?.id??null;b.factoryName=f?.name??null;
        if(submarine)b.submarine.post=heads();}
        if(submarine)submarine.hashes.push({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash()});
    }
    function step(n:number){while(n-->0)tick();}
    function submit(kind:UpdateType,quantity:number){const out=own.f.create(ActionType.UpdateQueue);out.queueType=QueueType.Ships;out.updateType=kind;out.item=type;out.quantity=quantity;
        const incoming=own.f.create(ActionType.UpdateQueue);incoming.unserialize(out.serialize());if(!viewerTurns)own.q.push(incoming);tick();wire.push({kind,quantity,tick:game.currentTick,size:queue.currentSize,status:queue.status});}
    function owned(){return player.getOwnedObjects().filter(o=>o.name==='SKIFF'&&!o.isDestroyed&&!o.isDisposed).map(o=>({id:o.id,at:[o.tile.rx,o.tile.ry],terrain:o.tile.terrainType,spawned:o.isSpawned,
            ...(submarine?{hasSubmergible:!!o.submergibleTrait,submerged:o.submergibleTrait?.isSubmerged()??null,zone:o.zone}:{})}));}
    const yards=()=>[...player.buildings].filter((b:any)=>b.factoryTrait?.type===FactoryType.NavalUnitType);
    const watch=()=>({tick:game.currentTick,credits:player.credits,nextObjectId:game.nextObjectId.value,built:player.getUnitsBuilt(ObjectType.Vehicle),history:player.getLimitedUnitsBuilt('SKIFF'),
        owned:owned(),queue:queue.captureState(),primary:player.production.getPrimaryFactory(FactoryType.NavalUnitType)?.id,
        yards:yards().map((f:any)=>({id:f.id,name:f.name,at:[f.tile.rx,f.tile.ry],status:f.buildStatus,health:f.healthTrait.getHitPoints(),rally:[f.rallyTrait.getRallyPoint()?.rx,f.rallyTrait.getRallyPoint()?.ry]})),births:births.slice(),deaths:deaths.slice(),enemyKills:enemy.getUnitsKilled(ObjectType.Vehicle)});
    try{
        step(1);const initial=watch();if(submarine&&mode==='zero')submarine.zeroProbe=placementProbe();submit(UpdateType.Add,3);submit(UpdateType.AddNext,9);const admitted=watch();step(factories===1?850:450);
        const before=watch(),ticket=heldTicket=queue.getFirst();step(100);const held=watch(),sameHeldTicket=!!ticket&&queue.getFirst()===ticket;
        if(submarine) {
            const stamp=()=>[game.getHash(),game.prng.getHash(),game.nextObjectId.value,player.credits,game.world.getAllObjects().length];
            const initialStamp=stamp();placementProbe();
            // Already naturally submerged live movers have the same Float
            // ground-occupancy and reserved-path predicate. Skip the actual
            // mover's own location/reservations, since the preallocation
            // query intentionally has no self identity to omit.
            for(const u of player.getOwnedObjects().filter((x:any)=>x.name==='SKIFF'&&x.isSpawned&&!x.isDestroyed&&(x.submergibleTrait?.isSubmerged()||(shipLocomotor&&!underwater)))) {
                let checked=0,blocked=0,open=0;const disagreement:any[]=[];
                for(const tile of game.map.tiles.getAll()) {
                    const onBridge=game.map.tileOccupation.getBridgeOnTile(tile),node={tile,onBridge};
                    if((tile===u.tile&&!!u.onBridge===!!onBridge)||u.moveTrait.reservedPathNodes.some((r:any)=>r.tile===tile&&!!r.onBridge===!!onBridge))continue;
                    const actual=game.map.terrain.findObstacles(node,u),pure=game.map.terrain.hasOrdinaryNavalSpawnObstacle(node);
                    checked++;if(actual.length)blocked++;else open++;
                    if(pure!==!!actual.length)disagreement.push({at:cell(tile),actual:actual.map(x=>(x.obj as any).id),pure});
                }
                submarine.settledObstacles.push({id:u.id,submerged:u.submergibleTrait?.isSubmerged()??null,checked,blocked,open,disagreement});
            }
            submarine.probeInvariant=JSON.stringify(stamp())===JSON.stringify(initialStamp);
        }
        let afterAction=held,sameBeforeActionTicket=false;let lost:number|null=null;
        if(mode==='open'){
            sameBeforeActionTicket=!!ticket&&ticket===queue.getFirst();const target=player.getOwnedObjects().find(o=>o.name==='SKIFF'&&!o.isDestroyed);const attacker=enemy.getOwnedObjects().find(o=>o.name==='VAN');
            if(!target||!attacker)throw Error('Missing actual naval loss actors');lost=target.id;
            if(submarine)submarine.target={id:target.id,attacker:attacker.id,submerged:target.submergibleTrait?.isSubmerged()??null,
                visible:!game.mapShroudTrait.getPlayerShroud(enemy)?.isShrouded(target.tile,target.tileElevation),
                x:target.tile.rx,y:target.tile.ry,zone:target.zone,hp:target.healthTrait.getHitPoints(),tick:game.currentTick};
            if(!viewerTurns)other.api.orderUnits([attacker.id],OrderType.Attack,target.id);
            tick(other);for(let n=0;n<300&&!target.isDestroyed;n++)tick();if(!target.isDestroyed)throw Error('Actual hostile loss did not occur');
            for(let n=0;n<60&&births.length===held.births.length;n++)tick();afterAction=watch();step(150);
        }else if(mode==='cancel'){
            sameBeforeActionTicket=!!ticket&&ticket===queue.getFirst();submit(UpdateType.Cancel,queue.currentSize);afterAction=watch();step(100);
        }else if(mode==='switch'){
            sameBeforeActionTicket=!!ticket&&ticket===queue.getFirst();const alternate=yards().find(f=>f.name==='FIELD_B');if(!alternate)throw Error('No alternate shipyard');
            if(!viewerTurns)own.api.orderUnits([alternate.id],OrderType.DeploySelected);tick();for(let n=0;n<60&&births.length===held.births.length;n++)tick();afterAction=watch();step(150);
        }
        if(replay&&submarine){
            if(!replayInput)replay.finish(game.currentTick);
            else if(game.currentTick!==replay.finishedTick||viewerTurns!.doGameTurn(game.currentTick*viewerTurns!.getTurnMillis())!==false||
                !viewerTurns!.isFinished()||viewerTurns!.getErrorState())throw Error('Record-only viewer failed at exact committed frontier');
            submarine.replayWire=replay.serialize();submarine.checkpoints=replay.hashCheckpoints.map(h=>({...h}));
        }
        return {initial,admitted,before,held,afterAction,after:watch(),sameHeldTicket,sameBeforeActionTicket,lost,wire,obstacles,...(submarine?{submarine}:{}),waterCount:[...map.tiles].filter(t=>t&&t.tileNum===1).length,ai:player.isAi,
            autonomousShipOrders:commands.filter(c=>c.includes('Add to queue SKIFF'))};
    }finally{viewerTurns?.dispose();own.turns.dispose();other.turns.dispose();game.dispose();}
}
