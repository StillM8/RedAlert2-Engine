import {test,expect} from "bun:test";
import {createHash} from "node:crypto";
import { makeOrdinaryGarrisonApproach as fixture,check,AI_SEARCH_LIMIT,ENTRY_LIMIT,TAIL,typedPair,type GarrisonCase } from "../helpers/OrdinaryNeutralGarrisonCandidate";
import { Replay } from "@/network/gamestate/Replay";
import { OrderType } from "@/game/order/OrderType";
import { getTaskStateFactory } from "@/game/gameobject/task/TaskStateRegistry";
import { TaskStatus } from "@/game/gameobject/task/system/TaskStatus";
import { MoveState,CollisionState,MoveResult } from "@/game/gameobject/trait/MoveTrait";
import { FootLocomotor } from "@/game/gameobject/locomotor/FootLocomotor";
import { supportedEasyNeutralGarrisonInside,type EasyNeutralGarrisonOrigin } from "@/game/gameobject/task/OrdinaryEasyNeutralGarrisonCheckpoint";
import { supportedExplicitInsidePath } from "@/game/gameobject/task/PlayerGroundTransportCheckpoint";
import { offersPlayerNeutralGarrison } from "@/game/state/PlayerNeutralGroundGarrisonPreflight";
import { offersEasyNeutralGarrison } from "@/game/state/OrdinaryEasyNeutralGarrisonPreflight";
import { offersOrdinaryPaidOreGather } from "@/game/state/OrdinaryPaidOreGatherPreflight";
import { ORDINARY_PAID_ORE_GATHER_TASK } from "@/game/gameobject/task/harvester/OrdinaryPaidOreGatherType";

type Scenario=ReturnType<typeof fixture>;
type Checkpoint=ReturnType<Scenario["save"]>;
type State=ReturnType<Scenario["read"]>;
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const canonicalNoWrite=(s:State)=>({tick:s.tick,hash:s.hash,world:s.world,extension:s.extension,pending:s.pending,events:s.events,claims:s.claims});
const actualCore=(s:State)=>({tick:s.tick,hash:s.hash,world:s.world,extension:s.extension,pending:s.pending,
    pendingHistoryDigest:s.pendingHistoryDigest,events:s.events,claims:s.claims,processedDigest:s.processedDigest});
const frame=(s:State)=>({tick:s.tick,hash:s.hash,worldAndExtension:hash([s.world,s.extension]),pending:s.pending.digest,
    pendingHistory:s.pendingHistoryDigest,processed:s.processedDigest,actor:s.actor,host:s.host,owner:s.hostOwner,roster:s.roster,
    entered:s.events,claimed:s.claims,task:s.taskClass,child:s.childClass,childStatus:s.childStatus,
    actualOrderWitnesses:s.witnesses,actorLimbo:s.actorLimbo,actorInWorld:s.actorInWorld});
const compareFrame=(s:Scenario,expected:Map<number,ReturnType<typeof frame>>)=>{
    const r=s.read();expect(frame(r),"ordinary live/cold frame "+r.tick).toEqual(expected.get(r.tick));
};
const controls=(cp:Checkpoint)=>expect(cp.actual.graph.filter(r=>!r.registered),"before/after ordinary controls have no unsupported roots").toEqual([]);

/** Observe the actual first child and ordinary retained foot state. The
 * fixture holds these live references only in test-local variables; it never
 * edits the move trait, parent/child, queue, provenance or clock. */
function retainedEasyHandoff(s:Scenario,route:string){
    const parent:any=s.actor.unitOrderTrait.getCurrentTask(),child=parent?.children?.[0],desc=parent?.getDeterministicState(),inside=desc?.children?.[0];
    const motion=s.actor.moveTrait.captureState(),velocity=motion.velocity as {x:number;y:number;z:number},foot=motion.locomotorState as any;
    const locomotor=Object.getOwnPropertyDescriptor(s.actor.moveTrait,"locomotor")?.value;
    const origin=desc?.origin as EasyNeutralGarrisonOrigin;
    expect(parent?.constructor?.name).toBe("GarrisonBuildingTask");expect(child?.constructor?.name).toBe("MoveInsideTask");
    expect(parent.status).toBe(TaskStatus.Running);expect(child.status).toBe(TaskStatus.NotStarted);
    expect(parent.hasEasyNeutralGarrisonOrigin()).toBe(true);expect(s.actor.unitOrderTrait.isIsolatedTask(parent)).toBe(true);
    expect(desc.type).toBe(typedPair("easy-neutral")[0]);expect(inside.type).toBe(typedPair("easy-neutral")[1]);
    expect(origin.creationTick).toBeLessThan(origin.startedTick);expect(s.game.currentTick).toBe(origin.startedTick+1);
    expect(motion.moveState).toBe(MoveState.ReachedNextWaypoint);expect(motion.collisionState).toBe(CollisionState.Resolved);
    expect(motion.locomotorKind).toBe("foot");expect(locomotor?.constructor).toBe(FootLocomotor);
    expect(motion.lastMoveResult).toBe(MoveResult.Cancel);expect(motion.lastVelocity).toBeUndefined();expect(motion.lastTargetOffset).toBeUndefined();
    expect(motion.currentWaypoint).toBeNull();expect(motion.reservedPathNodes).toEqual([]);
    expect(motion.pathIdentity).toEqual({reservationLayers:[],waypointLayer:null,waypointReservationIndex:-1});
    expect(Number.isFinite(velocity.x)&&velocity.y===0&&Number.isFinite(velocity.z)&&(velocity.x!==0||velocity.z!==0)).toBe(true);
    expect(Object.keys(foot).sort()).toEqual(["currentMoveDirection","distanceToWaypoint","endPauseFrames"]);
    for(const v of [foot.currentMoveDirection,foot.distanceToWaypoint])expect(Number.isFinite(v.x)&&Number.isFinite(v.y)).toBe(true);
    expect([0,1]).toContain(foot.endPauseFrames);
    // No qualification by the old shared shape, by missing/changed origin,
    // or by altered/non-Easy child descriptors. Rejection-only copies, not
    // fabricated tasks or live motion state, and no fake positive.
    expect(supportedExplicitInsidePath(inside,s.actor,s.host,inside.type,false)).toBe(false);
    expect(supportedEasyNeutralGarrisonInside(inside,s.actor,s.host,s.game,origin)).toBe(true);
    for(const bad of [undefined,{...origin,creationTick:origin.startedTick},{...origin,startedTick:origin.startedTick-1},
        {...origin,actor:origin.host},{...origin,host:origin.actor},{...origin,actorOwner:origin.neutralOwner}])
        expect(supportedEasyNeutralGarrisonInside(inside,s.actor,s.host,s.game,bad)).toBe(false);
    for(const bad of [{...inside,type:typedPair("human-neutral")[1]},{...inside,status:TaskStatus.Running},
        {...inside,preventOpportunityFire:true},{...inside,targetOffset:{x:0,y:0}},{...inside,path:[inside.targetTile],pathOnBridge:[false]}])
        expect(supportedEasyNeutralGarrisonInside(bad,s.actor,s.host,s.game,origin)).toBe(false);
    return {route,tick:s.game.currentTick,parent,child,locomotor,motion};
}
function observeNaturalHandoffStart(s:Scenario,prior:ReturnType<typeof retainedEasyHandoff>){
    const parent:any=s.actor.unitOrderTrait.getCurrentTask(),child=parent?.children?.[0],motion=s.actor.moveTrait.captureState();
    expect(s.game.currentTick).toBe(prior.tick+1);expect(parent).toBe(prior.parent);expect(child).toBe(prior.child);
    expect(child.status).toBe(TaskStatus.Running);expect(Object.getOwnPropertyDescriptor(s.actor.moveTrait,"locomotor")?.value).toBe(prior.locomotor);
    expect(motion.locomotorKind).toBe("foot");expect(motion.lastMoveResult).toBeUndefined();
    expect(motion.lastTargetOffset).toBeUndefined();expect(motion.lastVelocity).toBeUndefined();
    console.log("AUTHORED_GARRISON_EASY_RETAINED_START "+JSON.stringify({route:prior.route,first:prior.tick,next:s.game.currentTick,
        sameParent:true,sameChild:true,sameFootLocomotor:true,before:prior.motion,after:motion}));
}

