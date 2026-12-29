// UNRUN authored normal skirmish checkpoint baseline. No game assets,
// synthetic task/action/descriptor, injected mission, RNG/queue steering,
// manual teleport, accelerated simulation or forced garrison.
import { createHash } from "node:crypto";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameStatus } from "@/game/Game";
import { GameModes } from "@/game/ini/GameModes";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
import { BoxedVar } from "@/util/BoxedVar";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionType } from "@/game/action/ActionType";
import { ActionsApi } from "@/game/api/ActionsApi";
import { OrderType } from "@/game/order/OrderType";
import { OccupyOrder } from "@/game/order/OccupyOrder";
import { BuildStatus } from "@/game/gameobject/BuildStatus";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { isOrdinaryGarrisonWeaponHost } from "@/game/gameobject/trait/GarrisonOccupyWeapon";
import { GarrisonBuildingTask } from "@/game/gameobject/task/GarrisonBuildingTask";
import { MoveInsideTask } from "@/game/gameobject/task/move/MoveInsideTask";
import { PLAYER_GARRISON_TASK,PLAYER_GARRISON_INSIDE_TASK,supportsPlayerGroundGarrison } from "@/game/gameobject/task/PlayerGroundGarrisonCheckpoint";
import { getTaskStateFactory } from "@/game/gameobject/task/TaskStateRegistry";
import { TaskStatus } from "@/game/gameobject/task/system/TaskStatus";
import { GarrisonMission } from "@/game/ai/thirdpartbot/builtIn/bot/logic/mission/missions/garrisonMission";
import { BuiltInBotAdapter } from "@/game/ai/thirdpartbot/builtIn/BuiltInBotAdapter";
import { BuiltInBot } from "@/game/ai/thirdpartbot/builtIn/bot/bot";
import { EASY_BOT_PROFILE } from "@/game/ai/thirdpartbot/builtIn/botProfiles";
import { EventType } from "@/game/event/EventType";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayRecorder } from "@/network/gamestate/ReplayRecorder";
import { captureWorldState,restoreWorldState,type WorldStateSnapshot } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState,restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { rules,art,solidOverlayPack } from "./AuthoredRelayContent";

export type GarrisonCase="human-own"|"human-neutral"|"easy-neutral";
export const AI_SEARCH_LIMIT=1500, ENTRY_LIMIT=320, TAIL=30;
// Separate Easy runtime candidate composed above the unchanged human
// expectation. Keep existing same-owner old descriptor bytes.
export const typedPair=(mode:GarrisonCase):readonly [string,string]=>mode==="human-own"?
    [PLAYER_GARRISON_TASK,PLAYER_GARRISON_INSIDE_TASK]:mode==="human-neutral"?
    ["player-neutral-ground-enter-garrison","player-neutral-ground-garrison-inside"]:
    ["ordinary-easy-neutral-ground-enter-garrison","ordinary-easy-neutral-ground-garrison-inside"];
// Fixed authored inputs before launch, not a reroll; 0 + timestamp 1 gives
// numeric MT seed 1. Actual personality/doctrine, visibility, mission and
// order are mandatory witnesses, not forced or assumed predicted.
const SEED=0,TIMESTAMP=1,ENGINE="authored-stock-garrison-approach",NAME="Authored ordinary garrison checkpoint";
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const digest=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
export function check(ok:unknown,why:string):asserts ok {if(!ok)throw Error("Garrison fixture HOLD: "+why);}
const view=(v:number[])=>new DataView(Uint8Array.from(v).buffer);
const aiCase=(mode:GarrisonCase)=>mode==="easy-neutral";
const ownCase=(mode:GarrisonCase)=>mode==="human-own";
const options=(mode:GarrisonCase)=>({gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,
    humanPlayers:aiCase(mode)?[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0}]:[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0},{name:"Amber",countryId:1,colorId:1,startPos:1,teamId:1}],
    aiPlayers:aiCase(mode)?[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Easy}]:[]});
const header=(r:Replay,mode:GarrisonCase)=>{
    check(r.gameId===String(SEED)&&r.gameTimestamp===TIMESTAMP&&r.timestamp===0&&r.engineVersion===ENGINE&&r.modHash===mode&&r.name===NAME,
        "decoded actual replay header");
    check(same(r.gameOpts,options(mode))&&r.eventRecords.length===0&&Number.isSafeInteger(r.finishedTick)&&r.finishedTick>=0,"decoded fixed ordinary lobby/history");
    if(aiCase(mode))check(r.actionRecords.length===0,"autonomous replay cannot contain fabricated AI/human action records");
};
export interface TaskRow{actor:number;name:string;owner:number|null;where:string;scope:string;trait:string;path:string;type:string;status:number;childCount:number;registered:boolean;}
/** Actual captured task descriptors, including both world/limbo and
 * regular/attached plus opportunity. Do not replace any type or reconstruct
 * missing payload. Registry lookup only proves missing factory, not later
 * actual exception. */
export function taskRows(world:WorldStateSnapshot):TaskRow[]{
    const rows:TaskRow[]=[];
    for(const [where,objs] of [["world",world.objects],["limbo",world.limboObjects]] as const)
        for(const actor of objs)for(const [scope,traits] of [["regular",actor.traits],["attached",actor.attachedTraits??[]]] as const)
            for(const trait of traits){
                const p=trait.state as any;
                const visit=(t:any,path:string)=>{
                    check(t&&typeof t.type==="string"&&Number.isInteger(t.status)&&Array.isArray(t.children),"malformed naturally captured task descriptor");
                    rows.push({actor:actor.id,name:actor.name,owner:actor.ownerIndex,where,scope,trait:trait.key,path,type:t.type,status:t.status,childCount:t.children.length,registered:!!getTaskStateFactory(t.type)});
                    t.children.forEach((c:any,i:number)=>visit(c,path+"/"+i));
                };
                if(Array.isArray(p?.tasks))p.tasks.forEach((t:any,i:number)=>visit(t,"tasks/"+i));
                if(p?.opportunity)visit(p.opportunity,"opportunity");
            }
    return rows;
}
interface Operand {owner:number;type:number;bytes:number[];}
interface PendingFrame {tick:number;ordered:Operand[];digest:string;}
interface Witness {tick:number;actor:number;host:number;owner:number;select:Operand;occupy:Operand;mission?:string;processed?:string;admission?:"actual-pending-order"|"actual-concrete-task"|"same-task-retained"|"same-order-retained"|"same-task-completed";}
interface EntryEvent {tick:number;actor:number;host:number;sourceOwner:number;targetOwner:number;spawned:boolean;count:number;}
interface ClaimEvent {tick:number;host:number;owner:number;count:number;}

