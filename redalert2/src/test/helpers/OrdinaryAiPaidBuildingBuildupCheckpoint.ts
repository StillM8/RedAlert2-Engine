// Authored ordinary stock Normal AI paid-building checkpoint gate.
// Real AI queue and placement; no direct bot input or synthetic positive action history.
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
import { UpdateType } from "@/game/action/UpdateQueueAction";
import { BuildStatus } from "@/game/gameobject/BuildStatus";
import { WaitForBuildUpTask } from "@/game/gameobject/task/WaitForBuildUpTask";
import { WaitMinutesTask } from "@/game/gameobject/task/system/WaitMinutesTask";
import { WaitTicksTask } from "@/game/gameobject/task/system/WaitTicksTask";
import { ORDINARY_PAID_BUILDUP_TASK, ORDINARY_PAID_BUILDUP_READY } from "@/game/gameobject/task/OrdinaryPaidBuildingBuildup";
import { CallbackTask } from "@/game/gameobject/task/system/CallbackTask";
import { TaskStatus } from "@/game/gameobject/task/system/TaskStatus";
import { BuiltInBotAdapter } from "@/game/ai/thirdpartbot/builtIn/BuiltInBotAdapter";
import { BuiltInBot } from "@/game/ai/thirdpartbot/builtIn/bot/bot";
import { NORMAL_BOT_PROFILE } from "@/game/ai/thirdpartbot/builtIn/botProfiles";
import { QueueStatus, QueueType } from "@/game/player/production/ProductionQueue";
import { BuildCat, FactoryType } from "@/game/rules/TechnoRules";
import { EventType } from "@/game/event/EventType";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayRecorder } from "@/network/gamestate/ReplayRecorder";
import { captureWorldState, restoreWorldState, type WorldStateSnapshot } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState, restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { authoredUnclassifiedTasks } from "./OrdinaryPaidBuildingBuildupCheckpoint";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

export const AI_BUILDUP_TARGET = "NAPOWR", AI_BUILDUP_COST = 200, AI_INITIAL_BANK = 3000;
export const AI_BUILDUP_TICKS = 45, AI_SEARCH_BOUND = 900, AI_TAIL_TICKS = 100;
const SEED=71, TIMESTAMP=1, ENGINE="authored-private-b46-ai-qualified", MOD="authored-stock-normal-ai";
const SAVE_NAME="Authored autonomous paid Normal AI building buildup";
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const sha=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
function check(ok:unknown,detail:string):asserts ok {if(!ok)throw Error("AI buildup fixture HOLD: "+detail);}

const fixedOpts=()=>({gameSpeed:5,gameMode:0,credits:AI_INITIAL_BANK,unitCount:0,maxSlots:2,shortGame:false,
    multiEngineer:false,cratesAppear:false,superWeapons:false,
    humanPlayers:[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0}],
    aiPlayers:[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Normal}]});

function assertReplayHeader(r:Replay) {
    check(r.gameId===String(SEED)&&r.gameTimestamp===TIMESTAMP&&r.engineVersion===ENGINE&&r.modHash===MOD&&r.name===SAVE_NAME&&r.timestamp===0,
        "decoded exact authored replay header/seeds");
    check(same(r.gameOpts,fixedOpts()),"decoded complete authored lobby roster/config");
    check(r.gameOpts.aiPlayers[0].difficulty===4&&r.gameOpts.humanPlayers[0].name==="Blue","decoded Normal4 and true local human");
    check(r.actionRecords.length===0&&r.eventRecords.length===0,"no fabricated AI replay action/event records");
    check(Number.isSafeInteger(r.finishedTick)&&r.finishedTick>=0,"decoded replay committed frontier");
}

interface PendingOperand {owner:number;type:number;bytes:number[];}
interface PendingFrame {tick:number;ordered:PendingOperand[];digest:string;}
interface PaidTicket {status:number;size:number;quantity:number;cost:number;spent:number;leftover:number;progress:number;credits:number;built:number;history:number;}
interface PlacementWitness {
    tick:number;id:number;owner:number;rx:number;ry:number;purchaseValue:number;statusAtEvent:number;lastStatusAtEvent:number;
    canonicalOwned:boolean;legalBefore:boolean;paidTicket:PaidTicket|null;placeOperand:PendingOperand|null;ticketRemoved:boolean;
    queueSize:number;queueStatus:number;credits:number;built:number;history:number;eventTileMatches:boolean;upgrade:boolean;
}
interface AdmissionWitness {tick:number;operand:PendingOperand;beforeCredits:number;afterCredits:number;quantity:number;cost:number;spent:number;}
const view=(bytes:number[])=>new DataView(Uint8Array.from(bytes).buffer);

