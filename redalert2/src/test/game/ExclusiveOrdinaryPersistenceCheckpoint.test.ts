import {expect,test} from "bun:test";
import {createHash} from "node:crypto";
import {paidHarvestScenario,type PaidHarvestScenarioOptions} from "@/test/helpers/OrdinaryPaidHarvestScenario";
import {Replay} from "@/network/gamestate/Replay";
import {ActionType} from "@/game/action/ActionType";
import {UpdateQueueAction,UpdateType} from "@/game/action/UpdateQueueAction";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {GarrisonBuildingTask} from "@/game/gameobject/task/GarrisonBuildingTask";
import {GatherOreTask} from "@/game/gameobject/task/harvester/GatherOreTask";
import {PLAYER_NEUTRAL_GARRISON_TASK,PLAYER_NEUTRAL_GARRISON_INSIDE_TASK,supportsPlayerNeutralGroundGarrison} from "@/game/gameobject/task/PlayerNeutralGroundGarrisonCheckpoint";
import {ORDINARY_PAID_ORE_GATHER_TASK,ORDINARY_PAID_ORE_GATHER_CHILD} from "@/game/gameobject/task/harvester/OrdinaryPaidOreGatherType";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {offersPlayerNeutralGarrison} from "@/game/state/PlayerNeutralGroundGarrisonPreflight";
import {offersOrdinaryPaidOreGather} from "@/game/state/OrdinaryPaidOreGatherPreflight";

// One ordinary fixed authored real game, not two synthetic task trees. The
// separate single-kind regressions remain the only positive strict codecs.
const expected="Cannot restore competing ordinary neutral garrison and initial paid ore gather checkpoint kinds";
const fixture=(replay?:Replay,options:PaidHarvestScenarioOptions={})=>paidHarvestScenario(replay,"ordinary",-1,{...options,jointNeutralGarrison:true});
type Scenario=ReturnType<typeof fixture>;
const unpack=(wire:string)=>{const replay=new Replay();replay.unserialize(wire);return replay;};
const copy=(replay:Replay)=>unpack(replay.serialize());
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const digest=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const capture=(g:Scenario)=>clone({tick:g.game.currentTick,hash:g.game.getHash(),world:captureWorldState(g.game),extension:captureExtensionState(g.game)});
const root=(actor:any)=>actor?.unitOrderTrait?.getCurrentTask?.();
const noCallbacks={world:0,extension:0};
const readError=(fn:()=>void)=>{try{fn();}catch(e){return e instanceof Error?e.message:String(e);}return null;};
function save(g:Scenario){
    const raw=unpack(g.save());expect(raw.finishedTick).toBe(g.game.currentTick);expect(raw.gameOpts).toEqual(g.game.gameOpts);
    // Existing authored helper leaves header placeholders blank. The new
    // binary header must bind the actual fixed live game's identity, never
    // substitute a different seed or use the saved state as authority.
    raw.gameId=String(g.game.id);raw.gameTimestamp=g.game.startTimestamp;
    const decoded=copy(raw);expect(decoded.gameId).toBe(String(g.game.id));expect(decoded.gameTimestamp).toBe(g.game.startTimestamp);
    expect(decoded.gameOpts).toEqual(g.game.gameOpts);expect(decoded.finishedTick).toBe(g.game.currentTick);expect(decoded.actionRecords).toEqual(raw.actionRecords);
    return decoded;
}
function taskRows(world:any,actor:number){
    const row=world.objects.find((o:any)=>o.id===actor);
    if(!row)throw Error("Joint authored fixture HOLD: live actor has no raw regular object row");
    const traits=row.traits.filter((t:any)=>Array.isArray(t.state?.tasks)&&Array.isArray(t.state?.orders));
    expect(traits).toHaveLength(1);
    return traits[0].state.tasks as any[];
}
function erase(replay:Replay,actor:number,kind:string){
    const roots=taskRows(replay.worldState,actor);
    expect(roots).toHaveLength(1);expect(roots[0].type).toBe(kind);
    roots.splice(0,1); // negative raw copy ONLY; actual live tasks unchanged
}
function assertRealHeaderAndActions(g:Scenario,r:Replay,miner:any,actor:any,host:any,occupyTick:number){
    const [paid,select,order]=r.actionRecords;
    expect(r.actionRecords).toHaveLength(3);
    const owner=g.game.getPlayerNumber(g.local);
    expect(r.actionRecords.map(x=>[x.tick,x.playerId,x.actionType,x.data.byteLength])).toEqual([
        [10,owner,ActionType.UpdateQueue,9],[occupyTick,owner,ActionType.SelectUnits,4],[occupyTick,owner,ActionType.OrderUnits,11],
    ]);
    const paidAction=new UpdateQueueAction(g.game) as any;paidAction.unserialize(paid.data);
    expect(paidAction.queueType).toBe(QueueType.Vehicles);expect(paidAction.updateType).toBe(UpdateType.Add);expect(paidAction.quantity).toBe(1);
    expect(paidAction.item).toBe(g.game.rules.getObject("MINER",ObjectType.Vehicle));expect(Array.from(paidAction.serialize())).toEqual(Array.from(paid.data));
    const sv=new DataView(select.data.buffer,select.data.byteOffset,select.data.byteLength),ov=new DataView(order.data.buffer,order.data.byteOffset,order.data.byteLength);
    expect(sv.getUint32(0,true)).toBe(actor.id);expect(order.data[0]).toBe(OrderType.Occupy);expect(order.data[1]).toBe(4);expect(order.data[6]).toBe(0);
    expect(ov.getUint16(2,true)).toBe(host.tile.rx);expect(ov.getUint16(4,true)).toBe(host.tile.ry);expect(ov.getUint32(7,true)).toBe(host.id);
    expect(g.births).toHaveLength(1);expect(g.births[0].id).toBe(miner.id);expect(g.births[0].value).toBe(125);
    expect(g.births[0].tick).toBeGreaterThan(paid.tick);expect(g.births[0].tick).toBeLessThan(occupyTick);
    expect(g.local.credits).toBe(875);expect(g.local.getLimitedUnitsBuilt("MINER")).toBe(1);
    return r.actionRecords.map(x=>({tick:x.tick,playerId:x.playerId,actionType:x.actionType,bytes:Array.from(x.data)}));
}