export function makeOrdinaryGarrisonApproach(mode:GarrisonCase,resume?:Replay,historyOnly=false,
    onConstructorRejection?:(receipt:{before:any;after:any;calls:{world:number;extension:number};message:string})=>void,
    viewer=false,intermediateControl=false,negativeRawHistory=false){
    if(resume)header(resume,mode);
    check(!historyOnly||!!resume,"history-only requires genuine decoded checkpoint");
    check(!viewer||!!resume&&!historyOnly&&mode!=="human-own","actual no-local saved neutral viewer only");
    const cfg=rules.clone(),graphics=art.clone();
    // Ordinary authored map-declared buildings and one regular infantry, no
    // live spawning or granting units. No buildable extra unit/type required
    // for existing E1; keep the genuine default starting base units.
    cfg.mergeWith(new IniFile(`[General]
BuildupTime=.05
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=12
Power=1000
TechLevel=-1
Strength=10000
[MECHANIC]
TechLevel=-1
[VAN]
TechLevel=-1
[BuildingTypes]
1=SHELTER
[SHELTER]
Strength=1000
Armor=steel
Owner=Indigo,Ochre
CanBeOccupied=yes
MaxNumberOccupants=3
Sight=8
TechLevel=-1
CanPassiveAquire=no
CanRetaliate=no
[InfantryTypes]
1=E1
[E1]
Strength=100
Armor=steel
Speed=4
Sight=10
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Occupier=yes
Primary=PatrolShot
OccupyWeapon=UrbanShot
Trainable=yes
Cost=100
TechLevel=-1
CanPassiveAquire=no
CanRetaliate=no
[PatrolShot]
Damage=10
Range=4
ROF=65
Speed=100
Projectile=Flash
Warhead=UrbanWH
[UrbanShot]
Damage=20
Range=4
ROF=65
Speed=100
Projectile=Flash
Warhead=UrbanWH
[Flash]
Inviso=yes
AG=yes
[Warheads]
60=UrbanWH
[UrbanWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
PreventScatter=yes
[Clear]
Foot=100%
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[SHELTER]\nFoundation=1x1\n[E1]\n"));
    const other=aiCase(mode)?"Spawn2":"Amber",hostHouse=ownCase(mode)?"Blue":"Civilian";
    const map=new MapFile().fromString(`[Basic]
Name=Authored ordinary garrison checkpoint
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
0=15017
1=27029
[Structures]
0=Blue,DEPOT,256,17,16,0,None,0,0,1,Guard,0,0,0,0,0
1=${other},DEPOT,256,29,26,0,None,0,0,1,Guard,0,0,0,0,0
2=${hostHouse},SHELTER,256,${aiCase(mode)?"24,24":"21,17"},0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=${aiCase(mode)?other:"Blue"},E1,256,${aiCase(mode)?"29,23":"17,20"},1,Guard,0,None,0,0,0,0,0
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Ordinary garrison,fixture.ini,standard,yes"),()=>cfg);
    const opts=resume?clone(resume.gameOpts):options(mode),processed:string[]=[];
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],
        resume?Number(resume.gameId):SEED,resume?resume.gameTimestamp:TIMESTAMP,opts as any,modes,true,{},undefined,
        new BoxedVar(false),new BoxedVar(-1),{debug:(line:string)=>processed.push(line)},"legacy","none","none");
    const disposeFns:(()=>void)[]=[];let turns:SoloPlayTurnManager|ReplayTurnManager|undefined;
    try{
        const local=game.getPlayerByName("Blue"),bot=aiCase(mode)?game.getPlayerByName(game.getAiPlayerName(opts.aiPlayers[0])):undefined;
        game.init(viewer?undefined:local);game.start();
        const manager=game.botManager as any,botQueue=manager.actionQueue as ActionQueue,adapter=bot?manager.bots.get(bot):undefined,inner=adapter?.innerBot;
        check(game.localPlayer===(viewer?undefined:local)&&local?.isAi===false&&game.getPlayerNumber(local)===0&&game.campaignMode===false&&game.rules.multiEngineerPolicy==="legacy"&&game.rules.npatchEdition==="none"&&game.rules.phobosEdition==="none"&&same(opts,options(mode)),
            "actual ordinary stock skirmish profile and local roster");
        check(game.getCombatants().length===2&&game.status===GameStatus.Started&&!local.defeated,"actual two live combatants");
        if(aiCase(mode)){
            check(bot?.isAi===true&&bot.aiDifficulty===AiDifficulty.Easy&&game.getPlayerNumber(bot)===1&&bot.country.name==="Ochre"&&!bot.defeated&&!bot.customBotId&&
                manager.bots.size===1&&adapter instanceof BuiltInBotAdapter&&inner instanceof BuiltInBot&&(inner as any).profile===EASY_BOT_PROFILE&&manager.successfullyInitialized.get(bot)===adapter&&adapter.name===bot.name&&botQueue instanceof ActionQueue,
                "actual initialized stock Easy bot and real action queue");
        }else check(manager.bots.size===0&&!game.getPlayerByName("Amber").isAi,"no artificial AI input in human control");
        const owner=aiCase(mode)?bot:local,ownerIndex=game.getPlayerNumber(owner),civilian=game.getCivilianPlayer();
        const actors=game.world.getAllObjects().filter(o=>o.name==="E1"),hosts=game.world.getAllObjects().filter(o=>o.name==="SHELTER");
        check(actors.length===1&&hosts.length===1,"unique actual authored E1 and shelter");
        const actor=actors[0] as any,host=hosts[0] as any,originalOwner=ownCase(mode)?owner:civilian,originalOwnerIndex=game.getPlayerNumber(originalOwner);
        check(actor.owner===owner&&host.owner===originalOwner&&actor.type===ObjectType.Infantry&&host.type===ObjectType.Building&&actor.isInfantry()&&actor.rules.occupier===true&&host.rules.canBeOccupied===true&&host.garrisonTrait?.getAvailableOccupantSlots()===3&&
            host.getFoundation().width===1&&host.getFoundation().height===1&&isOrdinaryGarrisonWeaponHost(host)&&host.rules.aresUrbanCombat===undefined&&
            actor.zone===ZoneType.Ground&&actor.rules.locomotor===LocomotorType.Infantry&&actor.rules.movementZone===MovementZone.Infantry&&!actor.onBridge&&!host.onBridge&&
            !actor.mindControllableTrait?.isActive?.()&&!actor.mindControllerTrait?.isActive?.()&&!host.transportTrait&&!host.tunnelTrait&&!host.hospitalTrait&&!host.tankBunkerTrait&&
            actor.isSpawned&&host.isSpawned&&!host.isDestroyed&&host.garrisonTrait.getOccupantCount()===0&&!host.garrisonTrait.isTemporarilyOccupied()&&
            originalOwner!==undefined&&!!originalOwner.isNeutral===!ownCase(mode),"exact ordinary empty garrison map-declared actors/owner/capacity");
        const capturedBefore=owner.buildingsCaptured;
        const factory=new ActionFactory(),input=new ActionQueue();new ActionFactoryReg().register(factory,game,viewer?undefined:local.name);
        const replay=new Replay();replay.gameOpts=opts;replay.gameId=String(SEED);replay.gameTimestamp=TIMESTAMP;replay.timestamp=0;replay.name=NAME;replay.engineVersion=ENGINE;replay.modHash=mode;
        if(resume){
            // Only for rejection-only constructor tests: pass the exact
            // deliberately malformed offered input to the production manager,
            // without the observational fixture itself reading its getters.
            if(!negativeRawHistory)replay.actionRecords=resume.actionRecords.map(r=>({...r,data:r.data.slice()}));
            replay.eventRecords=resume.eventRecords.map(e=>({...e}));replay.hashCheckpoints=resume.hashCheckpoints.map(h=>({...h}));
        }
        const restoreCalls={world:0,extension:0};let preWorld:ReturnType<typeof read>|undefined;
        const events:EntryEvent[]=[],claims:ClaimEvent[]=[];
        disposeFns.push(game.events.subscribe(EventType.EnterObject,(e:any)=>{if(e.target===host&&e.source===actor)events.push({tick:game.currentTick,actor:actor.id,host:host.id,sourceOwner:game.getPlayerNumber(actor.owner),targetOwner:game.getPlayerNumber(host.owner),spawned:actor.isSpawned,count:host.garrisonTrait.getOccupantCount()});}));
        disposeFns.push(game.events.subscribe(EventType.BuildingGarrison,(e:any)=>{if(e.target===host)claims.push({tick:game.currentTick,host:host.id,owner:game.getPlayerNumber(host.owner),count:host.garrisonTrait.getOccupantCount()});}));
        const pendingHistory:PendingFrame[]=[],witnesses:Witness[]=[];
        const observedTaskClocks=new Map<object,{firstObservedOnTurn:number;firstObservedStatus:number;firstRunningOnTurn:number|null}>();
        const naturalPendingHolds:{tick:number;count:number;operands:Operand[];root:string;child:string|null}[]=[];
        function observeActualTaskClocks(turn:number){
            // Observer-only. A restored detached object is never mistaken for
            // original creation/start: measure only live and history-only.
            if(resume&&!historyOnly)return;
            for(const p of actor.unitOrderTrait.getTasks().filter((p:any)=>p.constructor===GarrisonBuildingTask&&p.target===host)){
                const old=observedTaskClocks.get(p);
                if(!old)observedTaskClocks.set(p,{firstObservedOnTurn:turn,firstObservedStatus:p.status,firstRunningOnTurn:p.status===TaskStatus.Running?turn:null});
                else if(old.firstRunningOnTurn===null&&p.status===TaskStatus.Running)old.firstRunningOnTurn=turn;
            }
        }
        let admittedAiOrder:OccupyOrder|undefined,admittedAiTask:GarrisonBuildingTask|undefined,missionIdentity:GarrisonMission|undefined;
        const retiredAiTasks=new Set<GarrisonBuildingTask>();
        // Inspection only: UnitOrderTrait.addOrder cancels prior tasks and
        // enqueues the actual Order. NotifyTick may construct a replacement
        // task without starting it on that turn (hasTasks is sampled before
        // cancellation); the next actual TaskRunner turn starts it.
        function actualAiAdmission(){
            const trait=actor.unitOrderTrait as any;
            check(Array.isArray(trait.orders)&&trait.queuedOrders instanceof Set,"ordinary live order ledger unavailable");
            const orders=trait.orders.filter((o:any)=>o.constructor===OccupyOrder&&o.orderType===OrderType.Occupy&&
                o.sourceObject===actor&&o.target?.obj===host&&!trait.queuedOrders.has(o)) as OccupyOrder[];
            const roots=trait.getTasks(),allSameTasks=roots.filter((p:any)=>p.constructor===GarrisonBuildingTask&&p.target===host) as GarrisonBuildingTask[];
            const tasks=allSameTasks.filter(p=>p.status!==TaskStatus.Cancelling&&p.status!==TaskStatus.Cancelled);
            const detail=()=>JSON.stringify({tick:game.currentTick,actor:actor.id,host:host.id,ord:trait.orders.map((o:any)=>({
                class:o.constructor.name,type:o.orderType,sourceMatches:o.sourceObject===actor,targetMatches:o.target?.obj===host,queued:trait.queuedOrders.has(o)})),
                roots:roots.map((p:any)=>({class:p.constructor.name,status:p.status,targetMatches:p.target===host,children:p.children?.map((c:any)=>({class:c.constructor.name,status:c.status}))})),
                exactOrders:orders.length,exactTasks:tasks.length,spawned:actor.isSpawned,entered:events.length});
            return {orders,tasks,allSameTasks,detail};
        }
        function observeAiAdmission(command:boolean):Witness["admission"]{
            const a=actualAiAdmission(),oldTask=admittedAiTask,oldOrder=admittedAiOrder;
            if(command&&witnesses.length&&oldTask&&!actor.isSpawned&&host.garrisonTrait.getOccupantsInEntryOrder().includes(actor)){
                check(oldTask.status===TaskStatus.Finished&&events.length===1&&claims.length===1&&a.orders.length===0&&a.allSameTasks.length===0,
                    "same actual naturally admitted task completed on repeated order turn: "+a.detail());
                return "same-task-completed";
            }
            check(a.orders.length+a.tasks.length===1,"exact same-target actual nonqueued OccupyOrder or GarrisonBuildingTask required: "+a.detail());
            if(command){
                if(!witnesses.length)check(!oldTask&&!oldOrder,"no prior autonomous admission");
                else{
                    check(oldTask||oldOrder,"missing previously admitted actual order/task identity");
                    if(oldTask&&a.tasks[0]===oldTask){
                        check(oldTask.status===TaskStatus.Running&&a.allSameTasks.every(p=>p===oldTask||retiredAiTasks.has(p)),
                            "unrelated or nonrunning retained actual task: "+a.detail());
                        return "same-task-retained";
                    }
                    if(!oldTask&&oldOrder&&a.orders[0]===oldOrder)return "same-order-retained";
                    if(oldTask){
                        // Actual repeat replacement, never caller cancellation:
                        // addOrder cancels running tasks/removes NotStarted.
                        check(oldTask.status===TaskStatus.Cancelling||oldTask.status===TaskStatus.Cancelled||
                            (oldTask.status===TaskStatus.NotStarted&&!a.allSameTasks.includes(oldTask)),
                            "actual previous task was not normally cancelled/replaced: "+a.detail());
                        retiredAiTasks.add(oldTask);
                    }
                }
                admittedAiOrder=a.orders[0];admittedAiTask=a.tasks[0];
                check(a.allSameTasks.every(p=>p===admittedAiTask||retiredAiTasks.has(p)),
                    "unrelated same-target actual task on admission: "+a.detail());
                return admittedAiTask?"actual-concrete-task":"actual-pending-order";
            }
            if(admittedAiTask)check(a.tasks[0]===admittedAiTask,"actual admitted garrison task identity drift: "+a.detail());
            else{
                check(admittedAiOrder,"actual admitted ordinary order provenance missing");
                if(a.orders.length)check(a.orders[0]===admittedAiOrder,"actual admitted OccupyOrder identity drift: "+a.detail());
                else admittedAiTask=a.tasks[0]; // only normal single real Order->Task conversion
            }
            check(a.allSameTasks.every(p=>p===admittedAiTask||retiredAiTasks.has(p)),
                "unrelated same-target actual task while approaching: "+a.detail());
        }
        function admittedIntermediate(){
            if(!aiCase(mode)||!witnesses.length||!actor.isSpawned)return undefined;
            const a=actualAiAdmission();
            if(!admittedAiTask&&admittedAiOrder&&a.orders[0]===admittedAiOrder&&actor.unitOrderTrait.hasAdmittedEasyNeutralGarrisonOrder())
                return {kind:"actual-admitted-nonqueued-order",tick:game.currentTick,detail:a.detail()};
            if(admittedAiTask&&a.allSameTasks.includes(admittedAiTask)&&admittedAiTask.hasEasyNeutralGarrisonOrigin()&&
                (admittedAiTask.status===TaskStatus.NotStarted||!actor.unitOrderTrait.isIsolatedTask(admittedAiTask)))
                return {kind:"actual-bound-notstarted-or-nonisolated-task",tick:game.currentTick,detail:a.detail()};
            if(admittedAiTask&&a.tasks[0]===admittedAiTask&&admittedAiTask.hasEasyNeutralGarrisonOrigin()&&
                actor.unitOrderTrait.isIsolatedTask(admittedAiTask)&&admittedAiTask.status===TaskStatus.Running&&botQueue.peekAll().length)
                return {kind:"actual-bound-isolated-running-with-nonempty-bot-queue",tick:game.currentTick,detail:a.detail()};
        }
        function pending():PendingFrame{
            const ordered=botQueue.peekAll().map((a:any)=>{
                check(!!bot&&a.player===bot&&game.getPlayer(ownerIndex)===bot&&Number.isSafeInteger(a.actionType)&&typeof a.serialize==="function","actual canonical bot pending action identity");
                const bytes=a.serialize();check(bytes instanceof Uint8Array,"actual bot queue serialization");
                return {owner:game.getPlayerNumber(a.player),type:a.actionType,bytes:Array.from(bytes)};
            });
            check(ordered.every((a:Operand)=>a.owner===1),"only actual autonomous bot actions");
            return {tick:game.currentTick,ordered,digest:digest(ordered)};
        }
        const visible=()=>!game.mapShroudTrait.getPlayerShroud(owner).isShrouded(host.tile,host.tileElevation);
        const task=()=>actor.unitOrderTrait.getCurrentTask();
        const active=()=>task()?.constructor===GarrisonBuildingTask;
        const ready=()=>game.status===GameStatus.Started&&!owner.defeated&&host.buildStatus===BuildStatus.Ready&&actor.isSpawned&&host.isSpawned&&
            host.owner===originalOwner&&host.garrisonTrait.getOccupantCount()===0&&host.garrisonTrait.getAvailableOccupantSlots()===3&&host.garrisonTrait.canAcceptOccupant(actor,game)&&visible();
        function read(){
            const world=clone(captureWorldState(game)),extension=clone(captureExtensionState(game)),p=task(),child=p?.children?.[0];
            return {tick:game.currentTick,hash:game.getHash(),world,extension,graph:taskRows(world),pending:pending(),pendingHistoryDigest:digest(pendingHistory),
                pendingCount:botQueue.peekAll().length,rootDescriptor:p?clone(p.getDeterministicState()):null,observedTaskClock:p?clone(observedTaskClocks.get(p)??null):null,
                events:clone(events),claims:clone(claims),witnesses:clone(witnesses),processedDigest:digest(processed),
                actor:actor.id,actorOwner:game.getPlayerNumber(actor.owner),actorInWorld:game.world.hasObjectId(actor.id),actorSpawned:actor.isSpawned,
                actorLimbo:!!actor.limboData,actorOwned:owner.getOwnedObjects(true).includes(actor),host:host.id,hostOwner:game.getPlayerNumber(host.owner),
                hostStillWorld:game.world.getObjectById(host.id)===host,capacity:host.garrisonTrait.getAvailableOccupantSlots()+host.garrisonTrait.getOccupantCount(),
                roster:host.garrisonTrait.captureState(),occupants:host.garrisonTrait.getOccupantsInEntryOrder().map((o:any)=>({id:o.id,owner:game.getPlayerNumber(o.owner),spawned:o.isSpawned})),
                buildingsCaptured:owner.buildingsCaptured,taskClass:p?.constructor?.name??null,childClass:child?.constructor?.name??null,
                childStatus:child?.status??null,hostOwnerOriginal:originalOwnerIndex};
        }
        const restoreDirectWorld=(state:unknown)=>restoreWorldState(game,state,{strict:true,createObject:(type,name)=>game.createObject(type,name),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t),unspawnObject:o=>game.restoreUnspawnedObject(o)});
        const restoreDirectExtension=(state:unknown)=>restoreExtensionState(game,state,{strict:true,superWeaponWorld:game});
        let beforeStrictEasyTask:any;
        const restoreWorld=(state:unknown)=>{
            restoreCalls.world++;preWorld=read();
            if(aiCase(mode))beforeStrictEasyTask=task();
            restoreDirectWorld(state);
        };
        const restoreExtension=(state:unknown)=>{
            restoreCalls.extension++;restoreDirectExtension(state);
            // Observation only: acknowledge actual successful paired strict
            // detached replacement, not a runtime/task/queue assignment.
            if(aiCase(mode)&&preWorld?.rootDescriptor?.type===typedPair(mode)[0]){
                const replacement=task();
                check(beforeStrictEasyTask===admittedAiTask&&replacement?.constructor===GarrisonBuildingTask&&replacement.target===host&&
                    replacement.hasEasyNeutralGarrisonOrigin()&&actor.unitOrderTrait.isIsolatedTask(replacement)&&
                    same(replacement.getDeterministicState(),preWorld.rootDescriptor),
                    "actual strict Easy restored original proven typed graph before harness observational reference rebind");
                admittedAiTask=replacement;
            }
        };
        const constructorBefore=onConstructorRejection?read():undefined;
        try{
            turns=viewer?new ReplayTurnManager(game,resume!,factory,undefined,restoreExtension,restoreWorld):
                new SoloPlayTurnManager(game,local,input,undefined,new ReplayRecorder(game,replay),resume?{
                records:resume.actionRecords,hashCheckpoints:resume.hashCheckpoints,untilTick:resume.finishedTick,actionFactory:factory,
                worldState:historyOnly?undefined:resume.worldState,extensionState:historyOnly?undefined:resume.extensionState,restoreWorldState:restoreWorld,restoreExtensionState:restoreExtension
            }:undefined);
        }catch(error){
            if(onConstructorRejection)onConstructorRejection({before:constructorBefore,after:read(),calls:{...restoreCalls},message:error instanceof Error?error.message:String(error)});
            throw error;
        }
        const tm=turns;tm.init();const api=new ActionsApi(game as any,factory,input,local);
        function realPendingOccupy(frame=pending()):Witness|undefined{
            if(!aiCase(mode))return;
            check(manager.bots.get(bot)===adapter&&manager.successfullyInitialized.get(bot)===adapter&&inner.profile===EASY_BOT_PROFILE&&adapter.lastInnerBotErrorTick===-Infinity,
                "actual initialized Easy controller unchanged; no fallback error");
            const matches=frame.ordered.flatMap((a,i)=>a.owner===ownerIndex&&a.type===ActionType.OrderUnits&&a.bytes[0]===OrderType.Occupy&&
                a.bytes.length===11&&view(a.bytes).getUint32(7,true)===host.id?[{a,i}]:[]);
            if(!matches.length)return;
            check(matches.length===1,"one actual AI neutral host Occupy operand");
            const {a,i}=matches[0],select=frame.ordered[i-1];
            check(i>0&&select.owner===ownerIndex&&select.type===ActionType.SelectUnits&&select.bytes.length===4&&view(select.bytes).getUint32(0,true)===actor.id&&a.bytes[6]===0,
                "actual autonomous single E1 selection then ordinary nonqueued Occupy operand");
            const missions=inner.missionController?.getMissions?.().filter((m:any)=>m instanceof GarrisonMission&&m.buildingId===host.id&&same(m.getUnitIds(),[actor.id]));
            const detail=()=>JSON.stringify({tick:frame.tick,actor:actor.id,host:host.id,hostOwner:game.getPlayerNumber(host.owner),
                originalOwner:originalOwnerIndex,active:active(),spawned:actor.isSpawned,hostSpawned:host.isSpawned,
                readyStatus:host.buildStatus,visible:visible(),occupants:host.garrisonTrait.getOccupantCount(),available:host.garrisonTrait.getAvailableOccupantSlots(),
                allowed:host.garrisonTrait.canAcceptOccupant(actor,game),matchingMissions:missions?.length??null,priorCommands:witnesses.map(w=>w.tick)});
            check(missions?.length===1,"actual natural single built-in garrison mission and same actor/host: "+detail());
            check(!missionIdentity||missionIdentity===missions[0],"actual same mission object drift: "+detail());
            missionIdentity=missions[0];
            check(ready(),"actual canonical visible legal empty neutral host with same capacity: "+detail());
            if(witnesses.length){
                const first=witnesses[0],previous=witnesses[witnesses.length-1],a=actualAiAdmission();
                check(witnesses.length<4&&frame.tick-first.tick<ENTRY_LIMIT&&frame.tick-previous.tick>90&&
                    first.actor===actor.id&&first.host===host.id&&first.owner===ownerIndex&&first.mission===missions[0].getUniqueName(),
                    "actual bounded same mission repeated order interval/identity: "+detail());
                check(a.orders.length+a.tasks.length===1&&(admittedAiTask?a.tasks[0]===admittedAiTask:a.orders[0]===admittedAiOrder),
                    "actual same prior admitted task/order before natural repeat: "+a.detail());
            }else check(!active(),"actual first natural order without an active garrison: "+detail());
            check(botQueue.peekAll()[i]?.target?.obj===host,"real pending target object identity");
            return {tick:frame.tick,actor:actor.id,host:host.id,owner:ownerIndex,select,occupy:a,mission:missions[0].getUniqueName()};
        }
        function step(n=1){
            for(let i=0;i<n;i++){
                const frame=pending();pendingHistory.push(frame);
                const w=realPendingOccupy(frame),logIndex=processed.length,recordIndex=replay.actionRecords.length,t=game.currentTick,
                    wasResuming=tm instanceof SoloPlayTurnManager?tm.isResuming():true;
                const actualHistoryAtTurn=wasResuming?replay.actionRecords.filter(r=>r.tick===t):undefined;
                if(w&&witnesses.length&&active()&&frame.ordered.length){
                    const p=task(),desc=p.getDeterministicState();
                    // Actual natural repeat pending, separate hold control.
                    // Never clear the bot queue or force a repeat.
                    if(actor.unitOrderTrait.isIsolatedTask(p)&&p.status===TaskStatus.Running){
                        const row={tick:t,count:frame.ordered.length,operands:clone(frame.ordered),root:String(desc.type),child:desc.children?.[0]?.type??null};
                        naturalPendingHolds.push(row);
                        if(!resume)console.log("AUTHORED_GARRISON_ACTUAL_NONEMPTY_PENDING "+JSON.stringify(row));
                        check(desc.type==="unclassified-task","naturally active nonempty pending Easy checkpoint must remain unknown");
                    }
                }
                check(tm.doGameTurn(t*tm.getTurnMillis()),"actual turn didn't advance");
                check(game.currentTick===t+1&&!tm.getErrorState(),"actual one normal turn advanced");
                observeActualTaskClocks(t);
                if(w){
                    const logs=processed.slice(logIndex),prefix="("+bot.name+")@"+t+": ";
                    const expectedSelect=prefix+"Select unit(s) ["+actor.id+"]";
                    const operand=view(w.occupy.bytes),rx=operand.getUint16(2,true),ry=operand.getUint16(4,true);
                    const expectedOccupy=prefix+"Occupy order [obj: "+host.name+", tile: "+rx+","+ry+"]";
                    check(logs.filter(x=>x===expectedOccupy).length===1,"exact real bot Occupy processing log missing/duplicate: "+JSON.stringify({tick:t,expectedOccupy,logs}));
                    const at=logs.indexOf(expectedOccupy);
                    check(at>0&&logs[at-1]===expectedSelect,"real preceding exact Select processing log missing: "+JSON.stringify({tick:t,expectedSelect,logs}));
                    check(replay.actionRecords.length===0&&replay.eventRecords.length===0,"real autonomous processing must not add human replay records: "+JSON.stringify({tick:t,actions:replay.actionRecords.length,events:replay.eventRecords.length}));
                    const admission=observeAiAdmission(true);
                    witnesses.push({...w,processed:"real bot Select and Occupy processing witnessed",admission});
                }else if(aiCase(mode)&&witnesses.length>0&&actor.isSpawned){
                    // Only the actual same live Order or its naturally
                    // produced task between real autonomous repeat commands.
                    observeAiAdmission(false);
                }else if(!aiCase(mode)){
                    // During catch-up these are the real captured human records
                    // supplied by the actual serialized checkpoint; during live
                    // play Recorder obtains them from the same real ActionsApi.
                    const records=actualHistoryAtTurn??replay.actionRecords.slice(recordIndex);
                    if(records.some(r=>r.actionType===ActionType.OrderUnits&&r.data[0]===OrderType.Occupy)){
                        const [sel,ord]=records;check(records.length===2&&sel.actionType===ActionType.SelectUnits&&ord.actionType===ActionType.OrderUnits&&
                            sel.tick===t&&ord.tick===t&&sel.playerId===ownerIndex&&ord.playerId===ownerIndex&&sel.data.length===4&&ord.data.length===11&&
                            view(Array.from(sel.data)).getUint32(0,true)===actor.id&&view(Array.from(ord.data)).getUint32(7,true)===host.id&&
                            (active()||(intermediateControl&&(actor.unitOrderTrait.hasAdmittedNeutralGarrisonOrder()||
                                actor.unitOrderTrait.getTasks().some((p:any)=>p.constructor===GarrisonBuildingTask&&p.target===host&&p.hasPlayerNeutralGarrisonOrigin())))),
                            "actual normal human Select/Occupy replay operands and generated concrete task or actual bound intermediate");
                        witnesses.push({tick:t,actor:actor.id,host:host.id,owner:ownerIndex,select:{owner:ownerIndex,type:sel.actionType,bytes:Array.from(sel.data)},occupy:{owner:ownerIndex,type:ord.actionType,bytes:Array.from(ord.data)}});
                    }
                }
                if(aiCase(mode))check(adapter.lastInnerBotErrorTick===-Infinity&&replay.actionRecords.length===0,"real AI never injected human records or used error fallback");
                check(game.status===GameStatus.Started&&!owner.defeated&&host.isSpawned&&!host.isDestroyed&&actor.owner===owner&&!actor.isDestroyed,"actual ordinary gameplay identity retained");
            }
        }
        function begin(){
            check(!aiCase(mode)&&tm instanceof SoloPlayTurnManager&&!tm.isResuming()&&ready()&&!active()&&actor.unitOrderTrait.getTasks().length===0,"ordinary human visible empty host/actor admission");
            api.orderUnits([actor.id],OrderType.Occupy,host.id);
        }
        function beginMoveControl(){
            check(intermediateControl&&!resume&&!viewer&&mode==="human-neutral"&&ready()&&!active(),"actual human separate move-to-replace control");
            const tile=[[0,3],[3,0],[0,-3],[-3,0]].map(([dx,dy])=>game.map.tiles.getByMapCoords(actor.tile.rx+dx,actor.tile.ry+dy))
                .find(t=>t&&game.map.mapBounds.isWithinBounds(t)&&
                    !game.mapShroudTrait.getPlayerShroud(owner).isShrouded(t,t.z??actor.tileElevation)&&
                    game.map.getTileZone(t)===ZoneType.Ground&&game.map.getObjectsOnTile(t).length===0);
            if(!tile)return false; // no manufactured ordinary moving candidate
            api.orderUnits([actor.id],OrderType.Move,tile.rx,tile.ry);return true;
        }
        function beginReplaceControl(){
            const p=task();
            check(intermediateControl&&!resume&&!viewer&&mode==="human-neutral"&&ready()&&p?.constructor?.name==="MoveTask"&&p.status===TaskStatus.Running,
                "actual ordinary moving infantry before nonqueued replacement");
            api.orderUnits([actor.id],OrderType.Occupy,host.id);
        }
        function humanBoundIntermediate(){
            if(!intermediateControl||!actor.isSpawned)return;
            if(actor.unitOrderTrait.hasAdmittedNeutralGarrisonOrder())return {kind:"actual accepted nonqueued neutral order",tick:game.currentTick};
            const candidate=actor.unitOrderTrait.getTasks().find((p:any)=>p.constructor===GarrisonBuildingTask&&p.target===host&&p.hasPlayerNeutralGarrisonOrigin());
            if(candidate&&(candidate.status===TaskStatus.NotStarted||!actor.unitOrderTrait.isIsolatedTask(candidate)))
                return {kind:"actual bound NotStarted or nonisolated neutral task",tick:game.currentTick,status:candidate.status};
        }
        function save(){
            const actual=read();check(input.peekAll().length===0,"only committed ordinary human input frontier");
            const cp=new Replay();cp.gameOpts=clone(replay.gameOpts);cp.gameId=replay.gameId;cp.gameTimestamp=replay.gameTimestamp;cp.timestamp=replay.timestamp;cp.name=replay.name;cp.engineVersion=replay.engineVersion;cp.modHash=replay.modHash;
            cp.actionRecords=replay.actionRecords.map(r=>({...r,data:r.data.slice()}));cp.eventRecords=replay.eventRecords.map(e=>({...e}));cp.hashCheckpoints=replay.hashCheckpoints.map(h=>({...h}));cp.worldState=actual.world;cp.extensionState=actual.extension;cp.finish(game.currentTick);
            const decoded=new Replay();decoded.unserialize(cp.serialize());header(decoded,mode);
            check(decoded.finishedTick===actual.tick&&same(decoded.worldState,actual.world)&&same(decoded.extensionState,actual.extension)&&same(decoded.actionRecords.map(r=>({...r,data:Array.from(r.data)})),cp.actionRecords.map(r=>({...r,data:Array.from(r.data)}))),
                "actual binary world+extension+recorded actions exactly roundtrip");
            return {decoded,actual};
        }
        function resumeFrontier(){
            check(resume,"genuine independent cold replay required");
            if(tm instanceof ReplayTurnManager){
                check(viewer&&game.localPlayer===undefined,"actual absent-local Replay viewer");
                while(game.currentTick<resume.finishedTick)step();
                check(!tm.doGameTurn(game.currentTick*tm.getTurnMillis())&&tm.isFinished(),"actual terminal viewer frontier without extra update");
            }else{
                check(tm.isResuming(),"genuine ordinary cold replay");
                for(let i=0;i<=resume.finishedTick&&tm.isResuming();i++)step();
                check(!tm.isResuming(),"actual ordinary cold frontier finished");
            }
            check(!tm.getErrorState()&&game.currentTick===resume.finishedTick&&same(restoreCalls,historyOnly?{world:0,extension:0}:{world:1,extension:1}),"actual requested cold frontier and callbacks");
        }
        function assertActive(first:boolean){
            const p=task(),c=p?.children?.[0];
            check(active()&&(!aiCase(mode)||p===admittedAiTask)&&actor.unitOrderTrait.isIsolatedTask(p)&&p.target===host&&p.status===TaskStatus.Running&&!p.aborted&&p.movePerformed&&
                p.children.length===1&&c?.constructor===MoveInsideTask&&c.target===host&&c.status===(first?TaskStatus.NotStarted:TaskStatus.Running)&&
                actor.isSpawned&&host.owner===originalOwner&&host.garrisonTrait.getOccupantCount()===0&&host.garrisonTrait.getAvailableOccupantSlots()===3&&events.length===0&&claims.length===0&&
                supportsPlayerGroundGarrison(game,actor,host)===ownCase(mode),"actual live same concrete parent/inside child and empty host");
            const s=read(),a=s.graph.filter(r=>r.actor===actor.id&&r.trait==="UnitOrderTrait"),types=typedPair(mode);
            if(!resume)console.log("AUTHORED_GARRISON_ACTUAL_ACTIVE_FRONTIER "+JSON.stringify({mode,tick:s.tick,count:s.pendingCount,operands:s.pending.ordered,
                root:s.rootDescriptor?.type,child:s.rootDescriptor?.children?.[0]?.type,origin:s.rootDescriptor?.origin??null,observedTaskClock:s.observedTaskClock}));
            if(aiCase(mode))check(s.pendingCount===0,"fixture HOLD: actual Easy candidate active pending count "+s.pendingCount+" at "+s.tick+"; no broadening");
            check(a.length===2&&a[0].path==="tasks/0"&&a[1].path==="tasks/0/0"&&a[0].childCount===1&&a[1].childCount===0&&
                a[0].type===types[0]&&a[1].type===types[1],
                "actual exact natural saved parent/child descriptor contract");
            check(s.graph.filter(r=>!r.registered).length===0&&a.every(r=>r.registered),"actual supported typed parent/child, no unrelated unknown");
            if(mode==="human-neutral"){
                const o=s.rootDescriptor?.origin;
                check(o?.version===1&&o.actor===actor.id&&o.host===host.id&&o.actorOwner===ownerIndex&&o.neutralOwner===originalOwnerIndex&&o.capacity===3&&
                    o.admissionTick===46&&o.creationTick===46&&o.startedTick===46,"actual human typed origin matches observed ordinary action/start");
            }
            if(aiCase(mode)){
                const o=s.rootDescriptor?.origin,clock=s.observedTaskClock,firstRef=s.tick===914||s.tick===917;
                check(p.hasEasyNeutralGarrisonOrigin()&&o?.version===1&&o.actor===actor.id&&o.host===host.id&&
                    o.actorOwner===ownerIndex&&o.neutralOwner===originalOwnerIndex&&o.capacity===3&&o.lobbySlot===0&&
                    o.mission==="garrison-3"&&o.emittedTick===(firstRef?905:1025)&&o.admissionTick===(firstRef?906:1026)&&
                    o.creationTick===clock?.firstObservedOnTurn&&o.startedTick===clock?.firstRunningOnTurn&&
                    o.creationTick===(firstRef?906:1026)&&o.startedTick===(firstRef?913:1049),
                    "actual genuine emitted/admitted/created/started provenance, original retained after suppressed repeat");
            }
            return s;
        }
        function assertEntered(){
            const s=read();
            check(s.actorOwned&&!s.actorInWorld&&!s.actorSpawned&&s.actorLimbo&&s.hostStillWorld&&s.actorOwner===ownerIndex&&s.hostOwner===ownerIndex&&s.capacity===3&&
                same(s.roster.occupantObjectIds,[actor.id])&&s.occupants.length===1&&s.occupants[0].id===actor.id&&s.occupants[0].owner===ownerIndex&&!s.occupants[0].spawned&&
                s.roster.temporaryOccupation===!ownCase(mode)&&(!ownCase(mode)?s.roster.trueOwnerPlayerIndex===originalOwnerIndex:(s.roster.trueOwnerPlayerIndex===undefined||s.roster.trueOwnerPlayerIndex===originalOwnerIndex))&&host.garrisonTrait.getAvailableOccupantSlots()===2&&
                actor.aresGarrisonOccupantTrait?.serializeState()?.buildingId===host.id&&same(host.garrisonTrait.getOccupantWeaponSource(),{id:actor.id,name:"UrbanShot"})&&
                actor.unitOrderTrait.getTasks().length===0&&s.buildingsCaptured===capturedBefore+(ownCase(mode)?0:1),
                "actual single limbo entrant, temporary/retained owner, canonical membership, capacity and ordinary capture ledger");
            check(events.length===1&&events[0].actor===actor.id&&events[0].host===host.id&&events[0].sourceOwner===ownerIndex&&events[0].targetOwner===originalOwnerIndex&&events[0].spawned&&events[0].count===0,
                "exact real EnterObject event before limbo");
            if(ownCase(mode))check(claims.length===0,"same-owner no temporary ownership event");
            else check(claims.length===1&&claims[0].tick===events[0].tick&&claims[0].owner===ownerIndex&&claims[0].host===host.id&&claims[0].count===0,"actual GarrisonBuilding event after claim before roster insertion");
            check(s.graph.every(r=>r.registered),"no unrelated unclassified or surviving entry task after genuine occupation");
            return s;
        }
        return {mode,game,tm,actor,host,owner,originalOwner,ownerIndex,ready,active,begin,step,save,read,resumeFrontier,assertActive,assertEntered,realPendingOccupy,
            restoreCalls,witnesses,naturalPendingHolds,admittedIntermediate,humanBoundIntermediate,beginMoveControl,beginReplaceControl,restoreDirectWorld,restoreDirectExtension,get preWorld(){return preWorld;},dispose(){for(const f of disposeFns)f();tm.dispose();game.dispose();}};
    }catch(e){for(const f of disposeFns)f();turns?.dispose();game.dispose();throw e;}
}