/** Pure authored configuration, separate fresh real worlds. No unit is
 * manually spawned: map declares ordinary yards/power; engine's normal
 * starting base units (if any) are left alone. */
export function makeOrdinaryAiPaidBuildingBuildupCheckpoint(resume?:Replay,historyOnly=false,viewer=false) {
    check(!viewer || (!!resume && !historyOnly),"viewer requires actual strict replay frontier");
    if(resume)assertReplayHeader(resume);
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.1
BuildupTime=.05
MaximumQueuedObjects=6
MultipleFactory=0.5
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=15
Power=-100
TechLevel=-1
Strength=10000
[BuildingTypes]
1=NAPOWR
2=HUMANPOWER
[NAPOWR]
Owner=Indigo,Ochre
Strength=100
Armor=steel
Cost=${AI_BUILDUP_COST}
TechLevel=1
BuildLimit=-1
Prerequisite=DEPOT
Power=200
BaseNormal=yes
Adjacent=8
BuildCat=Power
[HUMANPOWER]
Owner=Indigo,Ochre
Strength=300
Power=1000
TechLevel=-1
BaseNormal=yes
[VAN]
TechLevel=-1
[MECHANIC]
TechLevel=-1
[Clear]
Track=100%
Wheel=100%
Foot=100%`));
    graphics.mergeWith(new IniFile("[NAPOWR]\nFoundation=1x1\n[HUMANPOWER]\nFoundation=1x1\n"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored Normal AI genuine paid building buildup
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
1=Blue,HUMANPOWER,256,18,16,0,None,0,0,1,Guard,0,0,0,0,0
2=Spawn2,DEPOT,256,29,26,0,None,0,0,1,Guard,0,0,0,0,0
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Authored AI paid buildup,fixture.ini,standard,yes"),()=>cfg);
    const opts=resume?clone(resume.gameOpts):fixedOpts(),processed:string[]=[];
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],
        resume?Number(resume.gameId):SEED,resume?resume.gameTimestamp:TIMESTAMP,opts as any,modes,true,{},undefined,
        new BoxedVar(false),new BoxedVar(-1),{debug:(text:string)=>processed.push(text)},"legacy","none","none");
    let setupTurns:SoloPlayTurnManager|ReplayTurnManager|undefined;
    const setupDisposers:(()=>void)[]=[];
    try{
    const local=game.getPlayerByName("Blue"),bot=game.getPlayerByName(game.getAiPlayerName(opts.aiPlayers[0]));
    const owner=game.getPlayerNumber(bot);
    // Shipping ReplayScreen/GameLoader has no local player in a viewer.
    // Keep the human house object only for read-only fixture observations.
    game.init(viewer?undefined:local);game.start();
    check(game.localPlayer===(viewer?undefined:local),"actual viewer has no local player, solo retains actual human");
    const manager=game.botManager as any;
    const botQueue=manager.actionQueue as ActionQueue;
    const adapter=manager.bots instanceof Map?manager.bots.get(bot):undefined;
    // Mandatory actual built-in role and actual private-but-read-only queue
    // witness. No monkeypatch, custom adapter, enqueue/dequeue or synthetic AI record.
    check(bot.isAi===true&&bot.aiDifficulty===AiDifficulty.Normal&&bot.aiDifficulty===4&&bot.name==="@@AI1@@"&&
        bot.country.name==="Ochre"&&!bot.defeated&&!bot.isNeutral&&!bot.isObserver&&!bot.customBotId&&owner===1&&
        game.playerList.getAll()[owner]===bot&&game.getPlayerNumber(local)===0&&local.isAi===false&&
        local.country.name==="Indigo"&&!local.defeated&&game.getCombatants().length===2,"actual exact canonical human + Normal AI roster");
    check(manager.bots instanceof Map&&manager.bots.size===1&&adapter instanceof BuiltInBotAdapter&&
        adapter.name===bot.name&&(adapter as any).innerBot instanceof BuiltInBot&&
        (adapter as any).innerBot.profile===NORMAL_BOT_PROFILE&&(adapter as any).innerBot.profile.id==="normal"&&
        botQueue instanceof ActionQueue&&typeof botQueue.peekAll==="function","actual built-in Normal adapter/internal profile and observation queue");
    check(same(opts,fixedOpts()),"actual fixed sanitized lobby config");
    const lobbySlot=opts.aiPlayers.findIndex(info=>game.getAiPlayerName(info)===bot.name);
    check(lobbySlot===0&&manager.getOrdinaryNormalAiController(game,bot)?.bot===adapter&&
        manager.getOrdinaryNormalAiController(game,bot)?.lobbySlot===lobbySlot,"exact runtime controller authority, canonical AI lobby ordinal");
    const actualRole={owner,name:bot.name,country:bot.country.name,difficulty:bot.aiDifficulty,profile:(adapter as any).innerBot.profile.id,
        lobbySlot,local:local.name,localOwner:game.getPlayerNumber(local),localCountry:local.country.name};
    const targetRule=game.rules.getBuilding(AI_BUILDUP_TARGET),production=bot.production!.getQueue(QueueType.Structures);
    check(targetRule.type===ObjectType.Building&&targetRule.cost===AI_BUILDUP_COST&&targetRule.buildLimit===-1&&targetRule.power===200&&
        targetRule.buildCat===BuildCat.Power&&targetRule.factory===FactoryType.None&&!targetRule.refinery&&!targetRule.isBaseDefense&&
        !targetRule.freeUnit&&!targetRule.enslaves&&!targetRule.slaved&&!targetRule.wall&&!targetRule.laserFence&&!targetRule.undeploysInto&&
        game.rules.multiEngineerPolicy==="legacy"&&game.rules.npatchEdition==="none"&&game.rules.phobosEdition==="none"&&game.rules.general.buildupTime===.05&&
        bot.production!.getQueueForObject(targetRule)===production,"ordinary actual stock rules/real queue");
    const factory=new ActionFactory(),input=new ActionQueue();new ActionFactoryReg().register(factory,game,viewer?undefined:local.name);
    const replay=new Replay();replay.gameOpts=opts;replay.gameId=String(SEED);replay.gameTimestamp=TIMESTAMP;replay.timestamp=0;
    replay.name=SAVE_NAME;replay.engineVersion=ENGINE;replay.modHash=MOD;
    if(resume){replay.actionRecords=resume.actionRecords.map(r=>({...r,data:r.data.slice()}));replay.hashCheckpoints=resume.hashCheckpoints.map(h=>({...h}));}
    const restoreCalls={world:0,extension:0};
    let preWorldRestore:ReturnType<typeof state>|undefined;
    const restoreWorld=(payload:unknown)=>restoreWorldState(game,payload,{strict:true,
        createObject:(type,name)=>game.createObject(type,name),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t),
        unspawnObject:o=>game.restoreUnspawnedObject(o)});
    const restoreExtension=(payload:unknown)=>restoreExtensionState(game,payload,{strict:true,superWeaponWorld:game,
        ...(viewer?{pendingSelectionPolicy:"viewer" as const}:{})});
    const onWorld=(payload:unknown)=>{restoreCalls.world++;preWorldRestore=state();restoreWorld(payload);};
    const onExtension=(payload:unknown)=>{restoreCalls.extension++;restoreExtension(payload);};
    const turns=viewer?new ReplayTurnManager(game,resume!,factory,undefined,onExtension,onWorld):
        new SoloPlayTurnManager(game,local,input,undefined,new ReplayRecorder(game,replay),resume?{
            records:resume.actionRecords,hashCheckpoints:resume.hashCheckpoints,untilTick:resume.finishedTick,actionFactory:factory,
            worldState:historyOnly?undefined:resume.worldState,extensionState:historyOnly?undefined:resume.extensionState,
            restoreWorldState:onWorld,restoreExtensionState:onExtension,
        }:undefined);setupTurns=turns;turns.init();
    const pendingHistory:PendingFrame[]=[],placements:PlacementWitness[]=[],admissions:AdmissionWitness[]=[],
        readyEvents:{tick:number;id:number;owner:number}[]=[],failed:{tick:number;owner:number|null;name:string}[]=[],
        foreignPlacements:{tick:number;name:string;owner:number|null}[]=[];
    const building=()=>bot.getOwnedObjects().find(o=>o.name===AI_BUILDUP_TARGET&&o.isSpawned&&!o.isDestroyed) as any;
    const humanTarget=()=>local.getOwnedObjects().filter(o=>o.name===AI_BUILDUP_TARGET&&o.isSpawned&&!o.isDestroyed);
    const seededYards=()=>[...local.getOwnedObjects(),...bot.getOwnedObjects()].filter(o=>o.name==="DEPOT"&&o.isSpawned&&!o.isDestroyed) as any[];
    const initialBaseBodies=game.world.getAllObjects().map(o=>({id:o.id,name:o.name,owner:o.owner?.playerListIndex??null,type:o.type}));
    check(!building()&&humanTarget().length===0&&bot.credits===AI_INITIAL_BANK&&local.credits===AI_INITIAL_BANK&&
        bot.getUnitsBuilt(ObjectType.Building)===0&&bot.getLimitedUnitsBuilt(AI_BUILDUP_TARGET)===0&&production.currentSize===0,
        "no preplaced target or paid history");

    function pendingNow():PendingFrame {
        check(manager.bots.get(bot)===adapter&&(adapter as any).innerBot.profile===NORMAL_BOT_PROFILE&&
            (adapter as any).lastInnerBotErrorTick===-Infinity,"builtin bot identity unchanged and no inner bot error/failsafe");
        const actual=botQueue.peekAll();
        check(Array.isArray(actual)&&manager.isOrdinaryNormalAiCheckpointQueueEmpty()===(actual.length===0),
            "actual pending AI queue observation/empty admission guard mismatch");
        const ordered=actual.map(a=>{
            const action=a as any;
            check(action.player===bot&&game.getPlayer(owner)===bot&&Number.isSafeInteger(action.actionType)&&typeof action.serialize==="function",
                "unexpected pending bot action identity/type");
            const bytes=action.serialize();
            check(bytes instanceof Uint8Array,"real pending operand serialization unavailable");
            return {owner,type:action.actionType,bytes:Array.from(bytes)};
        });
        return {tick:game.currentTick,ordered,digest:sha(ordered)};
    }
    const targetAdds=(frame:PendingFrame)=>frame.ordered.filter(a=>{
        if(a.type!==ActionType.UpdateQueue)return false;
        check(a.bytes.length>=2,"actual update queue wire length");
        if(a.bytes[1]!==UpdateType.Add&&a.bytes[1]!==UpdateType.AddNext)return false;
        check(a.bytes.length===9,"actual Add/AddNext wire length");
        if(view(a.bytes).getUint32(2,true)!==targetRule.index||a.bytes[6]!==ObjectType.Building)return false;
        check(a.bytes[0]===QueueType.Structures&&a.bytes[1]===UpdateType.Add&&view(a.bytes).getUint16(7,true)===1,"real ordinary single target Add operand");
        return true;
    });
    const pendingPlaces=(frame:PendingFrame)=>frame.ordered.filter(a=>{
        if(a.type!==ActionType.PlaceBuilding)return false;
        check(a.bytes.length===8,"actual PlaceBuilding wire length");
        check(view(a.bytes).getUint32(0,true)===targetRule.index,"unexpected other AI building placement operand");
        return true;
    });
    const snapshotTicket=():PaidTicket|null=>{
        const i=production.getFirst();
        if(production.status!==QueueStatus.Ready||!i||i.rules!==targetRule)return null;
        return {status:production.status,size:production.currentSize,quantity:i.quantity,cost:i.creditsEach,spent:i.creditsSpent,
            leftover:i.creditsSpentLeftover,progress:i.progress,credits:bot.credits,built:bot.getUnitsBuilt(ObjectType.Building),
            history:bot.getLimitedUnitsBuilt(AI_BUILDUP_TARGET)};
    };
    const expectedTicket:PaidTicket={status:QueueStatus.Ready,size:1,quantity:1,cost:AI_BUILDUP_COST,spent:AI_BUILDUP_COST,leftover:0,progress:1,
        credits:AI_INITIAL_BANK-AI_BUILDUP_COST,built:0,history:0};
    let beforePlace:{tick:number;ticket:PaidTicket;reference:any;operand:PendingOperand;legal:boolean;rx:number;ry:number}|undefined;

    // No assertions thrown inside simulation event dispatch: merely capture
    // read-only scalar observations; assertions happen after the real turn.
    const disposePlace=game.events.subscribe(EventType.BuildingPlace,(e:any)=>{
        const a=e.target,index=a?.owner?.playerListIndex??null;
        if(a?.name!==AI_BUILDUP_TARGET||a.owner!==bot){foreignPlacements.push({tick:game.currentTick,name:a?.name??"",owner:index});return;}
        const b=beforePlace;
        placements.push({tick:game.currentTick,id:a.id,owner:index,rx:a.tile?.rx,ry:a.tile?.ry,purchaseValue:a.purchaseValue,
            statusAtEvent:a.buildStatus,lastStatusAtEvent:a.lastBuildStatus,canonicalOwned:!!(a.isSpawned&&!a.isDestroyed&&
                game.world.hasObjectId(a.id)&&game.world.getObjectById(a.id)===a&&bot.getOwnedObjects(true).includes(a)),
            legalBefore:b?.tick===game.currentTick&&b.legal===true&&b.rx===a.tile?.rx&&b.ry===a.tile?.ry,
            paidTicket:b?.ticket??null,placeOperand:b?.operand??null,ticketRemoved:!!b&&!production.getAll().includes(b.reference),
            queueSize:production.currentSize,queueStatus:production.status,credits:bot.credits,built:bot.getUnitsBuilt(ObjectType.Building),
            history:bot.getLimitedUnitsBuilt(AI_BUILDUP_TARGET),eventTileMatches:e.placementTile===a.tile,upgrade:!!e.upgradeType});
    });
    setupDisposers.push(disposePlace);
    const disposeReady=game.events.subscribe(EventType.BuildStatusChange,(e:any)=>{
        if(e.target?.name===AI_BUILDUP_TARGET&&e.status===BuildStatus.Ready)readyEvents.push({tick:game.currentTick,id:e.target.id,owner:e.target.owner?.playerListIndex});
    });
    setupDisposers.push(disposeReady);
    const disposeFailed=game.events.subscribe(EventType.BuildingFailedPlace,(e:any)=>{
        failed.push({tick:game.currentTick,owner:e.player?.playerListIndex??null,name:e.name});
    });
    setupDisposers.push(disposeFailed);
    const readState=()=>({tick:game.currentTick,hash:game.getHash(),role:actualRole,
        pending:pendingNow(),pendingHistory:clone(pendingHistory),processed:[...processed],
        placements:clone(placements),admissions:clone(admissions),ready:clone(readyEvents),failed:clone(failed),
        foreignPlacements:clone(foreignPlacements),initialBaseBodies:clone(initialBaseBodies),humanActionRecords:replay.actionRecords.map(r=>({...r,data:Array.from(r.data)})),
        preTurnHashes:clone(replay.hashCheckpoints),world:clone(captureWorldState(game)),extension:clone(captureExtensionState(game)),
        bank:bot.credits,built:bot.getUnitsBuilt(ObjectType.Building),history:bot.getLimitedUnitsBuilt(AI_BUILDUP_TARGET),
        humanBank:local.credits,queue:production.captureState(),actor:building()?{id:building().id,owner:building().owner.playerListIndex,rx:building().tile.rx,
            ry:building().tile.ry,buildStatus:building().buildStatus,lastBuildStatus:building().lastBuildStatus,price:building().purchaseValue,
            task:building().unitOrderTrait.captureState()}:null});
    function state(){return readState();}
    function step(n=1){
        for(let j=0;j<n;j++){
            check(game.status===GameStatus.Started&&!bot.defeated&&!local.defeated&&!turns.getErrorState()&&input.peekAll().length===0,
                "unexpected ended world, input or owner failure");
            const frame=pendingNow(),adds=targetAdds(frame),places=pendingPlaces(frame),before=production.captureState(),beforeCredits=bot.credits,logIndex=processed.length;
            pendingHistory.push(frame);beforePlace=undefined;
            check(places.length<=1,"multiple simultaneous target Place operands");
            if(places.length===1){
                const operand=places[0],ticket=snapshotTicket(),rx=view(operand.bytes).getUint16(4,true),ry=view(operand.bytes).getUint16(6,true);
                const tile=game.map.tiles.getByMapCoords(rx,ry);
                check(ticket&&same(ticket,expectedTicket)&&!building()&&admissions.length===1&&(adapter as any).failSafePendingBuildingType===null,
                    "actual fully paid single Ready ticket before real Normal bot placement");
                const legal=!!tile&&bot.production!.isAvailableForProduction(targetRule)&&
                    game.getConstructionWorker(bot).canPlaceAt(AI_BUILDUP_TARGET,tile,{normalizedTile:true,paidPlacement:false});
                check(legal,"actual pending AI placement is not legal at preturn");
                beforePlace={tick:frame.tick,ticket,reference:production.getFirst(),operand,legal,rx,ry};
            }
            const placedBefore=placements.length;
            check(turns.doGameTurn(game.currentTick*turns.getTurnMillis()),"actual turn did not advance");
            check(game.currentTick===frame.tick+1,"actual exactly one turn");
            const after=production.captureState(),logs=processed.slice(logIndex);
            if(before.status===QueueStatus.Idle&&before.size===0&&after.size===1&&production.getFirst()?.rules===targetRule){
                check(adds.length===1&&logs.filter(x=>x===`(${bot.name})@${frame.tick}: Add to queue ${AI_BUILDUP_TARGET} x 1`).length===1,
                    "actual admitted paid item missing exact real Add operand and log");
                const item=production.getFirst()!;
                check(item.quantity===1&&item.creditsEach===AI_BUILDUP_COST,"actual admitted quantity and price");
                admissions.push({tick:frame.tick,operand:adds[0],beforeCredits,afterCredits:bot.credits,quantity:item.quantity,cost:item.creditsEach,spent:item.creditsSpent});
            }
            if(placements.length!==placedBefore){
                check(placements.length===placedBefore+1&&placedBefore===0&&beforePlace,"duplicate or unwitnessed actual placement");
                const actual=placements[0];
                check(logs.filter(x=>x===`(${bot.name})@${actual.tick}: Place building ${AI_BUILDUP_TARGET} at tile (${actual.rx}, ${actual.ry})`).length===1,
                    "real canonical bot Place processing log missing");
                check(actual.tick===frame.tick&&actual.owner===owner&&actual.canonicalOwned&&actual.legalBefore&&actual.ticketRemoved&&actual.eventTileMatches&&!actual.upgrade&&
                    same(actual.paidTicket,expectedTicket)&&same(actual.placeOperand,beforePlace.operand)&&actual.purchaseValue===AI_BUILDUP_COST&&
                    actual.queueSize===0&&actual.queueStatus===QueueStatus.Idle&&actual.credits===AI_INITIAL_BANK-AI_BUILDUP_COST&&actual.built===1&&actual.history===1&&
                    actual.statusAtEvent===BuildStatus.BuildUp&&actual.lastStatusAtEvent===BuildStatus.BuildUp,"actual genuine single paid legal Normal AI placement identity/economics");
            }
            check(failed.length===0&&foreignPlacements.length===0&&humanTarget().length===0&&local.credits===AI_INITIAL_BANK&&
                !bot.defeated&&!local.defeated&&replay.actionRecords.length===0&&replay.eventRecords.length===0,"unexpected failed/foreign building or human action/economy");
            check((adapter as any).lastInnerBotErrorTick===-Infinity,"unexpected fallback-triggering bot inner error");
        }
    }
    function snapshot() {
        check(replay.actionRecords.length===0&&input.peekAll().length===0,"real autonomous replay contains human action");
        const cp=new Replay();cp.gameOpts=clone(replay.gameOpts);cp.name=replay.name;cp.gameId=replay.gameId;cp.gameTimestamp=replay.gameTimestamp;
        cp.timestamp=replay.timestamp;cp.engineVersion=replay.engineVersion;cp.modHash=replay.modHash;
        cp.actionRecords=replay.actionRecords.map(r=>({...r,data:r.data.slice()}));cp.eventRecords=replay.eventRecords.map(r=>({...r}));
        cp.hashCheckpoints=replay.hashCheckpoints.map(h=>({...h}));cp.worldState=captureWorldState(game);cp.extensionState=captureExtensionState(game);cp.finish(game.currentTick);
        const decoded=new Replay();decoded.unserialize(cp.serialize());assertReplayHeader(decoded);
        check(decoded.finishedTick===game.currentTick&&same(decoded.worldState,cp.worldState)&&same(decoded.extensionState,cp.extensionState)&&
            same(decoded.hashCheckpoints,cp.hashCheckpoints),"actual binary decoded both envelopes and history exactly");
        return decoded;
    }
    function resumeToFrontier(){
        check(resume,"actual independent replay required");
        if(turns instanceof ReplayTurnManager){
            while(game.currentTick<resume.finishedTick)step();
            check(!turns.doGameTurn(game.currentTick*turns.getTurnMillis())&&turns.isFinished(),"actual saved viewer terminal boundary without extra turn");
        }else{
            check(turns.isResuming(),"actual independent solo replay required");
            for(let j=0;j<=resume.finishedTick&&turns.isResuming();j++)step();
            check(!turns.isResuming(),"actual solo replay frontier complete");
        }
        check(!turns.getErrorState()&&game.currentTick===resume.finishedTick,"actual exact committed cold replay frontier");
        check(same(restoreCalls,historyOnly?{world:0,extension:0}:{world:1,extension:1}),"actual requested cold restore callbacks");
    }
    function waitPaidUnplaced(){
        check(!building()&&placements.length===0,"initial unplaced actual target required");
        while(game.currentTick<AI_SEARCH_BOUND&&production.status!==QueueStatus.Ready){step();check(placements.length===0,"missed actual paid unplaced frontier");}
        check(same(snapshotTicket(),expectedTicket)&&!building()&&admissions.length===1&&admissions[0].beforeCredits===AI_INITIAL_BANK&&
            seededYards().length===2&&seededYards().every(y=>y.buildStatus===BuildStatus.Ready&&y.lastBuildStatus===BuildStatus.Ready),
            "genuine Normal AI fully paid unplaced Ready or initial seeded yard phase unavailable");
        return game.currentTick;
    }
    function waitPlaced(){
        while(game.currentTick<AI_SEARCH_BOUND&&!placements.length)step();
        check(placements.length===1&&building()?.id===placements[0].id&&game.currentTick===placements[0].tick+1&&
            building().buildStatus===BuildStatus.BuildUp&&building().lastBuildStatus===BuildStatus.BuildUp,
            "genuine same-turn actual AI paid BuildUp first committed frontier unavailable");
        return placements[0];
    }
    function activeWitness(save:Replay) {
        const h=building(),r=placements[0],task=h?.unitOrderTrait.getCurrentTask();
        const remaining=r?AI_BUILDUP_TICKS-(game.currentTick-r.tick):-1;
        check(h&&r&&remaining>=0&&remaining<AI_BUILDUP_TICKS&&h.buildStatus===BuildStatus.BuildUp&&h.lastBuildStatus===BuildStatus.BuildUp&&
            h.owner===bot&&task instanceof WaitForBuildUpTask&&h.unitOrderTrait.isIsolatedTask(task)&&
            pendingNow().ordered.length===0&&manager.isOrdinaryNormalAiCheckpointQueueEmpty(),"actual isolated AI WaitForBuildUpTask, empty real queue");
        const d=task.getDeterministicState() as any;
        check(task.children.length===2&&(task.children[0].constructor===WaitMinutesTask||task.children[0].constructor===WaitTicksTask)&&
            task.children[1].constructor!==CallbackTask&&d.type===ORDINARY_PAID_BUILDUP_TASK&&d.version===1&&
            d.status===TaskStatus.Running&&d.cancellable===false&&d.startedTick===r.tick&&d.totalTicks===AI_BUILDUP_TICKS&&
            same(d.origin,{version:1,actor:r.id,owner,ruleName:AI_BUILDUP_TARGET,objectType:ObjectType.Building,paidPrice:AI_BUILDUP_COST,
                tile:{rx:r.rx,ry:r.ry},placedTick:r.tick,normalAi:{version:1,lobbySlot}})&&
            d.children.length===2&&d.children[0].type==="wait-ticks"&&d.children[0].ticks===remaining&&
            d.children[0].status===TaskStatus.Running&&d.children[1].type===ORDINARY_PAID_BUILDUP_READY&&
            d.children[1].status===TaskStatus.NotStarted&&d.children[1].version===1&&d.children[1].actor===r.id&&
            d.children[1].owner===owner&&d.children[1].placedTick===r.tick&&d.children[1].startedTick===r.tick,
            "actual typed ordinary parent/wait/specific completion, exact immutable AI provenance and original clock");
        const world=save.worldState as WorldStateSnapshot,body=world.objects.find(o=>o.id===h.id);
        const order=body?.traits.find(t=>t.key==="UnitOrderTrait")?.state as any;
        check(body?.spawned&&body.name===AI_BUILDUP_TARGET&&body.ownerIndex===owner&&order.tasks.length===1&&same(order.tasks[0],d),
            "actual saved canonical AI actor and generated descriptor");
        check(authoredUnclassifiedTasks(world).length===0,"unrelated unknown task confounds qualified isolated AI checkpoint");
        const markers:{id:number;path:string;trait:string;type:string}[]=[];
        for(const row of [...world.objects,...world.limboObjects]){
            const scan=(task:any,path:string,trait:string)=>{
                if(!task)return;
                if(task.type===ORDINARY_PAID_BUILDUP_TASK||task.type===ORDINARY_PAID_BUILDUP_READY)
                    markers.push({id:row.id,path,trait,type:task.type});
                task.children?.forEach((child:any,index:number)=>scan(child,`${path}.children[${index}]`,trait));
            };
            for(const [scope,traits] of [["",row.traits],["attached:",row.attachedTraits??[]]] as const)
                for(const trait of traits){
                    const state=trait.state as any;
                    state.tasks?.forEach((t:any,i:number)=>scan(t,`tasks[${i}]`,scope+trait.key));
                    scan(state.opportunity,"opportunity",scope+trait.key);
                }
        }
        check(same(markers,[{id:h.id,path:"tasks[0]",trait:"UnitOrderTrait",type:ORDINARY_PAID_BUILDUP_TASK},
            {id:h.id,path:"tasks[0].children[1]",trait:"UnitOrderTrait",type:ORDINARY_PAID_BUILDUP_READY}]),"exact isolated genuine AI marker graph only");
        return {id:h.id,owner,tick:game.currentTick,placement:r,markers,remaining,descriptor:d};
    }
    function readyWitness(){
        check(placements.length===1&&building()?.buildStatus===BuildStatus.Ready&&building().lastBuildStatus===BuildStatus.Ready&&
            !building().unitOrderTrait.hasTasks()&&readyEvents.length===1&&readyEvents[0].id===placements[0].id&&
            readyEvents[0].owner===owner&&readyEvents[0].tick===placements[0].tick+AI_BUILDUP_TICKS&&
            bot.credits===AI_INITIAL_BANK-AI_BUILDUP_COST&&bot.getUnitsBuilt(ObjectType.Building)===1&&
            bot.getLimitedUnitsBuilt(AI_BUILDUP_TARGET)===1&&production.currentSize===0,
            "actual exactly one unchanged genuine Ready transition/payment/history");
        return readyEvents[0];
    }
    function finishBuildup(){
        const placed=placements[0];
        check(placed,"real placement must precede buildup completion");
        while(game.currentTick<=placed.tick+AI_BUILDUP_TICKS&&building()?.buildStatus!==BuildStatus.Ready)step();
        check(game.currentTick===placed.tick+AI_BUILDUP_TICKS+1,"original actual Ready committed timing");
        return readyWitness();
    }
    return {game,local,bot,owner,actualRole,replay,turns,factory,manager,adapter,botQueue,production,targetRule,
        restoreWorld,restoreExtension,restoreCalls,getPreWorldRestore:()=>preWorldRestore,state,step,snapshot,
        building,waitPaidUnplaced,waitPlaced,activeWitness,finishBuildup,readyWitness,resumeToFrontier,
        pendingNow,processed,pendingHistory,placements,admissions,readyEvents,
        dispose(){disposePlace();disposeReady();disposeFailed();turns.dispose();game.dispose();}};
    }catch(error){
        // A failing setup never leaves another live fixture behind.
        for(const dispose of setupDisposers)try{dispose();}catch{}
        try{setupTurns?.dispose();}catch{}
        try{game.dispose();}catch{}
        throw error;
    }
}
