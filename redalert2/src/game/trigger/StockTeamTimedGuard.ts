import { GameSpeed } from "@/game/GameSpeed";
import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
import { TaskStatus } from "@/game/gameobject/task/system/TaskStatus";
import { RangeHelper } from "@/game/gameobject/unit/RangeHelper";
import { stockTeamLoopMember, canStartStockTeamLoopMove } from "./StockTeamWaypointLoop";
import { stockTeamLoopWaypoint } from "./TeamScriptProgram";
import { resolveTeamType, type ResolvedTeamType } from "./TeamReference";
import type { TeamScriptState } from "./TeamScriptRunner";

/** An ordinary single infantry in normal Guard, not the explicit area guard
 * posture (including a just-delivered reinforcement's spawn guard anchor).
 * Do not reset a member's current posture or reinterpret its other orders. */
export function stockTeamTimedGuardMember(context:any,team:ResolvedTeamType,members:readonly any[]):any|undefined{
    const unit=stockTeamLoopMember(context,team,members),weapon=unit?.primaryWeapon;
    if(!unit||unit.defaultToGuardArea||unit.guardMode||unit.guardArea||
        !weapon||unit.secondaryWeapon||!Number.isFinite(weapon.range)||weapon.range<=0||
        weapon.rules.areaFire||weapon.rules.spawner||weapon.rules.limboLaunch||weapon.warhead.rules.temporal||
        unit.rules.distributedFire||unit.rules.opportunityFire)return undefined;
    return unit;
}

// The qualified slice is stationary ordinary Guard without a nearby hostile
// or combat. The actual attack trait remains responsible for all acquisition;
// do not call scanForTarget (it can reserve distributed-fire history), change
// shroud or give any area-guard/player order. Check live hostile footprints
// conservatively, including actual weapon/elevation/building range bonuses.
function isQuietIdleGuard(context:any,unit:any):boolean{
    if(!canStartStockTeamLoopMove(unit))return false;
    const weapon=unit.primaryWeapon;
    const reach=Math.max(unit.sight,Number(unit.rules.guardRange??0),weapon.range)+1;
    if(!Number.isFinite(reach)||reach<=0)return false;
    const range=new RangeHelper(context.map.tileOccupation);
    for(const other of context.world.getAllObjects()){
        if(other===unit||!other.isTechno?.()||!other.isSpawned||other.isDestroyed||other.isDisposed||
            context.areFriendly(unit,other))continue;
        if(!other.tile||range.tileDistance(unit,other)<=reach||
            range.isInWeaponRange(unit,other,weapon,context.rules))return false;
    }
    return true;
}

// The active task and actor witnesses are never guessed from a player order
// or serialized as a newly supported task type. Active strict restore is held
// until genuinely qualified; settled replay-bound cursors can start afresh.
const activeMoves=new WeakMap<TeamScriptState,MoveTask>();
const activeGuards=new WeakMap<TeamScriptState,{unit:any,hp:number}>();

/** One real movement, ordinary idle guard for the canonical frame interval,
 * then the second real movement. Only the actual authored cell/mission
 * trigger can produce an objective; the timer dispatches no fake event. */
export function tickStockTeamTimedGuard(context:any,run:TeamScriptState,live:readonly any[]):boolean{
    const finish=()=>{activeMoves.delete(run);activeGuards.delete(run);return true;};
    const team=resolveTeamType(context,run.team),unit=team&&stockTeamTimedGuardMember(context,team,live);
    if(!unit||!Number.isSafeInteger(context.currentTick))return finish();
    const step=run.steps[run.pc],anchor=stockTeamLoopWaypoint(context,run.steps[0]?.argument);
    if(!anchor||!step)return finish();
    if(step.action===5){
        if(unit.tile!==anchor||!isQuietIdleGuard(context,unit))return finish();
        if(run.lastOrderTick===null){
            activeGuards.set(run,{unit,hp:unit.healthTrait.getHitPoints()});
            run.lastOrderTick=context.currentTick;
            return false;
        }
        const guard=activeGuards.get(run),elapsed=context.currentTick-run.lastOrderTick,
            duration=step.argument*GameSpeed.BASE_TICKS_PER_SECOND;
        if(!guard||guard.unit!==unit||guard.hp!==unit.healthTrait.getHitPoints()||
            elapsed<0||elapsed>duration)return finish();
        if(elapsed===duration){
            // Native eligibility flags advance at expiration; dispatch the
            // next instruction only on the following simulation pass.
            activeGuards.delete(run);
            run.lastOrderTick=null;
            run.pc++;
        }
        return false;
    }
    const tile=stockTeamLoopWaypoint(context,step.argument);
    if(!tile)return finish();
    if(run.lastOrderTick===null){
        if(!canStartStockTeamLoopMove(unit)||unit.tile===tile||
            (run.pc===2&&(unit.tile!==anchor||!isQuietIdleGuard(context,unit))))return finish();
        const task=new MoveTask(context,tile,false);
        unit.unitOrderTrait.addTask(task);
        activeMoves.set(run,task);
        run.lastOrderTick=context.currentTick;
        return false;
    }
    const task=activeMoves.get(run);
    if(!task)return finish();
    if(task.status===TaskStatus.Finished){
        if(unit.tile!==tile||!canStartStockTeamLoopMove(unit))return finish();
        activeMoves.delete(run);
        run.lastOrderTick=null;
        return ++run.pc>=run.steps.length;
    }
    if(task.status===TaskStatus.Cancelling||task.status===TaskStatus.Cancelled||!unit.unitOrderTrait.isIsolatedTask(task))return finish();
    return false;
}