test("genuine joint paid miner and human neutral active kinds are strict-only held before parsers or callbacks",()=>{
    const live=fixture();
    try{
        const actor=live.local.getOwnedObjects().find((o:any)=>o.name==="E1") as any;
        const host=live.game.world.getAllObjects().find((o:any)=>o.name==="SHELTER") as any;
        expect(actor).toBeDefined();expect(host).toBeDefined();expect(host.owner).toBe(live.game.getCivilianPlayer());
        expect(live.game.getCombatants()).toHaveLength(2);expect(live.game.gameOpts.aiPlayers).toEqual([]);
        expect(live.game.localPlayer).toBe(live.local);expect(live.units()).toHaveLength(0);
        live.step(10);live.order();
        // No task clock/cargo/placement steering. Wait until the natural
        // first paid same-ore countdown actually supplies its own witness.
        let miner:any,paidRoot:any;
        for(let i=0;i<300;i++){
            live.step();miner=live.units()[0];paidRoot=root(miner);
            if(paidRoot?.constructor===GatherOreTask&&paidRoot.captureOrdinaryPaidOreGatherCheckpoint())break;
        }
        if(!paidRoot?.captureOrdinaryPaidOreGatherCheckpoint?.())throw Error("Joint authored fixture HOLD: no natural first paid countdown");
        expect(supportsPlayerNeutralGroundGarrison(live.game,actor,host)).toBe(true);
        expect(live.game.mapShroudTrait.getPlayerShroud(live.local).isShrouded(host.tile,host.tileElevation)).toBe(false);
        expect(actor.unitOrderTrait.getTasks()).toEqual([]);expect(host.garrisonTrait.getOccupantCount()).toBe(0);
        const occupyTick=live.game.currentTick;
        live.api.orderUnits([actor.id],OrderType.Occupy,host.id); // real selected ordinary human command, exactly once
        let neutralRoot:any,neutral:any,gather:any;
        for(let i=0;i<15;i++){
            live.step();neutralRoot=root(actor);paidRoot=root(miner);
            neutral=neutralRoot?.constructor===GarrisonBuildingTask?neutralRoot.capturePlayerNeutralGroundGarrisonCheckpoint():undefined;
            gather=paidRoot?.constructor===GatherOreTask?paidRoot.captureOrdinaryPaidOreGatherCheckpoint():undefined;
            if(neutral&&gather)break;
        }
        if(!neutral||!gather)throw Error("Joint authored fixture HOLD: no simultaneous natural qualifying parents; no synthesized witness");
        expect(neutralRoot.target).toBe(host);expect(actor.isSpawned).toBe(true);expect(miner.isSpawned).toBe(true);
        expect(neutral.origin.admissionTick).toBe(occupyTick);expect(neutral.origin.actor).toBe(actor.id);expect(neutral.origin.host).toBe(host.id);
        expect(gather.receipt.paid.actor).toBe(miner.id);expect(gather.receipt.paid.tick).toBe(live.births[0].tick);
        expect([neutral.type,neutral.children[0].type,gather.type,gather.children[0].type]).toEqual([
            PLAYER_NEUTRAL_GARRISON_TASK,PLAYER_NEUTRAL_GARRISON_INSIDE_TASK,ORDINARY_PAID_ORE_GATHER_TASK,ORDINARY_PAID_ORE_GATHER_CHILD]);
        const good=save(live),anchor=capture(live),frontier=good.finishedTick;
        expect(good.worldState).toEqual(anchor.world);expect(good.extensionState).toEqual(anchor.extension);
        expect(taskRows(good.worldState,actor.id)).toEqual([clone(neutral)]);expect(taskRows(good.worldState,miner.id)).toEqual([clone(gather)]);
        expect(offersPlayerNeutralGarrison(good.worldState,true)).toBe(true);expect(offersOrdinaryPaidOreGather(good.worldState,true)).toBe(true);
        const actions=assertRealHeaderAndActions(live,good,miner,actor,host,occupyTick);
        const rows:any[]=[];
        // Independently discriminate raw offer rejection from the dual live
        // witness branch. A separate untouched authored tick-zero world has
        // neither a paid miner nor any bound E1 neutral order or task.
        const fresh=fixture();
        try{
            const freshActor=fresh.game.world.getObjectById(actor.id) as any;
            expect(fresh.game.currentTick).toBe(0);expect(fresh.units()).toHaveLength(0);
            expect(freshActor?.name).toBe("E1");expect(freshActor.unitOrderTrait.hasAdmittedNeutralGarrisonOrder()).toBe(false);
            expect(freshActor.unitOrderTrait.getTasks()).toEqual([]);
            const before=capture(fresh),offered=copy(good);
            expect(offersPlayerNeutralGarrison(before.world,true)).toBe(false);
            expect(offersOrdinaryPaidOreGather(before.world,true)).toBe(false);
            expect(offersPlayerNeutralGarrison(offered.worldState,true)).toBe(true);
            expect(offersOrdinaryPaidOreGather(offered.worldState,true)).toBe(true);
            const error=readError(()=>fresh.restore(offered.worldState));
            expect(error).toBe(expected);expect(capture(fresh)).toEqual(before);
            expect(fresh.restoreCalls).toEqual(noCallbacks);expect(fresh.game.currentTick).toBe(0);
            expect(fresh.units()).toHaveLength(0);expect(freshActor.unitOrderTrait.getTasks()).toEqual([]);
            rows.push({path:"direct actual raw dual on fresh tick-zero world",error,tick:0,noWrite:true,callbacks:fresh.restoreCalls,digest:digest(before)});
        }finally{fresh.dispose();}
        // Actual dual raw markers reject at manager construction BEFORE either
        // exact single-lane history count is checked, catch-up or callbacks.
        for(const viewer of [false,true]){
            let early:any,unexpected:Scenario|undefined;
            const error=readError(()=>{unexpected=fixture(copy(good),{viewer,onEarlyRejection:r=>early=r});});
            try{
                expect(error).toBe(expected);expect(early).toBeDefined();expect(early.before.tick).toBe(0);
                expect(early.after).toEqual(early.before);expect(early.calls).toEqual(noCallbacks);
                rows.push({path:"paired actual raw dual",viewer,error,tick:0,callbacks:early.calls,digest:digest(early.after)});
            }finally{unexpected?.dispose();}
        }
        // No marker in either offered raw envelope is not evidence of absence
        // at the real independent live frontier. Hold both actual live kinds
        // there, even where the offered world is entirely absent.
        for(const viewer of [false,true])for(const variant of ["both-markers-erased","extension-only"] as const){
            const bad=copy(good);
            if(variant==="both-markers-erased"){
                erase(bad,actor.id,PLAYER_NEUTRAL_GARRISON_TASK);erase(bad,miner.id,ORDINARY_PAID_ORE_GATHER_TASK);
                expect(offersPlayerNeutralGarrison(bad.worldState,true)).toBe(false);expect(offersOrdinaryPaidOreGather(bad.worldState,true)).toBe(false);
            }else bad.worldState=undefined;
            const cold=fixture(bad,{viewer});
            try{
                expect(cold.game.localPlayer).toBe(viewer?undefined:cold.local);
                const error=readError(()=>{cold.step(frontier);if(viewer)cold.step();});
                expect(error).toBe(expected);expect(cold.game.currentTick).toBe(frontier);
                expect(cold.restoreCalls).toEqual(noCallbacks);expect(capture(cold)).toEqual(anchor);
                rows.push({path:variant,viewer,error,tick:frontier,callbacks:cold.restoreCalls,digest:digest(capture(cold))});
            }finally{cold.dispose();}
        }
        // Both real tasks are independently reconstructed from ONLY the same
        // decoded genuine history. Direct checks use the unmodified paired
        // envelopes and a negative omitted-marker copy, not fake live state.
        const history=copy(good);history.worldState=undefined;history.extensionState=undefined;
        const solo=fixture(copy(history));
        try{
            solo.step(frontier);expect(solo.restoreCalls).toEqual(noCallbacks);expect(capture(solo)).toEqual(anchor);
            const coldActor=solo.game.world.getObjectById(actor.id),coldMiner=solo.game.world.getObjectById(miner.id),a=root(coldActor),m=root(coldMiner);
            expect(a?.constructor).toBe(GarrisonBuildingTask);expect(m?.constructor).toBe(GatherOreTask);
            const oneMissing=copy(good);erase(oneMissing,actor.id,PLAYER_NEUTRAL_GARRISON_TASK);
            expect(offersPlayerNeutralGarrison(oneMissing.worldState,true)).toBe(false);expect(offersOrdinaryPaidOreGather(oneMissing.worldState,true)).toBe(true);
            for(const [path,restore] of [["direct actual world",()=>solo.restore(good.worldState)],["direct actual extension",()=>solo.restoreExtension(good.extensionState)],
                ["direct omitted marker",()=>solo.restore(oneMissing.worldState)]] as const){
                const error=readError(restore);expect(error).toBe(expected);expect(capture(solo)).toEqual(anchor);
                expect(root(coldActor)).toBe(a);expect(root(coldMiner)).toBe(m);expect(solo.restoreCalls).toEqual(noCallbacks);
                rows.push({path,error,tick:frontier,noWrite:true,digest:digest(capture(solo))});
            }
            const viewer=fixture(copy(history),{viewer:true});
            try{
                expect(viewer.game.localPlayer).toBeUndefined();viewer.step(frontier);viewer.step();
                expect(viewer.restoreCalls).toEqual(noCallbacks);expect(capture(viewer)).toEqual(anchor);
                rows.push({path:"actual no-envelope viewer",tick:frontier,callbacks:viewer.restoreCalls,digest:digest(capture(viewer))});
            }finally{viewer.dispose();}
            const frames=[];
            for(let i=0;i<12;i++){
                live.step();solo.step();const frame=capture(live);expect(capture(solo)).toEqual(frame);expect(solo.restoreCalls).toEqual(noCallbacks);
                frames.push({tick:frame.tick,hash:frame.hash,digest:digest(frame)});
            }
            console.log("AUTHORED_JOINT_ORDINARY_PERSISTENCE_HOLD "+JSON.stringify({frontier,actor:actor.id,miner:miner.id,host:host.id,actions,
                natural:{neutral:clone(neutral),gather:clone(gather)},anchorDigest:digest(anchor),rows,historyOnlyContinuation:frames}));
        }finally{solo.dispose();}
    }finally{live.dispose();}
},120000);
