import { expect, test } from 'bun:test';
import { IniFile } from '@/data/IniFile';
import { MapFile } from '@/data/MapFile';
import { TerrainType } from '@/engine/type/TerrainType';
import { GameFactory } from '@/game/GameFactory';
import { GameModes } from '@/game/ini/GameModes';
import { AiDifficulty } from '@/game/gameopts/GameOpts';
import { BoxedVar } from '@/util/BoxedVar';
import { ActionQueue } from '@/game/action/ActionQueue';
import { ActionType } from '@/game/action/ActionType';
import { ActionFactory } from '@/game/action/ActionFactory';
import { ActionFactoryReg } from '@/game/action/ActionFactoryReg';
import { UpdateType } from '@/game/action/UpdateQueueAction';
import { Crc32 } from '@/data/Crc32';
import { Replay } from '@/network/gamestate/Replay';
import { ReplayRecorder } from '@/network/gamestate/ReplayRecorder';
import { ReplayTurnManager } from '@/network/gamestate/ReplayTurnManager';
import { createHash } from 'node:crypto';
import { GameApi } from '@/game/api/GameApi';
import { SpeedType } from '@/game/type/SpeedType';
import { QueueType, QueueStatus } from '@/game/player/production/ProductionQueue';
import { EventType } from '@/game/event/EventType';
import { OrderType } from '@/game/order/OrderType';
import { SoloPlayTurnManager } from '@/network/gamestate/SoloPlayTurnManager';
import { BuiltInBotAdapter } from '@/game/ai/thirdpartbot/builtIn/BuiltInBotAdapter';
import { BuiltInBot } from '@/game/ai/thirdpartbot/builtIn/bot/bot';
import { rules, art, solidOverlayPack } from '@/test/helpers/AuthoredRelayContent';

// All map/rules inputs authored. No direct AI actions, forced tick/health/credits,
// synthetic awareness or order admission; only actual natural solo turns.
const COST = 8000, COASTAL_COST = 1200, BANK = 9000;
const BOUNDARY = 5400;
type ExpansionOpts={repacks:boolean;busy:boolean;aiBaseNormal?:boolean;armory?:boolean;race?:boolean;maxTick?:number;
    policy?:'coastal-v1'|'coastal-v2'; mode?:1|9; trace?:boolean; viewer?:Replay; coastal?:boolean};
