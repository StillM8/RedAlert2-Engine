// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Test-side recipe only. No native observation, live transport, game hash,
 * runtime hook or shipping code. See docs/CnCNetProjectPhaseObservation.md.
 */
import {expect,test} from 'bun:test';
import {createHash} from 'node:crypto';
import type {Game} from '@/game/Game';
import {GameStatus} from '@/game/Game';
import {ObjectType} from '@/engine/type/ObjectType';
import {ActionType} from '@/game/action/ActionType';
import {ActionQueue} from '@/game/action/ActionQueue';
import {ActionsApi} from '@/game/api/ActionsApi';
import {BuildStatus} from '@/game/gameobject/BuildStatus';
import {GameModeType} from '@/game/ini/GameModeType';
import {FactoryType} from '@/game/rules/TechnoRules';
import {QueueStatus,QueueType} from '@/game/player/production/ProductionQueue';
import {LanLockstepTurnManager} from '@/network/lan/LanLockstepTurnManager';
import {Serializer} from '@/network/gameopt/Serializer';
import {generated,makeWorld,mapText} from '../helpers/CnCNetNativeProductionScenario';

const BASE='9d45351089f279fb70a3f5b22713149dfc4ee2da';
const MAX_TURNS=160,MAX_OBJECTS=512,MAX_PLAYERS=16,MAX_QUEUE_QUANTITY=128,MAX_TRACE_BYTES=4*1024*1024;
const MAX_ROW_BYTES=64*1024,MAX_CONTEXT_BYTES=4*1024*1024;
const PRODUCE_TURN=32,STOP_TICK=142;
const ordinaryAdd=[0,0,1,0,0,0,2,1,0] as const;
const int=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const label=(x:unknown):x is string=>typeof x==='string'&&x.length>0&&x.length<=80;
const fail=(why:string):never=>{throw Error(why)};
const sha=(x:string|Uint8Array)=>createHash('sha256').update(x).digest('hex');
const encoder=new TextEncoder();
function boundedText(v:string,cap:number){
    if(v.length>cap||encoder.encode(v).byteLength>cap) return fail('project observation text budget');
    return v;
}

/** Only real local authored Battle worlds, before any state capture. Script
 * metadata checks do not normalize instances, and no whole Game hash is used. */
function scope(g:Game){
    if(g.status!==GameStatus.Started||g.campaignMode||g.gameModeType!==GameModeType.Battle||
        g.rules.npatchEdition!=='none'||g.rules.phobosEdition!=='none'||g.getLanOrderActionContext('match')!==undefined||
        g.gameOpts.aiPlayers?.length!==0||g.gameOpts.humanPlayers?.length!==2)
        return fail('unsupported project scope');
    const variables:unknown=g.map.getVariables();
    if(g.triggers.hasScriptedTriggerState()||g.map.getTriggers().length||g.map.getTags().length||
        g.map.getCellTags().length||!(variables instanceof Map)||variables.size)
        return fail('scripted project scope refused');
}

/** Selected actual project fields only; no cache-writing position elevation,
 * trigger snapshots, getHash, debug state, or synthetic native fields. */