function qualify(mode:GarrisonCase){
    const live=fixture(mode);const states:{label:string;cp:Checkpoint;active:boolean}[]=[],expected=new Map<number,ReturnType<typeof frame>>();
    try{
        if(mode==="easy-neutral"){
            // Exactly one fixed authored world; no rerolls, synthetic queue
            // operands or mission methods. Observe original actual pending
            // Select/Occupy just before the normal ordinary turn executes it.
            let found=false;for(let t=0;t<AI_SEARCH_LIMIT&&!found;t++){
                if(live.realPendingOccupy()){found=true;break;}
                live.step();
            }
            check(found,"no actual autonomous Easy neutral host Occupy within bound; fixture HOLD, not product failure");
            check(live.ready()&&!live.active(),"actual pending before-frontier visible legal empty neutral host");
        }else{
            // Ordinary non-campaign Solo resume requires a positive tick.
            // Take a real normal turn before the before-input checkpoint.
            for(let t=0;t<100&&(live.game.currentTick===0||!live.ready());t++)live.step();
            check(live.game.currentTick>0&&live.ready()&&!live.active()&&live.actor.unitOrderTrait.getTasks().length===0,"human actual positive-tick pre-input ordinary world");
        }
        const before=live.save();controls(before);states.push({label:"before",cp:before,active:false});expected.set(before.actual.tick,frame(before.actual));
        if(mode!=="easy-neutral")live.begin(); // actual one local normal command, not injected ActionRecord
        let first:Checkpoint|undefined,mid:Checkpoint|undefined,late:Checkpoint|undefined,after:Checkpoint|undefined;
        let liveRetained:ReturnType<typeof retainedEasyHandoff>|undefined;
        const boundIntermediate:{cp:Checkpoint;kind:string;tick:number;detail:string}[]=[];
        const start=live.game.currentTick;
        while(live.game.currentTick<start+ENTRY_LIMIT){
            live.step();const r=live.read();expected.set(r.tick,frame(r));
            if(liveRetained){observeNaturalHandoffStart(live,liveRetained);liveRetained=undefined;}
            if(mode==="easy-neutral"&&[907,1026,1027,1146].includes(r.tick)){
                const intermediate=live.admittedIntermediate();
                check(intermediate,"actual observed prior admitted/pending intermediate required at "+r.tick);
                check(r.pendingCount===([1026,1146].includes(r.tick)?2:0),"actual observed intermediate queue count");
                boundIntermediate.push({cp:live.save(),...intermediate});
            }
            if(live.active()){
                const p=live.actor.unitOrderTrait.getCurrentTask(),c=p?.children?.[0];
                if(!first){
                    // Ordinary cancellation of a previous order can leave
                    // the naturally created concrete task NotStarted on the
                    // admission turn. Do not snapshot this intermediate.
                    if(mode==="easy-neutral"&&p?.status===TaskStatus.NotStarted&&p.children.length===0){
                        check(p.target===live.host,"actual notstarted garrison target retained");
                    }else{
                        live.assertActive(true);
                        if(mode==="easy-neutral")liveRetained=retainedEasyHandoff(live,"live");
                        first=live.save();
                    }
                }else if(!mid&&r.tick>=first.actual.tick+3&&c?.status===TaskStatus.Running){
                    live.assertActive(false);mid=live.save();
                }else if(mid&&!late&&c?.status===TaskStatus.Running&&live.game.map.tileOccupation.isTileOccupiedBy(live.actor.tile,live.host)){
                    // Optional actual later in-foundation approach, never
                    // force a pose or require a particular clock.
                    live.assertActive(false);late=live.save();
                }
            }
            if(!live.actor.isSpawned&&live.host.garrisonTrait.getOccupantsInEntryOrder().includes(live.actor)){
                live.assertEntered();after=live.save();controls(after);break;
            }
        }
        check(first&&mid&&after,"actual first/mid/entered frontier missing; fixture HOLD, no fabricated row");
        check(first.actual.tick<mid.actual.tick&&mid.actual.tick<after.actual.tick&&
            (mode==="easy-neutral"?live.witnesses.length>=1&&live.witnesses.length<=4:live.witnesses.length===1),
            "real actual command(s) and ordered active/settled frontiers");
        states.push({label:"active-first",cp:first,active:true},{label:"active-mid",cp:mid,active:true});
        if(late&&late.actual.tick>mid.actual.tick&&late.actual.tick<after.actual.tick)states.push({label:"active-late-ordinary",cp:late,active:true});
        states.push({label:"after-complete",cp:after,active:false});
        const settledTick=after.actual.tick,finalTick=settledTick+TAIL;
        while(live.game.currentTick<finalTick){live.step();const r=live.read();expected.set(r.tick,frame(r));}
        const end=live.assertEntered();expect(end.tick).toBe(finalTick);
        // Merely finding the nested fallback doesn't mean it was actually
        // thrown: registry processes parent before children, no synthetic
        // child-only state injection to manufacture a second failure.
        expect(getTaskStateFactory("unclassified-task")).toBeUndefined();
        expect(getTaskStateFactory("unclassified-move-subclass")).toBeUndefined();
        // Same actual prior observed frontier ticks and final normal behavior,
        // not injected clocks. If they drift, hold rather than retarget.
        const expectedTicks=mode==="easy-neutral"?[906,914,917,1173,1181]:[46,47,50,178,189];
        expect(states.map(s=>s.cp.actual.tick)).toEqual(expectedTicks);
        expect(end.hash).toBe(mode==="human-own"?4103767655:mode==="human-neutral"?2344515210:47067249);
        expect(live.witnesses.map(w=>w.tick)).toEqual(mode==="easy-neutral"?[906,1026,1146]:[46]);
        if(mode==="easy-neutral")expect(live.witnesses.map(w=>w.admission)).toEqual(["actual-concrete-task","actual-concrete-task","same-task-retained"]);
        const observations:any[]=[];
        for(const {label,cp} of states){
            const r=cp.actual,independent=fixture(mode,cp.decoded,true);
            try{
                independent.resumeFrontier();expect(actualCore(independent.read())).toEqual(actualCore(r));
                expect(frame(independent.read())).toEqual(frame(r));expect(independent.restoreCalls).toEqual({world:0,extension:0});
                if(label==="before"&&mode!=="easy-neutral")independent.begin(); // identical legitimate author input at agreed frontier
                let retained=mode==="easy-neutral"&&label==="active-first"?retainedEasyHandoff(independent,"history-only"):undefined;
                while(independent.game.currentTick<finalTick){independent.step();if(retained){observeNaturalHandoffStart(independent,retained);retained=undefined;}compareFrame(independent,expected);}
                expect(canonicalNoWrite(independent.assertEntered())).toEqual(canonicalNoWrite(end));
            }finally{independent.dispose();}
            const cold=fixture(mode,cp.decoded);
            try{
                cold.resumeFrontier();expect(cold.restoreCalls).toEqual({world:1,extension:1});
                check(cold.preWorld,"actual strict world restorer invoked");
                expect(actualCore(cold.preWorld)).toEqual(actualCore(r));expect(frame(cold.read())).toEqual(frame(r));
                if(label==="before"&&mode!=="easy-neutral")cold.begin();
                let retained=mode==="easy-neutral"&&label==="active-first"?retainedEasyHandoff(cold,"strict-cold"):undefined;
                while(cold.game.currentTick<finalTick){cold.step();if(retained){observeNaturalHandoffStart(cold,retained);retained=undefined;}compareFrame(cold,expected);}
                expect(canonicalNoWrite(cold.assertEntered())).toEqual(canonicalNoWrite(end));
                observations.push({label,tick:r.tick,actor:r.actor,actorOwner:r.actorOwner,host:r.host,hostOwner:r.hostOwner,capacity:r.capacity,
                    pendingCount:r.pendingCount,actualPendingOperands:r.pending.ordered,rootDescriptor:r.rootDescriptor,observedTaskClock:r.observedTaskClock,
                    taskClass:r.taskClass,childClass:r.childClass,taskRows:r.graph.filter(g=>g.actor===r.actor),historyOnlyEqual:true,
                    strictResult:"two actual strict envelope callbacks; equality",actualError:null,
                    independentHistoryContinuationTo:finalTick,strictContinuationTo:finalTick});
            }finally{cold.dispose();}
        }
        if(mode==="human-neutral"){
            negativePrewrite(mode,mid,after,first,before);
            verifyEarlyOfferedDescriptorGuards(mid);
            verifyActualViewer(mode,mid);
        }
        if(mode==="easy-neutral"){
            expect(boundIntermediate.map(v=>v.tick)).toEqual([907,1026,1027,1146]);
            for(const held of boundIntermediate)verifyActualEasyHeld(held);
            negativePrewrite(mode,mid,after,first,before);
            verifyEarlyEasyDescriptorGuards(mid);
            verifyRetainedEasyCancellationNegative(first);
            verifyExclusiveEasyRawOffers(first);
            verifyActualViewer(mode,first);
            verifyActualViewer(mode,mid);
        }
        // Print only compact authored observations, not any actual owner
        // data/payload. Whole-state comparisons occur internally above.
        console.log("AUTHORED_ORDINARY_GARRISON_APPROACH "+JSON.stringify({mode,first:first.actual.tick,mid:mid.actual.tick,settled:settledTick,final:finalTick,
            actualRealOrder:live.witnesses[0],actualRealOrders:live.witnesses,actualEvents:end.events,actualClaims:end.claims,roster:end.roster,hostOwner:end.hostOwner,
            actorOwner:end.actorOwner,actualFinalHash:end.hash,actualSavedRowsByPhase:observations,actualNaturalPendingHolds:live.naturalPendingHolds,authoredInputSeed:0,authoredInputTimestamp:1}));
    }finally{live.dispose();}
}
type Mutation=(r:Replay,x:any)=>void;
const rejectedError=(e:unknown)=>{const message=e instanceof Error?e.message:String(e);expect(message).not.toContain("Garrison fixture HOLD");expect(message).toMatch(/invalid|missing|cannot restore|unsupported|duplicate/i);return message;};
function replayCopy(cp:Checkpoint):Replay{const r=new Replay();r.unserialize(cp.decoded.serialize());return r;}
function checkpointParts(r:Replay,cp:Checkpoint){
    const w=r.worldState as any,e=r.extensionState as any,a=w.objects.find((o:any)=>o.id===cp.actual.actor),h=w.objects.find((o:any)=>o.id===cp.actual.host),
        order=a.traits.find((t:any)=>Array.isArray(t.state?.tasks)&&Array.isArray(t.state?.orders)),p=order.state.tasks[0],c=p.children[0],
        roster=h.traits.find((t:any)=>Array.isArray(t.state?.occupantObjectIds)),move=e.moveStates.find((m:any)=>m.objectId===a.id),
        owner=w.players.find((p:any)=>p.index===a.ownerIndex),other=w.players.find((p:any)=>p.index!==a.ownerIndex&&p.index!==h.ownerIndex);
    check(a&&h&&order&&p&&c&&roster&&move&&owner&&other,"actual candidate-negative source rows");
    return {w,e,a,h,order,p,c,roster,move,owner,other};
}
/** Mutate only rejection copies of the actual binary first-frontier
 * envelopes. Paired cold preflight (and both direct strict APIs separately)
 * must reject even a plausible normalized/other finite state before write. */