function runExpansion({ repacks, busy, aiBaseNormal = false, armory = false, race = false, maxTick = 5680,
    policy, mode=1, trace=false, viewer, coastal=false }:ExpansionOpts) {
    const targetName=coastal?"NAYARD":"NAHAND", cost=coastal?COASTAL_COST:COST;
    const cfg = rules.clone().mergeWith(new IniFile(`[General]
BaseUnit=VAN,SMCV
BuildSpeed=0.85
BuildupTime=0.01
MaximumQueuedObjects=5
MultipleFactory=1
${aiBaseNormal?'AIBaseNormal=yes':''}
[DEPOT]
Owner=Indigo
Strength=10000
TechLevel=-1
Sight=9
[MECHANIC]
TechLevel=-1
[VAN]
TechLevel=-1
[BuildingTypes]
1=NACNST
2=NAWEAP
3=NAREFN
4=${targetName}
${race?"5=EXPUNLOCK":""}
[NACNST]
Owner=Ochre
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
UndeploysInto=SMCV
Cost=3000
Strength=3000
TechLevel=-1
Power=500
Sight=14
Selectable=yes
[NAWEAP]
Owner=Ochre
Factory=UnitType
WeaponsFactory=yes
BaseNormal=yes
Strength=1000
TechLevel=-1
Power=-20
Sight=11
[NAREFN]
Owner=Ochre
Refinery=yes
BaseNormal=yes
Strength=1000
TechLevel=-1
Power=-15
Sight=11
[${targetName}]
Owner=Ochre
Factory=${coastal?"UnitType\nNaval=yes\nWaterBound=yes":"InfantryType"}
BaseNormal=yes
BuildCat=${armory?"Combat":"Tech"}
TechLevel=${busy?1:-1}
BuildLimit=1
Prerequisite=NACNST${race?",EXPUNLOCK":""}
Adjacent=8
Strength=800
Cost=${cost}
Power=-10
Sight=8
${race?"[EXPUNLOCK]\nOwner=Indigo,Ochre\nTechLevel=-1\nStrength=1000\nBaseNormal=no\nSight=6":""}
[VehicleTypes]
1=SMCV
2=HTNK
${coastal?"3=HYD":""}
[SMCV]
Owner=Ochre
DeploysInto=NACNST
Strength=3000
Cost=3000
TechLevel=-1
Selectable=yes
Speed=6
ROT=8
Sight=10
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[HTNK]
Owner=Ochre
Strength=500
Cost=700
TechLevel=-1
Selectable=yes
IsSelectableCombatant=yes
Speed=6
ROT=8
Sight=11
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Primary=ProbeGun
CanPassiveAquire=no
CanRetaliate=no
${coastal?`[HYD]
Owner=Ochre
Strength=200
Cost=150
TechLevel=1
BuildLimit=2
Prerequisite=NAYARD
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
Primary=ProbeGun
CanPassiveAquire=no
CanRetaliate=no
Trainable=no`:''}
[ProbeGun]
Range=3
Damage=1
ROF=600
Speed=100
Projectile=ProbeInstant
Warhead=DAMAGE
[ProbeInstant]
Inviso=yes
AG=yes
AA=no
[Clear]
Buildable=yes
Track=100%
Wheel=100%
Foot=100%
${coastal?"Float=0%\n[Water]\nFloat=100%\nTrack=0%\nWheel=0%\nFoot=0%":""}
`));
    const gfx = art.clone().mergeWith(new IniFile('[NACNST]\nFoundation=2x2\n[NAWEAP]\nFoundation=2x2\n[NAREFN]\nFoundation=2x2\n'+(coastal?'[NAYARD]\nFoundation=4x4\n[HYD]\nVoxel=yes':'[NAHAND]\nFoundation=1x1')+'\n[SMCV]\nVoxel=yes\n[HTNK]\nVoxel=yes'+(race?'\n[EXPUNLOCK]\nFoundation=1x1':'')));
    const map = new MapFile().fromString(`[Basic]
Name=${coastal?"Authored normal AI coastal yard and repack admission":"Authored normal AI expansion paid structure witness"}
MultiplayerOnly=yes
[Map]
Size=0,0,40,32
LocalSize=2,3,35,24
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=38017
1=22036
[Structures]
0=Blue,DEPOT,256,15,38,0,None,0,0,1,Guard,0,0,0,0,0
1=Spawn2,NACNST,256,38,22,0,None,0,0,1,Guard,0,0,0,0,0
2=Spawn2,NAREFN,256,40,22,0,None,0,0,1,Guard,0,0,0,0,0
3=Spawn2,NAWEAP,256,38,24,0,None,0,0,1,Guard,0,0,0,0,0
${race?"4=Blue,EXPUNLOCK,256,42,22,0,HANDTAG,0,0,1,Guard,0,0,0,0,0":""}
[Units]
0=Spawn2,HTNK,256,41,25,0,Guard,None,0,0,0,0,0,0
${race?`[Tags]
HANDTAG=0,Actual timed prerequisite handover,HAND
[Triggers]
HAND=Blue,<none>,Actual prerequisite handover,0,1,1,1,0
[Events]
HAND=1,13,0,362
[Actions]
HAND=1,14,0,4476,0,0,0,0,A`:''}`);
    // Authored adjacent coastal geometry is set before world creation, not
    // by mutating live terrain, visibility or occupancy.
    if(coastal)for(const t of map.tiles)if(t.rx>=30&&t.rx<=37&&t.ry>=24&&t.ry<=30)t.tileNum=1;
    const waterCells=map.tiles.filter(t=>t.tileNum===1).length;
    const terrain = {getTileImage:(n:number)=>({terrainType:coastal&&n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes = new GameModes(new IniFile(`[Battle]\n${mode}=Battle,Authored expansion,fixture.ini,${mode===1?'standard':'teamgame'},yes`),()=>cfg);
    const opts = { gameSpeed:5, gameMode:mode, credits:BANK, unitCount:0, maxSlots:2, shortGame:false, multiEngineer:false, cratesAppear:false, superWeapons:false, mcvRepacks:repacks,
        humanPlayers:[{name:'Blue',countryId:0,colorId:0,startPos:0,teamId:0}], aiPlayers:[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Normal}],
        ...(policy?{ordinaryNavalAi:policy,offlineSkirmishContentIdentity:'prepared-v1',mapDigest:Crc32.calculateCrc(new TextEncoder().encode(map.toString())).toString(16)}:{}) };
    if(viewer&&JSON.stringify(viewer.gameOpts)!==JSON.stringify(opts))throw Error('Replay authored lobby identity changed');
    const processed:string[]=[];
    const game=GameFactory.create(map as any,terrain,cfg,gfx,new IniFile(),new IniFile(),[],71,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),{debug:(text:string)=>{if(/NAHAND|NAYARD|NACNST|pack-up|pack the conyard/.test(text))processed.push(text);}},'legacy','none','none');
    const local=game.getPlayerByName('Blue'), bot=game.getPlayerByName(game.getAiPlayerName(opts.aiPlayers[0]));
    game.init(viewer?undefined:local);game.start();
    const manager=game.botManager as any, adapter=manager.bots.get(bot), inner=adapter?.innerBot;
    if (!(adapter instanceof BuiltInBotAdapter && inner instanceof BuiltInBot && inner.profile?.id==='normal' && bot.isAi)) throw Error('Actual Normal bot missing');
    const actions=manager.actionQueue as ActionQueue;
    const record=new Replay();record.gameId='71';record.gameTimestamp=1;record.gameOpts=opts;
    record.engineVersion='0.1';record.modHash='authored-expansion-pack-runtime';
    const actionFactory=new ActionFactory();new ActionFactoryReg().register(actionFactory,game,viewer?undefined:local.name);
    const turns=viewer?new ReplayTurnManager(game,viewer,actionFactory):
        new SoloPlayTurnManager(game,local,new ActionQueue(),undefined,new ReplayRecorder(game,record));turns.init();
    const yard=[...bot.buildings].find(o=>o.name==='NACNST') as any;
    const target=game.rules.getBuilding(targetName), qtype=bot.production!.getQueueTypeForObject(target), q=bot.production!.getQueue(qtype);
    if (!yard?.isSpawned||!yard.rules.undeploysInto||yard.rules.undeploysInto!=='SMCV')throw Error('Actual repackable yard missing');
    const itemState=()=>{const it=q.getFirst();return {status:q.status,size:q.currentSize,name:it?.rules.name??null,spent:it?.creditsSpent??null,cost:it?.creditsEach??null,progress:it?.progress??null,bank:bot.credits};};
    const awareness=()=>{const a=inner.matchAwareness,threat=a?.getThreatCache();return {candidates:a?.getNextExpansionCandidates()?.length??0,
        own:threat?.totalAvailableAntiGroundFirepower??null,enemy:threat?.totalOffensiveLandThreat??null,
        ready:a?.getBuildSpaceCache()?.isFinished()??false};};
    const missions=()=>inner.missionController.getMissions().map((m:any)=>m.getUniqueName());
    const factory=()=>inner.strategy.expansionFactory;
    let firstTicket:any, beforeBoundary:any, scheduled:any, firstLoss:any, paidReady:any;
    const api=coastal?new GameApi(game,true):undefined;
    const admissionSamples:any[]=[], births:any[]=[];
    const adds:any[]=[], packOrders:any[]=[], morphs:any[]=[], places:any[]=[], sample:any[]=[], ownerEvents:any[]=[];
    const worldTrace:number[][]=[], actionTrace:any[]=[];
    game.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>{if(e.target?.name==='EXPUNLOCK')ownerEvents.push({tick:game.currentTick,id:e.target.id,previous:e.prevOwner?.name,owner:e.target.owner.name});});
    game.events.subscribe(EventType.ObjectMorph,(e:any)=>{if(e.from===yard)morphs.push({tick:game.currentTick,from:e.from.id,to:e.to.id,toName:e.to.name,queue:itemState()});});
    game.events.subscribe(EventType.BuildingPlace,(e:any)=>{if(e.target.owner===bot&&e.target.name===targetName)places.push({tick:game.currentTick,id:e.target.id,value:e.target.purchaseValue,...(coastal?{tile:[e.placementTile.rx,e.placementTile.ry]}:{})});});
    if(coastal)game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{
        if(e.target.owner===bot&&e.target.name==='HYD')births.push({tick:game.currentTick,id:e.target.id,paid:e.paid,value:e.target.purchaseValue,
            tile:[e.target.tile.rx,e.target.tile.ry],float:game.map.terrain.getPassableSpeed(e.target.tile,SpeedType.Float,false,false)>0});
    });
    const initial={tick:game.currentTick,bank:bot.credits,queueType:qtype,queue:itemState(),available:bot.production!.isAvailableForProduction(target),
        yard:{id:yard.id,tile:[yard.tile.rx,yard.tile.ry],status:yard.buildStatus,ready:yard.isSpawned,canUndeploy:yard.rules.undeploysInto},
        refineries:[...bot.buildings].filter(o=>o.rules.refinery).map(o=>o.name),wars:[...bot.buildings].filter(o=>o.rules.weaponsFactory).map(o=>o.name),
        role:bot.aiDifficulty,mode:game.gameOpts.gameMode,repacks:game.gameOpts.mcvRepacks};
    try {
        while(game.currentTick<maxTick&&!bot.defeated&&!local.defeated){
            const tick=game.currentTick, before=itemState(), head=q.getFirst();
            if(!firstTicket&&head?.rules===target)firstTicket=head;
            if(api&&((tick>=5428&&tick<=5448)||(tick>=6300&&tick<=6350))){const reserve=inner.queueController.config?.unitReserveCredits??600;
                admissionSamples.push({tick,queue:before,available:bot.production!.isAvailableForProduction(target),reserve,
                    site:api.findOrdinaryCoastalAiYardSite(bot.name,target,reserve),pack:api.getOrdinaryAiConyardPackAdmission(bot.name,yard.id),
                    packAt:factory().lastConyardPackAt,missions:missions(),shipQueue:bot.production!.getQueue(QueueType.Ships).status,pendingBuildingAdd:inner.context.player.actions.hasPendingBuildingQueueAdd(),
                    requests:[...inner.missionController.getRequestedUnitTypes()].map(([name,r]:any)=>({name,location:r.specificLocation!==null})),
                    pending:actions.peekAll().map((a:any)=>({actor:a.player.name,type:a.actionType,item:a.item?.name,queue:a.queueType,update:a.updateType,order:a.orderType,wire:Array.from(a.serialize())}))});}
            if(tick===BOUNDARY-1)beforeBoundary={tick,queue:before,awareness:awareness(),missions:missions(),packAt:factory().lastConyardPackAt,same:head===firstTicket};
            if(!paidReady&&before.status===QueueStatus.Ready&&head===firstTicket&&head?.rules===target)
                paidReady={tick,queue:before,same:true};
            if(trace) {
                worldTrace.push([tick,game.getHash(),game.prng.getHash()]);
                const wires=actions.peekAll().map((a:any)=>({player:a.player.name,type:a.actionType,operand:Array.from(a.serialize())}));
                if(wires.length)actionTrace.push({tick,wires});
            }
            let selected:number[]=[];
            for(const a of actions.peekAll() as any[]){
                if(a.player!==bot)continue;
                if(a.actionType===ActionType.SelectUnits) selected=[...a.unitIds];
                if(a.actionType===ActionType.UpdateQueue&&a.item===target)adds.push({tick,update:a.updateType,bytes:Array.from(a.serialize()),queue:before});
                if(a.actionType===ActionType.OrderUnits&&a.orderType===OrderType.Move&&selected.includes(yard.id))packOrders.push({tick,selected,target:[a.target?.tile?.rx,a.target?.tile?.ry],bytes:Array.from(a.serialize()),queue:before});
            }
            if(!turns.doGameTurn(tick*turns.getTurnMillis()))throw Error('Natural turn refused at '+tick);
            const now=itemState();
            if(!scheduled&&missions().includes('pack-up-'+yard.id))scheduled={tick:game.currentTick,packAt:factory().lastConyardPackAt,queue:now,awareness:awareness(),same:q.getFirst()===firstTicket};
            if(firstTicket&&!firstLoss&&q.getFirst()!==firstTicket)firstLoss={tick:game.currentTick,before,after:now,yardSpawned:yard.isSpawned,yardStatus:yard.buildStatus,available:bot.production!.isAvailableForProduction(target)};
            if(game.currentTick%1000===0||game.currentTick===BOUNDARY) {const row={tick:game.currentTick,queue:now,awareness:awareness(),packAt:factory().lastConyardPackAt};sample.push(row);console.log('AI_EXPANSION_SAMPLE '+JSON.stringify(row));}
        }
        const terminalHash=game.getHash(), terminalPrng=game.prng.getHash();
        if(viewer){
            if(game.currentTick!==viewer.finishedTick || turns.doGameTurn(game.currentTick*turns.getTurnMillis()) ||
                !(turns as ReplayTurnManager).isFinished() || turns.getErrorState()) throw Error('Actual viewer frontier not reached');
        }else record.finish(game.currentTick);
        return {waterCells,admissionSamples,births,initial,beforeBoundary,scheduled,adds,packOrders,morphs,places,firstLoss,paidReady,sample,ownerEvents,worldTrace,actionTrace,
            replay:viewer??record,terminalHash,terminalPrng,final:{tick:game.currentTick,queue:itemState(),same:q.getFirst()===firstTicket,awareness:awareness(),missions:missions(),packAt:factory().lastConyardPackAt,yardSpawned:yard.isSpawned,yardStatus:yard.buildStatus,botDefeated:bot.defeated,humanDefeated:local.defeated,innerErrorFree:adapter.lastInnerBotErrorTick===-Infinity},processed};
    } finally { turns.dispose();game.dispose(); }
}