function actualState(g:Game){
    scope(g);
    const objects=g.getWorld().getAllObjects(),players=g.getAllPlayers(),combatants=g.getCombatants();
    if(objects.length>MAX_OBJECTS||players.length>MAX_PLAYERS||combatants.length!==2||
        !int(g.currentTick,0,MAX_TURNS)||!int(g.nextObjectId.value,1,0xffffffff))
        return fail('project state observation budget');
    const cashAndTickets=combatants.map(p=>{
        const slot=g.getPlayerNumber(p),prod=p.production;
        if(!int(slot,0,31)||g.getPlayer(slot)!==p||!label(p.name)||p.isAi||p.isObserver||p.isNeutral||
            p.defeated||p.resigned||p.dropped||!prod||!int(p.credits,0,0x7fffffff))
            return fail('actual project participant unsupported');
        const queues=[prod.getQueue(QueueType.Structures),prod.getQueue(QueueType.Armory)];
        if(queues.some(q=>!int(q.currentSize,0,MAX_QUEUE_QUANTITY)||!int(q.maxSize,0,MAX_QUEUE_QUANTITY)))
            return fail('project queue observation budget');
        const primary=prod.getPrimaryFactory(FactoryType.BuildingType);
        const factoryCount=prod.getFactoryCount(FactoryType.BuildingType);
        if(!int(factoryCount,0,MAX_OBJECTS)||
            (primary&&(!int(primary.id,1,0xffffffff)||
                !g.getWorld().hasObjectId(primary.id)||g.getObjectById(primary.id)!==primary||
                primary.owner!==p||primary.rules?.factory!==FactoryType.BuildingType)))
            return fail('actual project primary factory identity unsupported');
        // No guessed primary while a starting construction is incomplete:
        // explicitly retain its actual absent/present identity at this phase.
        return {slot,name:p.name,credits:p.credits,productionEnabled:prod.isProductionEnabled(),
            primaryFactoryId:primary?.id??null,factoryCount,
            // Pure captureState copies ordered ticket fields. Quantity/capacity
            // were bounded above before copying.
            structures:queues[0].captureState(),armory:queues[1].captureState()};
    }).sort((a,b)=>a.slot-b.slot);
    if(cashAndTickets.length!==2||cashAndTickets[0].slot!==0||cashAndTickets[0].name!=='Amber'||
        cashAndTickets[1].slot!==1||cashAndTickets[1].name!=='Blue')
        return fail('unsupported authored project roster binding');

    const copiedObjects=objects.sort((a,b)=>a.id-b.id).map(o=>{
        if(!int(o.id,1,0xffffffff)||!int(o.type,0,255)||!label(o.name))
            return fail('unsupported actual project object identity');
        const owner=o.owner;
        const ownerSlot=owner===undefined||owner===null?null:g.getPlayerNumber(owner);
        if(ownerSlot!==null&&(!int(ownerSlot,0,31)||g.getPlayer(ownerSlot)!==owner))
            return fail('unsupported actual project object owner');
        const tile=o.position?.tile,point=o.position?.worldPosition;
        if(!tile||!int(tile.rx,0,511)||!int(tile.ry,0,511)||!point||
            ![point.x,point.y,point.z].every(Number.isFinite))
            return fail('unsupported actual project object position');
        const hp=o.healthTrait?o.healthTrait.getHitPoints():null;
        if(hp!==null&&(!Number.isFinite(hp)||hp<0)) return fail('unsupported actual project health');
        return {id:o.id,type:o.type,name:o.name,ownerSlot,cell:{x:tile.rx,y:tile.ry},
            worldPosition:{x:point.x,y:point.y,z:point.z},hp,
            readyStatus:typeof o.buildStatus==='number'?o.buildStatus:null,
            spawned:o.isSpawned,destroyed:o.isDestroyed,disposed:o.isDisposed,
            factoryType:o.factoryTrait?.type??null,factoryStatus:o.factoryTrait?.status??null};
    });
    if(new Set(copiedObjects.map(o=>o.id)).size!==copiedObjects.length)
        return fail('duplicate actual project object identity');
    return {tick:g.currentTick,nextObjectId:g.nextObjectId.value,players:cashAndTickets,objects:copiedObjects,
        selection:g.getUnitSelection().captureState({maxSelected:64,maxGroups:10,maxGroupMembers:64})};
}
type State=ReturnType<typeof actualState>;
type OrderedAction={order:number;player:number;type:ActionType;bytes:number[]};
type Row={
    projectTurn:number;
    pre:{phase:'project-pre-committed-actions';state:State};
    postActions:{phase:'project-after-committed-actions';state:State;orderedActions:OrderedAction[]};
    postUpdate:{phase:'project-after-update';state:State};
};
type StepResult={kind:'committed';row:Row}|{kind:'refused';reason:string};
type Attempt={turn:number;pre?:Row['pre'];postActions?:Row['postActions'];error?:string};

/** Local test callback consumer. It cannot claim phases from absent callbacks,
 * or infer a turn from submitted input. It observes the actual manager and
 * never mutates a Game or a queue. No callback throws into the turn manager:
 * invalid evidence marks that attempt unqualified. */