function verifyRetainedEasyCancellationNegative(cp:Checkpoint){
    const make=()=>{
        const replay=replayCopy(cp),x=checkpointParts(replay,cp);
        const world=x.a.traits.find((t:any)=>t.key==="MoveTrait")?.state,extension=x.move.state;
        check(world&&extension,"actual retained movement twin rows");
        expect(world).toEqual(extension);expect(world.moveState).toBe(MoveState.ReachedNextWaypoint);
        expect(world.locomotorKind).toBe("foot");expect(world.lastMoveResult).toBe(MoveResult.Cancel);
        return {replay,x,world,extension};
    };
    const normalize=(m:any)=>{m.moveState=MoveState.Idle;m.locomotorKind=null;delete m.locomotorState;delete m.lastMoveResult;m.velocity={x:0,y:0,z:0};};
    const cases:[string,"world"|"extension"|"both",(m:any)=>void][]=[
        ["reset retained movement to idle", "both",normalize],
        ["wrong prior cancellation result","world",m=>{m.lastMoveResult=MoveResult.Success;}],
        ["wrong residual motion phase","extension",m=>{m.moveState=MoveState.PlanMove;}],
        ["changed finite current velocity","extension",m=>{m.velocity.x+=1;}],
        ["invented optional last velocity","extension",m=>{m.lastVelocity={x:1,y:0,z:0};}],
        ["invented optional target offset","world",m=>{m.lastTargetOffset={x:0,y:0};}],
        ["changed exact retained foot phase","both",m=>{m.locomotorState.endPauseFrames=m.locomotorState.endPauseFrames===0?1:0;}],
        ["nonempty retained waypoint","world",m=>{m.currentWaypoint={rx:0,ry:0,onBridge:false};}]
    ];
    const outcomes:any[]=[];
    for(const [label,where,mutate] of cases){
        const {replay,world,extension}=make();if(where!=="extension")mutate(world);if(where!=="world")mutate(extension);
        const cold=fixture("easy-neutral",replay);
        try{
            let message:string|undefined;try{cold.resumeFrontier();}catch(e){message=rejectedError(e);}
            expect(message,label).toBeDefined();expect(cold.restoreCalls).toEqual({world:0,extension:0});
            expect(canonicalNoWrite(cold.read())).toEqual(canonicalNoWrite(cp.actual));
            outcomes.push({label,where,actualError:message,preCallbacks:0,tick:cold.game.currentTick});
        }finally{cold.dispose();}
    }
    const direct=fixture("easy-neutral",cp.decoded,true);
    try{
        direct.resumeFrontier();const expected=canonicalNoWrite(direct.read());expect(expected).toEqual(canonicalNoWrite(cp.actual));
        for(const [label,where,mutate] of cases){
            const {replay,world,extension}=make();
            if(where!=="extension"){
                mutate(world);let message:string|undefined;try{direct.restoreDirectWorld(replay.worldState);}catch(e){message=rejectedError(e);}
                expect(message,label).toBeDefined();expect(canonicalNoWrite(direct.read())).toEqual(expected);outcomes.push({label,envelope:"direct-world",actualError:message,noWrite:true,tick:direct.game.currentTick});
            }
            if(where!=="world"){
                mutate(extension);let message:string|undefined;try{direct.restoreDirectExtension(replay.extensionState);}catch(e){message=rejectedError(e);}
                expect(message,label).toBeDefined();expect(canonicalNoWrite(direct.read())).toEqual(expected);outcomes.push({label,envelope:"direct-extension",actualError:message,noWrite:true,tick:direct.game.currentTick});
            }
        }
    }finally{direct.dispose();}
    console.log("AUTHORED_GARRISON_EASY_RETAINED_NEGATIVE "+JSON.stringify({tick:cp.actual.tick,outcomes}));
}
/** Different qualified roles have disjoint actual lobby/history proofs.
 * Never manufacture a joint live Easy/human/paid task. Use only malformed
 * competing raw marker strings in a rejection copy of the genuine first
 * Easy checkpoint, with fresh unmodified worlds and early callback receipts. */