test('ordinary real Normal AI should not repack its sole yard while the same paid Structures head is in flight',()=>{
    const r=runExpansion({repacks:true,busy:true});
    console.log('AI_EXPANSION_BUSY '+JSON.stringify({...r,replay:undefined}));
    expect(r.initial.available).toBe(true);
    expect(r.beforeBoundary?.queue.name).toBe('NAHAND');
    expect(r.beforeBoundary?.queue.status).toBe(QueueStatus.Active);
    expect(r.beforeBoundary?.queue.spent).toBeGreaterThan(0);
    expect(r.beforeBoundary?.queue.spent).toBeLessThan(COST);
    expect(r.beforeBoundary?.awareness.candidates).toBeGreaterThan(0);
    expect(r.beforeBoundary?.awareness.own).toBeGreaterThan(r.beforeBoundary?.awareness.enemy);
    expect(r.final.botDefeated||r.final.humanDefeated).toBe(false);
    expect(r.final.tick).toBe(5680);
    expect(r.initial.queueType).toBe(QueueType.Structures);
    expect(r.final.innerErrorFree).toBe(true);
    expect(r.packOrders).toEqual([]);
    expect(r.morphs).toEqual([]);
    expect(r.firstLoss).toBeUndefined();
    expect(r.final.same).toBe(true);
    expect(r.final.queue.spent).toBeGreaterThan(r.beforeBoundary!.queue.spent);
    expect(r.final.queue.bank).toBe(BANK-r.final.queue.spent!);
    expect(r.final.packAt).toBe(Number.MIN_VALUE);
    expect(r.scheduled).toBeUndefined();
},120000);