class ProjectPhaseObserver {
    private active?:Attempt;
    private closed=false;
    private readonly recorded:Row[]=[];
    private usedBytes=0;
    constructor(private readonly game:Game){}
    get rows():readonly Row[]{return this.recorded.slice()}
    readonly recorder={
        recordPreTurn:(tick:number)=>{
            const a=this.active;
            if(!a){this.closed=true;return;}
            if(a.error) return;
            if(a.pre||a.postActions||tick!==a.turn||tick!==this.game.currentTick){
                a.error='unexpected project pre-commit callback';return;
            }
            try{a.pre={phase:'project-pre-committed-actions',state:actualState(this.game)};}
            catch(e){a.error=String(e);}
        },
        recordActions:(tick:number,actions:any[])=>{
            const a=this.active;
            if(!a){this.closed=true;return;}
            if(a.error) return;
            if(!a.pre||a.postActions||tick!==a.turn||tick!==this.game.currentTick){
                a.error='post-actions callback without exactly one matching observed pre-commit';return;
            }
            try{
                if(!Array.isArray(actions)||actions.length!==2) return fail('unsupported committed action count');
                // Only the explicit two known local project records in the
                // recipe. These are re-serialized *processed* records, not an
                // ingress datagram capture, nor a native or network encoding.
                const orderedActions:OrderedAction[]=actions.map((action,order)=>{
                    const player=this.game.getPlayerNumber(action.player),type=action.actionType;
                    if(player!==order||this.game.getPlayer(player)!==action.player||
                        (type!==ActionType.NoAction&&type!==ActionType.UpdateQueue))
                        return fail('unsupported actual committed project action identity');
                    const bytes=action.serialize();
                    if(!(bytes instanceof Uint8Array)) return fail('missing actual project serialization');
                    if(type===ActionType.NoAction?bytes.length!==0:
                        (player!==1||tick!==PRODUCE_TURN||bytes.length!==ordinaryAdd.length||
                            !ordinaryAdd.every((v,i)=>bytes[i]===v)))
                        return fail('unsupported actual committed project action bytes');
                    return {order,player,type,bytes:[...bytes]};
                });
                a.postActions={phase:'project-after-committed-actions',state:actualState(this.game),orderedActions};
            }catch(e){a.error=String(e);}
        }
    };

    step(actualManager:LanLockstepTurnManager):StepResult{
        const refusal=(reason:string,terminal=true):StepResult=>{
            if(terminal) this.closed=true;
            return {kind:'refused',reason};
        };
        if(this.closed||this.active||this.recorded.length>=MAX_TURNS)
            return refusal('observer closed, overlapping or budget exhausted');
        try{scope(this.game);}catch(e){return refusal(String(e));}
        const turn=this.game.currentTick;
        if(!int(turn,0,MAX_TURNS-1)||turn!==this.recorded.length)
            return refusal('non-contiguous project turn');
        const a:Attempt={turn};this.active=a;
        let completed:boolean;
        try{completed=actualManager.doGameTurn(turn);}
        catch(e){this.active=undefined;return refusal('actual project manager failed: '+String(e));}
        this.active=undefined;
        if(a.error) return refusal(a.error);
        if(!completed){
            // A real stalled attempt has no committed callbacks and no tick
            // advance. The same turn may be attempted again; no row is emitted.
            if(a.pre||a.postActions||this.game.currentTick!==turn)
                return refusal('inconsistent incomplete project turn');
            return refusal('project turn stalled; no observed committed phases',false);
        }
        if(!a.pre||!a.postActions||a.pre.state.tick!==turn||a.postActions.state.tick!==turn||
            this.game.currentTick!==turn+1)
            return refusal('missing observed project phase or inconsistent tick');
        try{
            const row:Row={projectTurn:turn,pre:a.pre,postActions:a.postActions,
                postUpdate:{phase:'project-after-update',state:actualState(this.game)}};
            const bytes=encoder.encode(boundedText(JSON.stringify(row),MAX_ROW_BYTES)).byteLength;
            if(this.usedBytes+bytes>MAX_TRACE_BYTES)
                return refusal('project trace byte budget');
            this.usedBytes+=bytes;this.recorded.push(row);
            return {kind:'committed',row};
        }catch(e){return refusal(String(e));}
    }
}

type World=ReturnType<typeof makeWorld>;
/** Real project serializer/parser/ActionFactory/manager, isolated in-memory
 * input delivery. The other house contributes an explicit ordinary NoAction. */