function verifyExclusiveEasyRawOffers(cp:Checkpoint){
    const humanType=typedPair("human-neutral")[0],paidType=ORDINARY_PAID_ORE_GATHER_TASK;
    const easyCompeting="Cannot restore competing ordinary Easy neutral garrison and another ordinary persistence checkpoint kind";
    const oldCompeting="Cannot restore competing ordinary neutral garrison and initial paid ore gather checkpoint kinds";
    const cases=[{label:"Easy and human raw offer",foreign:[humanType],human:true,paid:false,error:easyCompeting},
        {label:"Easy and paid raw offer",foreign:[paidType],human:false,paid:true,error:easyCompeting},
        {label:"three competing raw kinds",foreign:[humanType,paidType],human:true,paid:true,error:oldCompeting}];
    const outcomes:any[]=[];
    const offered=(entry:typeof cases[number])=>{
        const r=replayCopy(cp),parts=checkpointParts(r,cp);
        expect(r.actionRecords).toEqual([]);expect(offersEasyNeutralGarrison(r.worldState,true)).toBe(true);
        expect(offersPlayerNeutralGarrison(r.worldState,true)).toBe(false);expect(offersOrdinaryPaidOreGather(r.worldState,true)).toBe(false);
        // Rejection-only type strings in a known raw task-bearing field.
        // They have no actor, binding, origin, queue or executable Task.
        for(const type of entry.foreign)parts.p.children.push({type,children:[]});
        expect(offersEasyNeutralGarrison(r.worldState,true)).toBe(true);
        expect(offersPlayerNeutralGarrison(r.worldState,true)).toBe(entry.human);
        expect(offersOrdinaryPaidOreGather(r.worldState,true)).toBe(entry.paid);
        return r;
    };
    const fresh=fixture("easy-neutral");
    try{
        const before=canonicalNoWrite(fresh.read());expect(before.tick).toBe(0);
        expect(offersEasyNeutralGarrison(before.world,true)).toBe(false);
        expect(offersPlayerNeutralGarrison(before.world,true)).toBe(false);expect(offersOrdinaryPaidOreGather(before.world,true)).toBe(false);
        for(const entry of cases){
            const bad=offered(entry);let error:string|undefined;try{fresh.restoreDirectWorld(bad.worldState);}catch(e){error=rejectedError(e);}
            expect(error,entry.label).toBe(entry.error);expect(fresh.restoreCalls).toEqual({world:0,extension:0});
            expect(canonicalNoWrite(fresh.read())).toEqual(before);
            outcomes.push({label:entry.label,route:"direct-fresh",tick:0,error,preCallbacks:0,noWrite:true});
        }
    }finally{fresh.dispose();}
    for(const viewer of [false,true])for(const entry of cases){
        const bad=offered(entry);let early:any,error:string|undefined;
        let unexpected:Scenario|undefined;
        try{
            try{unexpected=fixture("easy-neutral",bad,false,r=>early=r,viewer,false,true);}catch(e){error=rejectedError(e);}
            expect(error,entry.label).toBe(entry.error);expect(unexpected).toBeUndefined();
            check(early,"actual competing Easy raw offer rejected before catch-up");
            expect(early.before.tick).toBe(0);expect(early.calls).toEqual({world:0,extension:0});
            expect(canonicalNoWrite(early.after)).toEqual(canonicalNoWrite(early.before));
            outcomes.push({label:entry.label,route:viewer?"viewer":"solo",tick:0,error,preCallbacks:0,noWrite:true});
        }finally{unexpected?.dispose();}
    }
    console.log("AUTHORED_GARRISON_EASY_EXCLUSIVE_RAW_NEGATIVE "+JSON.stringify({actualSourceFrontier:cp.actual.tick,outcomes}));
}
function negativePrewrite(mode:GarrisonCase,cp:Checkpoint,settled:Checkpoint,first:Checkpoint,before:Checkpoint){
    const roles=typedPair(mode);
    const opposite=typedPair(mode==="easy-neutral"?"human-neutral":"easy-neutral");
    let unsafeInvocations=0;
    const mutations:[string,Mutation][]=[
        ["NaN-only world currentWaypointIndex rather than actual null",(_r,x)=>{
            expect(x.order.state.currentWaypointIndex).toBeNull();x.order.state.currentWaypointIndex=NaN;
        }],
        ["NaN world currentWaypointIndex plus unrelated credits",(_r,x)=>{
            expect(x.order.state.currentWaypointIndex).toBeNull();x.order.state.currentWaypointIndex=NaN;x.other.credits+=73;
        }],
        ["snapshot toJSON data hook",(_r,x)=>{
            Object.defineProperty(x.order.state,"toJSON",{value:()=>{unsafeInvocations++;return {};},enumerable:true});
        }],
        ["snapshot accessor instead of actual null",(_r,x)=>{
            Object.defineProperty(x.order.state,"currentWaypointIndex",{get:()=>{unsafeInvocations++;return null;},enumerable:true,configurable:true});
        }],
        ["snapshot extra undefined field",(_r,x)=>{x.order.state.extraInvalid=undefined;}],
        ["snapshot function value",(_r,x)=>{x.order.state.extraInvalid=()=>{unsafeInvocations++;};}],
        ["snapshot cycle",(_r,x)=>{x.order.state.extraInvalid=x.order.state;}],
        ["missing world",r=>{r.worldState=undefined;}],
        ["missing extension",r=>{r.extensionState=undefined;}],
        ["world bad version",(_r,x)=>{x.w.version=99;}],
        ["extension bad version + changed unrelated credits",(_r,x)=>{x.e.version=99;x.other.credits+=73;}],
        ["owner capture count",(_r,x)=>{x.owner.buildingsCaptured+=1;}],
        ["owner defeated",(_r,x)=>{x.owner.defeated=true;}],
        ["changed host owner",(_r,x)=>{x.h.ownerIndex=x.a.ownerIndex;}],
        ["changed actor owner",(_r,x)=>{x.a.ownerIndex=x.h.ownerIndex;}],
        ["occupied host",(_r,x)=>{x.roster.state.occupantObjectIds=[x.a.id];}],
        ["false temporary occupation",(_r,x)=>{x.roster.state.temporaryOccupation=true;x.roster.state.trueOwnerPlayerIndex=x.h.ownerIndex;}],
        ["displaced actor position",(_r,x)=>{x.a.position.rx+=1;}],
        ["displaced host foundation cell",(_r,x)=>{x.h.position.ry+=1;}],
        ["removed root",(_r,x)=>{x.order.state.tasks=[];}],
        ["duplicate root",(_r,x)=>{x.order.state.tasks.push(clone(x.p));}],
        ["malformed nonarray task root",(_r,x)=>{x.order.state.tasks=clone(x.p);}],
        ["malformed nonarray children",(_r,x)=>{x.p.children=clone(x.c);}],
        ["standalone child",(_r,x)=>{x.order.state.tasks=[x.c];}],
        ["removed child",(_r,x)=>{x.p.children=[];}],
        ["duplicate children",(_r,x)=>{x.p.children.push(clone(x.c));}],
        ["changed role",(_r,x)=>{x.p.type=opposite[0];x.c.type=opposite[1];}],
        ["unknown fallback substitution",(_r,x)=>{x.p.type="unclassified-task";x.c.type="unclassified-move-subclass";}],
        ["changed parent version",(_r,x)=>{x.p.version=99;}],
        ["changed actual origin capacity",(_r,x)=>{x.p.origin.capacity=4;}],
        ["changed actual origin owner",(_r,x)=>{x.p.origin.actorOwner=x.h.ownerIndex;}],
        ["changed actual origin neutral",(_r,x)=>{x.p.origin.neutralOwner=x.a.ownerIndex;}],
        ["changed actual origin admission",(_r,x)=>{x.p.origin.admissionTick+=1;}],
        ["changed actual origin creation",(_r,x)=>{x.p.origin.creationTick+=1;}],
        ["changed actual origin start",(_r,x)=>{x.p.origin.startedTick+=1;}],
        ["wrong actor",(_r,x)=>{x.p.actor=x.h.id;}],
        ["wrong host",(_r,x)=>{x.p.host=x.a.id;}],
        ["changed child path",(_r,x)=>{x.c.targetTile.rx+=1;}],
        ["queued duplicate Occupy order",(_r,x)=>{x.order.state.orders.push({version:1,orderType:OrderType.Occupy,queued:true,target:{objectId:x.h.id,rx:x.h.position.rx,ry:x.h.position.ry,bridgeMode:0}});}],
        ["duplicate move row",(_r,x)=>{x.e.moveStates.push(clone(x.move));}],
        ["missing actor move row",(_r,x)=>{x.e.moveStates=x.e.moveStates.filter((m:any)=>m!==x.move);}],
        ["attached marker",(_r,x)=>{x.a.attachedTraits??=[];x.a.attachedTraits.push({key:"rejection-only-invalid-attached",context:{},state:{tasks:[clone(x.p)]}});}],
        ["malformed attached trait collection",(_r,x)=>{x.a.attachedTraits={key:"rejection-only-invalid-attached",context:{},state:{tasks:[clone(x.p)]}};}],
        ["malformed trait state wrapper",(_r,x)=>{x.order.state={wrapper:[{tasks:[clone(x.p)]}]};}],
        ["nested opportunity marker",(_r,x)=>{const attack=x.a.traits.find((t:any)=>t.key==="AttackTrait");check(attack,"actual attack trait source");attack.state.opportunity=clone(x.p);}],
        ["limbo orphan marker",(_r,x)=>{
            const actualLimbo=clone(settled.actual.world.limboObjects.find(o=>o.id===x.a.id));check(actualLimbo,"actual settled limbo row");
            x.w.objects=x.w.objects.filter((o:any)=>o!==x.a);
            const order=actualLimbo.traits.find((t:any)=>Array.isArray(t.state?.tasks));check(order,"actual settled order trait");
            (order.state as any).tasks=[clone(x.p)];x.w.limboObjects.push(actualLimbo);
        }],
        ["child unknown",(_r,x)=>{x.c.type="unclassified-move-subclass";}]
    ];
    if(mode==="easy-neutral")mutations.push(
        ["changed actual Easy mission origin",(_r,x)=>{x.p.origin.mission="rejection-only-other";}],
        ["changed actual Easy lobby slot",(_r,x)=>{x.p.origin.lobbySlot+=1;}],
        ["changed actual Easy emission tick",(_r,x)=>{x.p.origin.emittedTick+=1;}]);
    // Rejection-only edits to actual serialized human command operands, not
    // a synthetic positive or any manufactured AI action.
    if(mode==="human-neutral")mutations.push(
        ["bad recorded canonical human owner",r=>{r.actionRecords[0].playerId=cp.actual.hostOwner;}],
        ["bad recorded operand length",r=>{r.actionRecords[0].data=r.actionRecords[0].data.slice(0,3);}],
        ["record at frontier",r=>{r.actionRecords[1].tick=r.finishedTick;}]
    );
    const outcomes:any[]=[];
    for(const [label,change] of mutations){
        const bad=replayCopy(cp),x=checkpointParts(bad,cp);
        expect(x.p.type).toBe(roles[0]);expect(x.c.type).toBe(roles[1]);
        change(bad,x);
        let early:any,world:Scenario|undefined,message:string|undefined;
        try{
            try{world=fixture(mode,bad,false,r=>early=r);}catch(e){message=rejectedError(e);}
            if(early){
                expect(early.calls).toEqual({world:0,extension:0});
                expect(canonicalNoWrite(early.after)).toEqual(canonicalNoWrite(early.before));
                expect(early.before.tick).toBe(0);
            }else{
                check(world,"actual product constructor or frontier required");
                const initial=world.read();
                try{world.resumeFrontier();}catch(e){message=rejectedError(e);}
                expect(world.restoreCalls).toEqual({world:0,extension:0});
                const now=world.read();
                // Pre-catch-up rejection at tick0 or actual independent
                // canonical frontier before any restorer; no partial state.
                if(now.tick===0)expect(canonicalNoWrite(now)).toEqual(canonicalNoWrite(initial));
                else expect(canonicalNoWrite(now)).toEqual(canonicalNoWrite(cp.actual));
            }
            expect(message,label).toBeDefined();expect(unsafeInvocations).toBe(0);
            outcomes.push({label,message,preCallbacks:0,tick:early?0:world!.game.currentTick});
        }finally{world?.dispose();}
    }
    // Actual direct strict API negatives separately, with authentic same
    // independently replayed mid world/extension, not fabricated task state.
    const direct=fixture(mode,cp.decoded,true);
    try{
        direct.resumeFrontier();
        const expected=canonicalNoWrite(direct.read());
        expect(expected).toEqual(canonicalNoWrite(cp.actual));
        for(const label of ["wrong host owner","missing root","invalid extension version","duplicate move row","NaN-only world","NaN world plus unrelated credits"]){
            const r=replayCopy(cp),x=checkpointParts(r,cp);
            if(label==="wrong host owner")x.h.ownerIndex=x.a.ownerIndex;
            if(label==="missing root")x.order.state.tasks=[];
            if(label==="invalid extension version")x.e.version=99;
            if(label==="duplicate move row")x.e.moveStates.push(clone(x.move));
            if(label==="NaN-only world"||label==="NaN world plus unrelated credits"){
                expect(x.order.state.currentWaypointIndex).toBeNull();x.order.state.currentWaypointIndex=NaN;
                if(label==="NaN world plus unrelated credits")x.other.credits+=73;
            }
            let message:string|undefined;try{
                if(label.includes("extension")||label.includes("move"))direct.restoreDirectExtension(r.extensionState);
                else direct.restoreDirectWorld(r.worldState);
            }catch(e){message=rejectedError(e);}
            expect(message,label).toBeDefined();expect(canonicalNoWrite(direct.read())).toEqual(expected);
            outcomes.push({label:"direct "+label,message,noWrite:true,tick:direct.game.currentTick});
        }
    }finally{direct.dispose();}
    // A malformed wrapped offer on actual pre-admission checkpoint with no
    // real Occupy history must be rejected by constructor before catch-up.
    const earlyBad=replayCopy(before),raw=earlyBad.worldState as any,validMid=checkpointParts(replayCopy(cp),cp),
        body=raw.objects.find((o:any)=>o.id===cp.actual.actor);
    check(body,"actual pre-admission actor row");
    body.traits.push({key:"rejection-only-invalid-wrapper",state:[{wrapper:{opportunity:{children:[clone(validMid.p)]}}}]});
    if(mode==="human-neutral"){
        let earlyReceipt:any;
        let earlyMessage:string|undefined;
        try{
            const impossible=fixture(mode,earlyBad,false,r=>earlyReceipt=r);
            impossible.dispose();
        }catch(e){earlyMessage=rejectedError(e);}
        check(earlyReceipt,"malformed raw offered marker constructor refusal required");
        expect(earlyMessage).toBeDefined();
        expect(earlyReceipt.calls).toEqual({world:0,extension:0});expect(earlyReceipt.before.tick).toBe(0);
        expect(canonicalNoWrite(earlyReceipt.after)).toEqual(canonicalNoWrite(earlyReceipt.before));
        outcomes.push({label:"malformed raw wrapped offer before history",message:earlyMessage,preCallbacks:0,tick:0});
    }else{
        const offered=fixture(mode,earlyBad);
        try{
            let message:string|undefined;try{offered.resumeFrontier();}catch(e){message=rejectedError(e);}
            expect(message).toBeDefined();expect(offered.restoreCalls).toEqual({world:0,extension:0});
            expect(canonicalNoWrite(offered.read())).toEqual(canonicalNoWrite(before.actual));
            outcomes.push({label:"malformed Easy offer before genuine accepted order",message,preCallbacks:0,tick:offered.game.currentTick});
        }finally{offered.dispose();}
    }
    // Actual first currentWaypoint null. NaN alone must NOT compare equal
    // to null: an unrelated changed valid ledger must not mask the defect.
    const firstBad=replayCopy(first),fx=checkpointParts(firstBad,first);
    expect(fx.move.state.currentWaypoint).toBeNull();fx.move.state.currentWaypoint=NaN;
    const firstSentinel=replayCopy(first),sx=checkpointParts(firstSentinel,first);
    expect(sx.move.state.currentWaypoint).toBeNull();sx.move.state.currentWaypoint=NaN;sx.other.credits+=73;
    for(const [label,bad] of [["NaN-only extension currentWaypoint null",firstBad],
        ["NaN extension currentWaypoint null plus unrelated credits",firstSentinel]] as const){
        // The offered raw descriptor guard now rejects these intentionally
        // nonfinite values in the actual constructor, before catch-up.
        let early:any,message:string|undefined,firstCold:Scenario|undefined;
        try{
            try{firstCold=fixture(mode,bad,false,r=>early=r);}catch(e){message=rejectedError(e);}
            check(early,"actual early nonfinite extension descriptor refusal required");
            expect(firstCold,label).toBeUndefined();
            expect(message,label).toBe("Invalid player neutral garrison nonfinite snapshot number");
            expect(early.calls).toEqual({world:0,extension:0});expect(early.before.tick).toBe(0);
            expect(canonicalNoWrite(early.after)).toEqual(canonicalNoWrite(early.before));
            expect(unsafeInvocations,label).toBe(0);
            outcomes.push({label,message,preCallbacks:0,tick:0,unsafeInvocations});
        }finally{firstCold?.dispose();}
    }
    const firstDirect=fixture(mode,first.decoded,true);
    try{
        firstDirect.resumeFrontier();
        const expected=canonicalNoWrite(firstDirect.read());
        let message:string|undefined;try{firstDirect.restoreDirectExtension(firstBad.extensionState);}catch(e){message=rejectedError(e);}
        expect(message).toBeDefined();expect(canonicalNoWrite(firstDirect.read())).toEqual(expected);
        outcomes.push({label:"direct NaN-only extension currentWaypoint null",message,noWrite:true,tick:firstDirect.game.currentTick});
    }finally{firstDirect.dispose();}
    console.log("AUTHORED_GARRISON_CANDIDATE_NEGATIVE_ONLY "+JSON.stringify({mode,outcomes,unsafeInvocations}));
}
function verifyEarlyOfferedDescriptorGuards(cp:Checkpoint){
    // All invalid values are mutation of a real binary-decoded, genuine
    // human-neutral checkpoint, never positive task or action fabrication.
    let unsafeCalls=0;
    const mutate:[string,(r:Replay)=>void][]=[
        ["nested pendingSoloCampaignSelections getter",r=>{
            Object.defineProperty(r.extensionState,"pendingSoloCampaignSelections",{enumerable:true,configurable:true,get(){
                unsafeCalls++;return undefined;
            }});
        }],
        ["offered world version getter",r=>{
            const w=r.worldState as any,version=w.version;
            Object.defineProperty(w,"version",{enumerable:true,configurable:true,get(){unsafeCalls++;return version;}});
        }],
        ["record tick getter",r=>{
            const record=r.actionRecords[0],tick=record.tick;
            Object.defineProperty(record,"tick",{enumerable:true,configurable:true,get(){unsafeCalls++;return tick;}});
        }],
        ["record data getter",r=>{
            const record=r.actionRecords[0],data=record.data;
            Object.defineProperty(record,"data",{enumerable:true,configurable:true,get(){unsafeCalls++;return data;}});
        }],
        ["record toJSON",r=>{
            Object.defineProperty(r.actionRecords[0],"toJSON",{enumerable:true,configurable:true,value:()=>{unsafeCalls++;return {};}});
        }],
        ["own typed-array length getter",r=>{
            const data=r.actionRecords[0].data,n=data.length;
            Object.defineProperty(data,"length",{enumerable:true,configurable:true,get(){unsafeCalls++;return n;}});
        }],
        ["history array record getter",r=>{
            const record=r.actionRecords[0];
            Object.defineProperty(r.actionRecords,"0",{enumerable:true,configurable:true,get(){unsafeCalls++;return record;}});
        }]
    ];
    const receipts:any[]=[];
    for(const viewer of [false,true])for(const [label,change] of mutate){
        const bad=replayCopy(cp);change(bad);
        let early:any,message:string|undefined;
        try{
            const impossible=fixture("human-neutral",bad,false,r=>early=r,viewer,false,true);
            impossible.dispose();
        }catch(e){message=rejectedError(e);}
        expect(message,label).toBeDefined();check(early,"actual manager rejected offered malformed raw descriptors before catch-up");
        expect(early.calls).toEqual({world:0,extension:0});expect(early.before.tick).toBe(0);
        expect(canonicalNoWrite(early.after)).toEqual(canonicalNoWrite(early.before));
        expect(unsafeCalls,label).toBe(0);
        receipts.push({label,viewer,actualError:message,tick:0,preCallbacks:0,unsafeCalls});
    }
    const direct=fixture("human-neutral",cp.decoded,true);
    try{
        direct.resumeFrontier();const expected=canonicalNoWrite(direct.read());
        const bad=replayCopy(cp);mutate[0][1](bad);let message:string|undefined;
        try{direct.restoreDirectExtension(bad.extensionState);}catch(e){message=rejectedError(e);}
        expect(message).toBeDefined();expect(canonicalNoWrite(direct.read())).toEqual(expected);
        expect(unsafeCalls).toBe(0);receipts.push({label:"direct nested pending getter",actualError:message,tick:cp.actual.tick,noWrite:true,unsafeCalls});
    }finally{direct.dispose();}
    console.log("AUTHORED_GARRISON_OFFERED_DESCRIPTOR_GUARDS "+JSON.stringify({unsafeCalls,receipts}));
}
function verifyEarlyEasyDescriptorGuards(cp:Checkpoint){
    // This is the genuinely autonomous decoded Easy active checkpoint.
    // Its actual history is empty; never fabricate a recorded AI action.
    let unsafeCalls=0;
    const mutate:[string,(r:Replay)=>void][]=[
        ["nested pendingSoloCampaignSelections getter",r=>{
            Object.defineProperty(r.extensionState,"pendingSoloCampaignSelections",{enumerable:true,configurable:true,get(){
                unsafeCalls++;return undefined;
            }});
        }],
        ["offered world version getter",r=>{
            const w=r.worldState as any,version=w.version;
            Object.defineProperty(w,"version",{enumerable:true,configurable:true,get(){unsafeCalls++;return version;}});
        }],
        ["empty history extra accessor",r=>{
            Object.defineProperty(r.actionRecords,"unexpected",{enumerable:true,configurable:true,get(){unsafeCalls++;return undefined;}});
        }],
        ["empty history own toJSON",r=>{
            Object.defineProperty(r.actionRecords,"toJSON",{enumerable:true,configurable:true,value:()=>{unsafeCalls++;return [];}});
        }]
    ];
    const receipts:any[]=[];
    for(const viewer of [false,true])for(const [label,change] of mutate){
        const bad=replayCopy(cp);expect(bad.actionRecords.length).toBe(0);change(bad);
        let early:any,message:string|undefined;
        try{
            const impossible=fixture("easy-neutral",bad,false,r=>early=r,viewer,false,true);
            impossible.dispose();
        }catch(e){message=rejectedError(e);}
        expect(message,label).toBeDefined();check(early,"actual Easy manager rejected offered malformed raw descriptors before catch-up");
        expect(early.calls).toEqual({world:0,extension:0});expect(early.before.tick).toBe(0);
        expect(canonicalNoWrite(early.after)).toEqual(canonicalNoWrite(early.before));
        expect(unsafeCalls,label).toBe(0);
        receipts.push({label,viewer,actualError:message,tick:0,preCallbacks:0,unsafeCalls,recordCount:0});
    }
    const direct=fixture("easy-neutral",cp.decoded,true);
    try{
        direct.resumeFrontier();const expected=canonicalNoWrite(direct.read());
        const bad=replayCopy(cp);mutate[0][1](bad);let message:string|undefined;
        try{direct.restoreDirectExtension(bad.extensionState);}catch(e){message=rejectedError(e);}
        expect(message).toBeDefined();expect(canonicalNoWrite(direct.read())).toEqual(expected);
        expect(unsafeCalls).toBe(0);receipts.push({label:"direct nested pending getter",actualError:message,tick:cp.actual.tick,noWrite:true,unsafeCalls,recordCount:0});
    }finally{direct.dispose();}
    console.log("AUTHORED_GARRISON_EASY_OFFERED_DESCRIPTOR_GUARDS "+JSON.stringify({unsafeCalls,receipts}));
}
function verifyActualEasyHeld(held:{cp:Checkpoint;kind:string;tick:number;detail:string}){
    // Valid actual saved intermediate, not a corrupted fake. Original genuine
    // accepted provenance would disappear or be displaced by strict restore.
    const history=fixture("easy-neutral",held.cp.decoded,true);
    try{
        history.resumeFrontier();const expected=canonicalNoWrite(history.read());
        expect(expected).toEqual(canonicalNoWrite(held.cp.actual));
        for(const envelope of ["world","extension"] as const){
            let message:string|undefined;try{
                if(envelope==="world")history.restoreDirectWorld(held.cp.decoded.worldState);
                else history.restoreDirectExtension(held.cp.decoded.extensionState);
            }catch(e){message=rejectedError(e);}
            expect(message,"direct held Easy "+envelope).toBeDefined();
            expect(canonicalNoWrite(history.read())).toEqual(expected);
            console.log("AUTHORED_GARRISON_EASY_DIRECT_HELD "+JSON.stringify({kind:held.kind,tick:held.tick,envelope,actualError:message,noWrite:true}));
        }
    }finally{history.dispose();}
    const cold=fixture("easy-neutral",held.cp.decoded);
    try{
        let message:string|undefined;try{cold.resumeFrontier();}catch(e){message=rejectedError(e);}
        expect(message).toBeDefined();expect(cold.restoreCalls).toEqual({world:0,extension:0});
        expect(canonicalNoWrite(cold.read())).toEqual(canonicalNoWrite(held.cp.actual));
        console.log("AUTHORED_GARRISON_EASY_BOUND_OR_PENDING_HELD "+JSON.stringify({kind:held.kind,tick:held.tick,detail:held.detail,pendingCount:held.cp.actual.pendingCount,actualError:message,preCallbacks:0}));
    }finally{cold.dispose();}
}
function verifyActualViewer(mode:"human-neutral"|"easy-neutral",cp:Checkpoint){
    const viewer=fixture(mode,replayCopy(cp),false,undefined,true);
    try{
        expect(viewer.game.localPlayer).toBeUndefined();
        viewer.resumeFrontier();
        expect(viewer.restoreCalls).toEqual({world:1,extension:1});
        expect(canonicalNoWrite(viewer.read())).toEqual(canonicalNoWrite(cp.actual));
        expect(viewer.read().rootDescriptor).toEqual(cp.actual.rootDescriptor);
    }finally{viewer.dispose();}
    const bad=replayCopy(cp),parts=checkpointParts(bad,cp);
    (bad.extensionState as any).version=99;parts.other.credits+=73;
    const invalid=fixture(mode,bad,false,undefined,true);
    try{
        let message:string|undefined;try{invalid.resumeFrontier();}catch(e){message=rejectedError(e);}
        expect(message).toBeDefined();expect(invalid.restoreCalls).toEqual({world:0,extension:0});
        expect(canonicalNoWrite(invalid.read())).toEqual(canonicalNoWrite(cp.actual));
    }finally{invalid.dispose();}
}
test("actual normal human move replacement admitted-origin intermediate remains strict held",()=>{
    const live=fixture("human-neutral",undefined,false,undefined,false,true);
    try{
        for(let i=0;i<100&&(live.game.currentTick===0||!live.ready());i++)live.step();
        check(live.ready(),"normal authored intermediate control ready");
        if(!live.beginMoveControl()){console.log("AUTHORED_GARRISON_HUMAN_INTERMEDIATE_UNQUALIFIED no actual visible clear authored move cell");return;}
        let moving=false;
        for(let i=0;i<40;i++){
            live.step();
            const p=live.actor.unitOrderTrait.getCurrentTask();
            if(p?.constructor?.name==="MoveTask"&&p.status===TaskStatus.Running&&live.actor.moveTrait.captureState().moveState===3){moving=true;break;}
        }
        if(!moving){console.log("AUTHORED_GARRISON_HUMAN_INTERMEDIATE_UNQUALIFIED no natural running move candidate");return;}
        live.beginReplaceControl();
        live.step();
        const actual=live.humanBoundIntermediate();
        if(!actual){console.log("AUTHORED_GARRISON_HUMAN_INTERMEDIATE_UNQUALIFIED no actual admitted pending/nonisolated shape");return;}
        const cp=live.save();
        const cold=fixture("human-neutral",cp.decoded,false,undefined,false,true);
        try{
            let message:string|undefined;try{cold.resumeFrontier();}catch(e){message=rejectedError(e);}
            expect(message).toBeDefined();expect(cold.restoreCalls).toEqual({world:0,extension:0});
            expect(canonicalNoWrite(cold.read())).toEqual(canonicalNoWrite(cp.actual));
            console.log("AUTHORED_GARRISON_HUMAN_BOUND_INTERMEDIATE "+JSON.stringify({...actual,message,preCallbacks:0}));
        }finally{cold.dispose();}
    }finally{live.dispose();}
},120_000);
for(const mode of ["human-own","human-neutral","easy-neutral"] as const){
    // Slow software-rendered CI completed the Easy world in 130.4s, with all exact rows intact.
    test("ordinary garrison authored actual "+mode+" exact controls and active frontier",()=>qualify(mode),mode==="easy-neutral"?240_000:120_000);
}