function expansionFrontier(r: ReturnType<typeof runExpansion>) {
    expect(r.final.tick).toBe(5680);
    expect(r.final.innerErrorFree).toBe(true);
    expect(r.final.botDefeated||r.final.humanDefeated).toBe(false);
    expect(r.beforeBoundary!.awareness.candidates).toBeGreaterThan(0);
    expect(r.beforeBoundary!.awareness.own).toBeGreaterThan(r.beforeBoundary!.awareness.enemy);
}
test('unbusy true lobby repacks retain genuine normal AI expansion and morph',()=>{
    const r=runExpansion({repacks:true,busy:false});console.log('AI_EXPANSION_IDLE '+JSON.stringify(r));
    expansionFrontier(r);
    expect(r.beforeBoundary!.queue.status).toBe(QueueStatus.Idle);
    expect(r.packOrders.length).toBeGreaterThan(0);
    expect(r.morphs).toHaveLength(1);
    expect(r.morphs[0].toName).toBe('SMCV');
    expect(r.final.yardSpawned).toBe(false);
    expect(r.firstLoss).toBeUndefined();
    expect(r.final.packAt).toBeGreaterThanOrEqual(BOUNDARY);
},120000);
test('disabled lobby repacks must not schedule or emit an impossible AI pack order',()=>{
    const r=runExpansion({repacks:false,busy:false});console.log('AI_EXPANSION_REPACKS_DISABLED '+JSON.stringify(r));
    expansionFrontier(r);
    expect(r.beforeBoundary!.queue.status).toBe(QueueStatus.Idle);
    expect(r.final.yardSpawned).toBe(true);
    expect(r.morphs).toEqual([]);
    expect(r.packOrders).toEqual([]);
    expect(r.scheduled).toBeUndefined();
    expect(r.final.packAt).toBe(Number.MIN_VALUE);
},120000);
test('existing authored AIBaseNormal layout continues to hold ordinary expansion',()=>{
    const r=runExpansion({repacks:true,busy:false,aiBaseNormal:true});console.log('AI_EXPANSION_BASE_NORMAL '+JSON.stringify(r));
    expansionFrontier(r);
    expect(r.final.yardSpawned).toBe(true);
    expect(r.packOrders).toEqual([]);
    expect(r.morphs).toEqual([]);
    expect(r.scheduled).toBeUndefined();
    expect(r.final.packAt).toBe(Number.MIN_VALUE);
},120000);
test('ordinary real Normal AI should also keep the paid Armory head when the sole yard is busy',()=>{
    const r=runExpansion({repacks:true,busy:true,armory:true});console.log('AI_EXPANSION_ARMORY '+JSON.stringify(r));
    expansionFrontier(r);
    expect(r.initial.queueType).toBe(QueueType.Armory);
    expect(r.beforeBoundary!.queue.name).toBe('NAHAND');
    expect(r.beforeBoundary!.queue.status).toBe(QueueStatus.Active);
    expect(r.beforeBoundary!.queue.spent).toBeGreaterThan(0);
    expect(r.beforeBoundary!.queue.spent).toBeLessThan(COST);
    expect(r.packOrders).toEqual([]);
    expect(r.morphs).toEqual([]);
    expect(r.firstLoss).toBeUndefined();
    expect(r.final.same).toBe(true);
    expect(r.final.packAt).toBe(Number.MIN_VALUE);
},120000);


