import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { MoveState } from "@/game/gameobject/trait/MoveTrait";
import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
import { TaskStatus } from "@/game/gameobject/task/system/TaskStatus";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";
import { resolveHousePlayers } from "./HouseReference";
import { resolveTeamType, resolveTaskForce, taskForceEntries, type ResolvedTeamType } from "./TeamReference";
import { stockTeamLoopWaypoint } from "./TeamScriptProgram";
import type { TeamScriptState } from "./TeamScriptRunner";

/** One explicitly authored ordinary foot infantry. No multi-member formation,
 * morph, transport, engineering, spying or other special unit mission. */
export function stockTeamLoopMember(context:any,team:ResolvedTeamType,members:readonly any[]):any|undefined{
    if(members.length!==1)return undefined;
    const unit=members[0],rules=unit?.rules,taskForce=resolveTaskForce(context,team);
    if(!taskForce||[...taskForce.entries.keys()].filter(key=>/^\d+$/.test(key)).length!==1)return undefined;
    const specs=taskForceEntries(context,team),house=team.section.getString("House").trim();
    const owners=house&&!["<none>","none"].includes(house.toLowerCase())?resolveHousePlayers(context,house):[];
    if(!unit?.isInfantry?.()||specs.length!==1||specs[0].count!==1||
        specs[0].type.toUpperCase()!==String(unit.name).toUpperCase()||owners.length!==1||
        owners[0]!==unit.owner||unit.owner.isNeutral||unit.owner.isObserver||
        !Number.isSafeInteger(unit.id)||unit.id<0||unit.owner.getOwnedObjectById(unit.id)!==unit||
        unit.isDestroyed||unit.isDisposed||unit.isCrashing||!unit.isSpawned||unit.limboData||unit.isPanicked||
        unit.warpedOutTrait?.isActive?.()||unit.mindControllerTrait?.isActive?.()||unit.mindControllableTrait?.isActive?.()||
        !context.world?.hasObjectId?.(unit.id)||context.world.getObjectById(unit.id)!==unit||
        !unit.tile||unit.zone!==ZoneType.Ground||unit.onBridge||
        context.map?.tiles?.getByMapCoords?.(unit.tile.rx,unit.tile.ry)!==unit.tile||
        !context.map.mapBounds.isWithinBounds(unit.tile)||context.map.tileOccupation.getBridgeOnTile(unit.tile)||
        context.map.getTileZone(unit.tile)!==ZoneType.Ground||
        rules?.locomotor!==LocomotorType.Infantry||rules.movementZone!==MovementZone.Infantry||rules.speedType!==SpeedType.Foot||
        rules.naval||rules.balloonHover||rules.consideredAircraft||rules.deployer||rules.deploysInto||rules.undeploysInto||
        rules.engineer||rules.agent||rules.infiltrate||rules.c4||rules.harvester||unit.transportTrait||
        !unit.moveTrait||!unit.unitOrderTrait||unit.moveTrait.isDisabled()||unit.stance!==StanceType.None)return undefined;
    return unit;
}
export function stockTeamDepartureMember(context:any,team:ResolvedTeamType,members:readonly any[]):any|undefined{
    const unit=stockTeamLoopMember(context,team,members);
    // Only ordinary unarmed foot couriers are qualified for noncombat
    // disposal on this path. Do not remove an active combatant or parcel.
    return unit&&!unit.primaryWeapon&&!unit.secondaryWeapon&&!unit.rules.spawned&&!unit.rules.slaved?unit:undefined;
}
export function canStartStockTeamLoopMove(unit:any):boolean{
    return unit.moveTrait.moveState===MoveState.Idle&&unit.unitOrderTrait.isIdle();
}

// Retain the exact issued MoveTask, not merely a descriptor shared by a user
// order. An interrupted/replaced/failed leg never authorizes the next leg.
// Strict restore deliberately refuses the active region while this reference
// is live; only the replay-proven settled cursor can start a new leg.
const activeMoves=new WeakMap<TeamScriptState,MoveTask>();
export function tickStockTeamWaypointLoop(context:any,run:TeamScriptState,live:readonly any[]):boolean{
    const finish=()=>{activeMoves.delete(run);return true;};
    const team=resolveTeamType(context,run.team),unit=team&&(run.steps.some(step=>step.action===37)?
        stockTeamDepartureMember(context,team,live):stockTeamLoopMember(context,team,live));
    if(!unit)return finish();
    const step=run.steps[run.pc];
    if(step.action===37){
        const previous=run.steps[run.pc-1],tile=stockTeamLoopWaypoint(context,previous?.argument);
        if(!tile||unit.tile!==tile||run.lastOrderTick!==null||!canStartStockTeamLoopMove(unit))return finish();
        // Native TMission_DESTROY_MEMBERS limbos/deletes, not Take_Damage.
        // The normal unspawn path drops ownership, orders/selection, spatial
        // indices and the scene; disposal retires the real object, with no
        // combat loss, damage, kill credit or ObjectDestroy event.
        context.unspawnObject(unit);
        unit.dispose();
        return finish();
    }
    if(step.action===6){
        const previous=run.steps[run.pc-1],tile=stockTeamLoopWaypoint(context,previous?.argument);
        if(!tile||unit.tile!==tile||run.lastOrderTick!==null||!canStartStockTeamLoopMove(unit))return finish();
        // Execute this one instruction only. No recursive/same-tick jump
        // dispatch, and never interpret the operand as a zero-based index.
        run.pc=step.argument-1;
        return false;
    }
    const tile=stockTeamLoopWaypoint(context,step.argument);
    if(!tile)return finish();
    if(run.lastOrderTick===null){
        if(!canStartStockTeamLoopMove(unit))return finish();
        // Already at the first destination is a genuine settled arrival,
        // not a task retry or a teleport. All loop legs are distinct.
        if(unit.tile===tile){run.pc++;return false;}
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
        run.pc++;
        return false;
    }
    if(task.status===TaskStatus.Cancelling||task.status===TaskStatus.Cancelled||!unit.unitOrderTrait.isIsolatedTask(task))return finish();
    return false;
}