function localTurnDriver(w:World,o:ProjectPhaseObserver,omit:'none'|'pre'|'post'='none'){
    const game=w.game,queue=new ActionQueue(),api=new ActionsApi(game as any,w.f,queue,w.players[1]);
    const serializer=new Serializer(),amberNoAction=serializer.serializePlayerActions([{id:ActionType.NoAction,params:new Uint8Array()}]);
    let pending:{tick:number;bytes:Uint8Array}|undefined,stall=false;
    const memorySession={
        submitLocalTurn(tick:number,bytes:Uint8Array){if(pending)fail('unconsumed local turn');pending={tick,bytes};return String(tick);},
        tryConsumeTurn(tick:number){
            if(stall)return undefined;
            if(!pending||pending.tick!==tick)return fail('missing same-tick local turn');
            const local=pending;pending=undefined;
            return {tick,controlPeerId:'Blue',dropPeerIds:[],batches:[
                {peerId:'Amber',actionData:amberNoAction},{peerId:'Blue',actionData:local.bytes}]};
        },
        getHumanAssignment(peer:string){return peer==='Amber'||peer==='Blue'?{name:peer}:undefined;}
    };
    const callbacks={
        ...(omit==='pre'?{}:{recordPreTurn:o.recorder.recordPreTurn}),
        ...(omit==='post'?{}:{recordActions:o.recorder.recordActions})
    };
    const manager=new LanLockstepTurnManager(game,w.players[1],queue,w.f,memorySession as any,undefined,undefined,callbacks);
    return {manager,api,setStall(v:boolean){stall=v;}};
}