test('same pass actual late prerequisite grants an ordinary build request; defer the pack rather than start contradictory Add and Move',()=>{
    const r=runExpansion({repacks:true,busy:true,race:true});console.log('AI_EXPANSION_SAME_PASS '+JSON.stringify(r));
    expansionFrontier(r);
    expect(r.initial.available).toBe(false);
    expect(r.beforeBoundary!.queue.status).toBe(QueueStatus.Idle);
    expect(r.ownerEvents).toHaveLength(1);
    expect(r.ownerEvents[0].owner).toBe('@@AI1@@');
    expect(r.ownerEvents[0].tick).toBeGreaterThan(BOUNDARY);
    expect(r.adds.length).toBeGreaterThan(0);
    expect(r.adds[0].tick).toBeGreaterThan(r.ownerEvents[0].tick);
    expect(r.packOrders).toEqual([]);
    expect(r.morphs).toEqual([]);
    expect(r.firstLoss).toBeUndefined();
    expect(r.final.same).toBe(true);
    expect(r.final.queue.spent).toBeGreaterThan(0);
    expect(r.final.packAt).toBe(Number.MIN_VALUE);
},120000);

function assertCompletion(r:ReturnType<typeof runExpansion>) {
    expect(r.final.innerErrorFree).toBe(true);
    expect(r.final.botDefeated||r.final.humanDefeated).toBe(false);
    expect(r.paidReady).toBeDefined();
    expect(r.paidReady.queue).toMatchObject({status:QueueStatus.Ready,name:'NAHAND',spent:COST,cost:COST,progress:1,bank:BANK-COST});
    expect(r.paidReady.same).toBe(true);
    expect(r.places).toHaveLength(1);
    expect(r.places[0].value).toBe(COST);
    expect(r.firstLoss).toBeDefined();
    expect(r.firstLoss.yardSpawned).toBe(true);
    expect(r.firstLoss.tick).toBe(r.places[0].tick+1);
    expect(r.firstLoss.before.spent).toBe(COST);
    expect(r.firstLoss.after.status).toBe(QueueStatus.Idle);
    expect(r.firstLoss.after.bank).toBe(BANK-COST);
    expect(r.adds.filter(a=>a.update===UpdateType.Add)).toHaveLength(1);
    expect(r.packOrders).toHaveLength(1);
    expect(r.packOrders[0].tick).toBeGreaterThan(r.places[0].tick);
    expect(r.packOrders[0].queue.status).toBe(QueueStatus.Idle);
    expect(r.morphs).toHaveLength(1);
    expect(r.morphs[0].tick).toBeGreaterThan(r.packOrders[0].tick);
    expect(r.morphs[0].toName).toBe('SMCV');
    expect(r.final.packAt).toBe(r.packOrders[0].tick-1);
    expect(r.final.queue.bank).toBe(BANK-COST);
    expect(r.final.queue.status).toBe(QueueStatus.Idle);
}
const digest=(x:unknown)=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function reportCompletion(label:string,r:ReturnType<typeof runExpansion>) {
    console.log('AI_EXPANSION_COMPLETION '+JSON.stringify({label,initial:r.initial,paidReady:r.paidReady,
        places:r.places,firstLoss:r.firstLoss,adds:r.adds,packOrders:r.packOrders,morphs:r.morphs,ownerEvents:r.ownerEvents,
        final:r.final,terminalHash:r.terminalHash,terminalPrng:r.terminalPrng,worldTicks:r.worldTrace.length,
        worldDigest:digest(r.worldTrace),queuedFrames:r.actionTrace.length,actionDigest:digest(r.actionTrace),
        checkpoints:r.replay.hashCheckpoints,serializedReplay:digest(r.replay.serialize())}));
}

test('actual paid Structures ticket reaches placement before one permitted pack; independent repeat and genuine replay viewer agree on every tick and queued wire',()=>{
    const cfg:ExpansionOpts={repacks:true,busy:true,maxTick:6500,policy:'coastal-v2',trace:true};
    const live=runExpansion(cfg);reportCompletion('marked-original',live);assertCompletion(live);
    const repeat=runExpansion(cfg);reportCompletion('marked-repeat',repeat);assertCompletion(repeat);
    expect(repeat.worldTrace).toEqual(live.worldTrace);
    expect(repeat.actionTrace).toEqual(live.actionTrace);
    expect(repeat.terminalHash).toBe(live.terminalHash);expect(repeat.terminalPrng).toBe(live.terminalPrng);
    expect(repeat.replay.serialize()).toBe(live.replay.serialize());
    expect(live.replay.actionRecords).toEqual([]);expect(live.replay.hashCheckpoints.length).toBeGreaterThan(20);
    expect(live.replay.worldState).toBeUndefined();expect(live.replay.extensionState).toBeUndefined();
    const record=new Replay();record.unserialize(live.replay.serialize());
    expect(record.serialize()).toBe(live.replay.serialize());
    const viewer=runExpansion({...cfg,viewer:record});reportCompletion('marked-viewer',viewer);assertCompletion(viewer);
    expect(viewer.worldTrace).toEqual(live.worldTrace);
    expect(viewer.actionTrace).toEqual(live.actionTrace);
    expect(viewer.terminalHash).toBe(live.terminalHash);expect(viewer.terminalPrng).toBe(live.terminalPrng);
},120000);