/** One bounded authored control recipe, not a native parity test. */
test('observe actual ordinary project queue phases; refuse stalled, missing-callback and scripted scope',()=>{
    const mapBytes=generated(),w=makeWorld(mapBytes),g=w.game,o=new ProjectPhaseObserver(g),driver=localTurnDriver(w,o);
    try{
        scope(g);
        // These are the exact authored bytes supplied to the helper and the
        // current actual effective project INI/options views; not native files,
        // an attestation, or a complete state/checksum.
        const readContext=()=>({basis:'authored-project-fixture',base:BASE,
            inputMapSha256:sha(mapBytes),
            effectiveProjectRulesArtSha256:sha(boundedText(JSON.stringify([
                g.rules.getIni().toString(),g.art.getIni().toString()]),MAX_CONTEXT_BYTES)),
            projectOptionsSha256:sha(boundedText(JSON.stringify([g.id,g.startTimestamp,g.gameOpts]),MAX_CONTEXT_BYTES))});
        const context=readContext();
        expect(context.basis).toBe('authored-project-fixture');
        expect(Object.values(context).slice(2).every(x=>/^[a-f0-9]{64}$/.test(x))).toBe(true);
        driver.setStall(true);
        expect(o.step(driver.manager)).toEqual({kind:'refused',reason:'project turn stalled; no observed committed phases'});
        expect(o.rows).toHaveLength(0);expect(g.currentTick).toBe(0);
        driver.setStall(false);
        for(let tick=0;tick<STOP_TICK;tick++){
            if(tick===PRODUCE_TURN){
                // Actual project-selected ordinary input. No direct queue
                // push, privileged credit/yard/object edits or default
                // helper's later Place input.
                driver.api.queueForProduction(QueueType.Structures,ObjectType.Building,'PLANT',1);
            }
            const step=o.step(driver.manager);
            if(step.kind!=='committed')throw Error('Actual project phase observation failed at '+tick+': '+step.reason);
            expect(step.row.projectTurn).toBe(tick);
            expect(step.row.pre.state.tick).toBe(tick);expect(step.row.postActions.state.tick).toBe(tick);
            expect(step.row.postUpdate.state.tick).toBe(tick+1);
            expect(step.row.pre.phase).toBe('project-pre-committed-actions');
            expect(step.row.postActions.phase).toBe('project-after-committed-actions');
            expect(step.row.postUpdate.phase).toBe('project-after-update');
        }
        const rows=o.rows;expect(rows).toHaveLength(STOP_TICK);
        const add=rows[PRODUCE_TURN],before=add.pre.state,after=add.postActions.state,updated=add.postUpdate.state;
        expect(rows[10].pre.state.objects.find(x=>x.ownerSlot===1&&x.name==='DEPOT')?.readyStatus).toBe(BuildStatus.BuildUp);
        expect(before.players[1].primaryFactoryId).not.toBeNull();
        expect(before.objects.find(x=>x.id===before.players[1].primaryFactoryId)?.readyStatus).toBe(BuildStatus.Ready);
        expect(before.players[1].credits).toBe(1000);
        expect(before.players[1].structures.status).toBe(QueueStatus.Idle);
        expect(add.postActions.orderedActions).toEqual([
            {order:0,player:0,type:ActionType.NoAction,bytes:[]},
            {order:1,player:1,type:ActionType.UpdateQueue,bytes:[...ordinaryAdd]}
        ]);
        expect(rows.flatMap(r=>r.postActions.orderedActions.filter(a=>a.type===ActionType.UpdateQueue))).toHaveLength(1);
        expect(after.players[1].structures.status).toBe(QueueStatus.Active);
        expect(after.players[1].structures.items).toEqual([{technoTypeName:'PLANT',quantity:1,creditsEach:120,
            creditsSpent:0,creditsSpentLeftover:0,progress:0}]);
        expect(after.players[1].credits).toBe(before.players[1].credits);
        expect(after.nextObjectId).toBe(before.nextObjectId);expect(after.objects).toEqual(before.objects);
        expect(after.selection).toEqual(before.selection);expect(after.players[0]).toEqual(before.players[0]);
        expect(updated.tick).toBe(PRODUCE_TURN+1);
        expect(updated.players[1].structures.items[0].creditsEach).toBe(120);
        expect(updated.players[1].credits+updated.players[1].structures.items[0].creditsSpent).toBe(1000);
        const ready=rows.at(-1)!.postUpdate.state;
        expect(ready.tick).toBe(STOP_TICK);
        expect(ready.players[1].credits).toBe(880);expect(ready.players[0].credits).toBe(1000);
        expect(ready.players[1].structures.status).toBe(QueueStatus.Ready);
        expect(ready.players[1].structures.items[0]).toMatchObject({
            technoTypeName:'PLANT',quantity:1,creditsEach:120,creditsSpent:120,progress:1});
        expect(ready.nextObjectId).toBe(before.nextObjectId);
        expect(ready.objects.some(x=>x.name==='PLANT')).toBe(false);
        expect(ready.players[1].primaryFactoryId).toBe(before.players[1].primaryFactoryId);
        expect(ready.selection).toEqual(before.selection);
        expect(readContext()).toEqual(context);
        // Every column is observed on the project side only. Rows carry no
        // native frame, phase, checksum, state, recording or authenticity label.
    }finally{g.dispose();}

    for(const omitted of ['pre','post'] as const){
        const f=makeWorld(),obs=new ProjectPhaseObserver(f.game),d=localTurnDriver(f,obs,omitted);
        try{
            const r=obs.step(d.manager);
            expect(r.kind).toBe('refused');
            if(r.kind==='refused')expect(r.reason).toContain(omitted==='pre'?
                'post-actions callback without exactly one matching observed pre-commit':'missing observed project phase');
            expect(f.game.currentTick).toBe(1); // actual manager advanced; observer claims no phase
            expect(obs.rows).toHaveLength(0);
        }finally{f.game.dispose();}
    }
    const other=makeWorld(),unsupported=new ProjectPhaseObserver(other.game),otherDriver=localTurnDriver(other,unsupported);
    try{
        // A different actual ordinary API action is outside this single Add
        // recipe. The manager executes it, but no diagnostic row is admitted.
        otherDriver.api.pauseProduction(QueueType.Structures);
        const r=unsupported.step(otherDriver.manager);
        expect(r).toEqual({kind:'refused',reason:'Error: unsupported actual committed project action bytes'});
        expect(other.game.currentTick).toBe(1);expect(unsupported.rows).toHaveLength(0);
    }finally{other.game.dispose();}
    const scripted=makeWorld(encoder.encode(mapText()+`\n[Tags]
HOLD=0,Authored refusal tag,HOLD
[Triggers]
HOLD=Blue,<none>,Authored refusal trigger,1,1,1,1,0
[Events]
HOLD=1,13,0,99999
[Actions]
HOLD=1,56,0,77,0,0,0,0,A`));
    const blocked=new ProjectPhaseObserver(scripted.game),d=localTurnDriver(scripted,blocked);
    try{
        expect(scripted.game.triggers.hasScriptedTriggerState()).toBe(true);
        const start=scripted.game.currentTick;
        expect(blocked.step(d.manager)).toEqual({kind:'refused',reason:'Error: scripted project scope refused'});
        expect(scripted.game.currentTick).toBe(start);expect(blocked.rows).toHaveLength(0);
    }finally{scripted.game.dispose();}
},20000);