test('actual paid Armory ticket reaches its genuine placement before the next permitted pack',()=>{
    const r=runExpansion({repacks:true,busy:true,armory:true,maxTick:6500});reportCompletion('unmarked-armory',r);assertCompletion(r);
    expect(r.initial.queueType).toBe(QueueType.Armory);
},120000);

test('actual late-prerequisite race ticket completes normally and never consumes a false cooldown',()=>{
    const r=runExpansion({repacks:true,busy:true,race:true,maxTick:12100});reportCompletion('unmarked-unlock',r);assertCompletion(r);
    expect(r.scheduled.tick).toBeLessThan(r.ownerEvents[0].tick);
    expect(r.scheduled.packAt).toBe(Number.MIN_VALUE);
    expect(r.adds[0].tick).toBeGreaterThan(r.ownerEvents[0].tick);
},120000);

// Explicit held alternate Battle lobby: the narrow Standard-id=1 policy
// does not change a legacy Team Game decision or consume its prior semantics.
test('alternate Battle lobby id9 retains the existing non-Standard pack policy',()=>{
    const r=runExpansion({repacks:false,busy:false,mode:9});
    expansionFrontier(r);
    expect(r.initial.mode).toBe(9);
    expect(r.final.yardSpawned).toBe(true);
    expect(r.morphs).toEqual([]);
    expect(r.scheduled.tick).toBeGreaterThanOrEqual(BOUNDARY);
    expect(r.packOrders.length).toBeGreaterThan(1);
    expect(r.final.packAt).toBe(r.scheduled.packAt);
},120000);

function assertCoastalAdmission(r:ReturnType<typeof runExpansion>) {
    expect(r.final.innerErrorFree).toBe(true);
    expect(r.final.botDefeated||r.final.humanDefeated).toBe(false);
    expect(r.initial.available).toBe(false);
    expect(r.waterCells).toBe(56);
    expect(r.initial.queueType).toBe(QueueType.Structures);
    expect(r.beforeBoundary.awareness.candidates).toBeGreaterThan(0);
    expect(r.scheduled.tick).toBe(5418);
    expect(r.scheduled.packAt).toBe(Number.MIN_VALUE);
    expect(r.ownerEvents).toHaveLength(1);
    expect(r.ownerEvents[0]).toMatchObject({tick:5430,owner:'@@AI1@@'});
    const first=r.adds.filter(a=>a.update===UpdateType.Add);
    expect(first).toHaveLength(1);
    expect(first[0].tick).toBe(5436);
    const quote=r.admissionSamples.find(x=>x.tick===5435),same=r.admissionSamples.find(x=>x.tick===5436);
    expect(quote).toMatchObject({available:true,site:{rx:34,ry:24,berth:{rx:35,ry:28}},pack:true});
    expect(same).toMatchObject({queue:{status:QueueStatus.Idle,size:0},pendingBuildingAdd:true,packAt:Number.MIN_VALUE});
    expect(same.requests.every((r:any)=>!r.location)).toBe(true); // no BaseBuildingMission request
    expect(same.pending.filter((a:any)=>a.actor==='@@AI1@@'&&a.type===ActionType.UpdateQueue&&a.item==='NAYARD')).toEqual([
        {actor:'@@AI1@@',type:ActionType.UpdateQueue,item:'NAYARD',queue:QueueType.Structures,update:UpdateType.Add,wire:[0,0,4,0,0,0,2,1,0]},
    ]);
    expect(r.packOrders.some(a=>a.tick===5436)).toBe(false);
    expect(r.admissionSamples.find(x=>x.tick===5437).queue).toMatchObject({name:'NAYARD',spent:1,bank:BANK-1});
}
function assertCoastalCompletion(r:ReturnType<typeof runExpansion>) {
    assertCoastalAdmission(r);
    expect(r.paidReady).toBeDefined();
    expect(r.paidReady.same).toBe(true);
    expect(r.paidReady.queue).toMatchObject({status:QueueStatus.Ready,name:'NAYARD',spent:COASTAL_COST,cost:COASTAL_COST,progress:1,bank:BANK-COASTAL_COST});
    expect(r.places).toHaveLength(1);
    expect(r.places[0].value).toBe(COASTAL_COST);
    expect(r.firstLoss).toBeDefined();
    expect(r.firstLoss.tick).toBe(r.places[0].tick+1);
    expect(r.firstLoss.yardSpawned).toBe(true);
    expect(r.firstLoss.before.spent).toBe(COASTAL_COST);
    expect(r.firstLoss.after).toMatchObject({status:QueueStatus.Idle,bank:BANK-COASTAL_COST});
    expect(r.packOrders).toHaveLength(1);
    expect(r.packOrders[0].tick).toBeGreaterThan(r.places[0].tick);
    expect(r.packOrders[0].queue.status).toBe(QueueStatus.Idle);
    expect(r.morphs).toHaveLength(1);
    expect(r.morphs[0].tick).toBeGreaterThan(r.packOrders[0].tick);
    expect(r.final.packAt).toBe(r.packOrders[0].tick-1);
    // An already-paying Ship queue is not the building-factory guard.
    const eligible=r.admissionSamples.find(x=>x.tick===r.packOrders[0].tick);
    expect(eligible).toMatchObject({pendingBuildingAdd:false,shipQueue:QueueStatus.Active});
    expect(r.births).toHaveLength(2);
    expect(r.births.every(b=>b.paid&&b.value===150&&b.float&&b.tick>r.places[0].tick)).toBe(true);
    expect(r.births.map(b=>b.tile)).toEqual([[35,28],[35,28]]);
    expect(r.final.queue.bank).toBe(BANK-COASTAL_COST-2*150);
}
function reportCoastal(label:string,r:ReturnType<typeof runExpansion>) {
    reportCompletion(label,r);console.log('AI_COASTAL_PACK_ADMISSION '+JSON.stringify({label,water:r.waterCells,
        beforeBoundary:r.beforeBoundary,scheduled:r.scheduled,admissionSamples:r.admissionSamples,births:r.births}));
}
test('marked coastal-v2 same-pass actual last-resort Add preserves original paid yard, later repack and two paid hulls; repeat and genuine viewer agree',()=>{
    const cfg:ExpansionOpts={repacks:true,busy:true,race:true,coastal:true,policy:'coastal-v2',maxTick:7000,trace:true};
    const live=runExpansion(cfg);reportCoastal('coastal-live',live);assertCoastalCompletion(live);
    const repeat=runExpansion(cfg);reportCoastal('coastal-repeat',repeat);assertCoastalCompletion(repeat);
    expect(repeat.worldTrace).toEqual(live.worldTrace);expect(repeat.actionTrace).toEqual(live.actionTrace);
    expect(repeat.admissionSamples).toEqual(live.admissionSamples);expect(repeat.births).toEqual(live.births);
    expect(repeat.terminalHash).toBe(live.terminalHash);expect(repeat.terminalPrng).toBe(live.terminalPrng);
    expect(repeat.replay.serialize()).toBe(live.replay.serialize());
    expect(live.replay.actionRecords).toEqual([]);expect(live.replay.hashCheckpoints).toHaveLength(23);
    expect(live.replay.worldState).toBeUndefined();expect(live.replay.extensionState).toBeUndefined();
    const record=new Replay();record.unserialize(live.replay.serialize());expect(record.serialize()).toBe(live.replay.serialize());
    const viewer=runExpansion({...cfg,viewer:record});reportCoastal('coastal-viewer',viewer);assertCoastalCompletion(viewer);
    expect(viewer.worldTrace).toEqual(live.worldTrace);expect(viewer.actionTrace).toEqual(live.actionTrace);
    expect(viewer.admissionSamples).toEqual(live.admissionSamples);expect(viewer.births).toEqual(live.births);
    expect(viewer.terminalHash).toBe(live.terminalHash);expect(viewer.terminalPrng).toBe(live.terminalPrng);
},120000);
test('marked coastal-v1 retains existing no-discretionary-yard and idle valid pack path',()=>{
    const r=runExpansion({repacks:true,busy:true,race:true,coastal:true,policy:'coastal-v1'});
    reportCoastal('held-v1-control',r);expansionFrontier(r);
    expect(r.initial.available).toBe(false);expect(r.ownerEvents).toHaveLength(1);
    expect(r.adds).toEqual([]);expect(r.places).toEqual([]);
    expect(r.packOrders).toHaveLength(1);expect(r.packOrders[0].tick).toBe(5436);
    expect(r.morphs).toHaveLength(1);expect(r.morphs[0].toName).toBe('SMCV');
    expect(r.final.packAt).toBe(5435);
},120000);
