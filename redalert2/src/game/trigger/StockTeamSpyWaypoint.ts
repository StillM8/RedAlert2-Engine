import { TerrainType } from "@/engine/type/TerrainType";
import { BuildStatus } from "@/game/gameobject/BuildStatus";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";
import { OccupyOrder } from "@/game/order/OccupyOrder";
import { MoveInsideTask } from "@/game/gameobject/task/move/MoveInsideTask";
import { InfiltrateBuildingTask } from "@/game/gameobject/task/InfiltrateBuildingTask";
import { bindStockTeamSpyWaypointGuard } from "@/game/gameobject/task/StockTeamSpyWaypointGuard";
import { resolveAresSpyEffectRules } from "@/extensions/ares/AresSpyBehavior";
import { resolveHousePlayers } from "./HouseReference";
import { resolveTeamType,resolveTaskForce,taskForceEntries,type ResolvedTeamType } from "./TeamReference";
import { stockTeamLoopWaypoint } from "./TeamScriptProgram";
import { canStartStockTeamLoopMove } from "./StockTeamWaypointLoop";
import type { TeamScriptState } from "./TeamScriptRunner";

export interface StockTeamSpyWaypointState {
    actor:number;
    actorOwner:number;
    target:number;
    targetOwner:number;
    waypoint:number;
    issueTick:number;
}
export interface DetachedStockTeamSpyWaypointState extends StockTeamSpyWaypointState {
    team:string;
    instance:number;
    detachedTick:number;
}
interface Witness {
    context:any;
    actor:any;
    actorOwner:any;
    target:any;
    targetOwner:any;
    task:InfiltrateBuildingTask;
    team:ResolvedTeamType;
    waypoint:number;
}
export interface DetachedStockTeamSpyWaypoint {
    state:DetachedStockTeamSpyWaypointState;
    witness:Witness;
}
const active=new WeakMap<TeamScriptState,Witness>();

/** A single canonical already-existing ordinary spy. Never infer an
 * engineer, saboteur, disguise action or another special infiltration. */
function spyMember(context:any,team:ResolvedTeamType,members:readonly any[]):any|undefined{
    if(members.length!==1)return;
    const actor=members[0],r=actor?.rules,task=resolveTaskForce(context,team),specs=taskForceEntries(context,team);
    const map=context.map?.mapFile,taskName=team.section.getString("TaskForce").trim(),scriptName=team.section.getString("Script").trim();
    const listed=(list:string,id:string)=>[...(map?.getSection(list)?.entries??[])].filter(([key,value]:[string,unknown])=>
        /^(0|[1-9]\d*)$/.test(key)&&String(value).trim()===id).length===1;
    const raw=task?.entries.get("0"),house=team.section.getString("House").trim();
    const owners=house&&!["<none>","none"].includes(house.toLowerCase())?resolveHousePlayers(context,house):[];
    if(!actor?.isInfantry?.()||owners.length!==1||owners[0]!==actor.owner||actor.owner.isNeutral||actor.owner.isObserver||
        !Number.isSafeInteger(actor.id)||!Number.isSafeInteger(actor.owner.playerListIndex)||
        actor.owner.getOwnedObjectById(actor.id)!==actor||!context.world?.hasObjectId?.(actor.id)||
        context.world.getObjectById(actor.id)!==actor||!actor.isSpawned||actor.isDestroyed||actor.isDisposed||
        actor.isCrashing||actor.limboData||actor.isPanicked||actor.warpedOutTrait?.isActive?.()||
        actor.mindControllableTrait?.isActive?.()||actor.mindControllerTrait?.isActive?.()||
        !actor.healthTrait||actor.healthTrait.getHitPoints()<=0||!actor.tile||actor.onBridge||actor.zone!==ZoneType.Ground||
        context.map.tiles.getByMapCoords(actor.tile.rx,actor.tile.ry)!==actor.tile||
        !context.map.isWithinBounds(actor.tile)||context.map.getTileZone(actor.tile)!==ZoneType.Ground||
        context.map.tileOccupation.getBridgeOnTile(actor.tile)||actor.stance!==StanceType.None||
        !actor.unitOrderTrait||!actor.moveTrait||actor.moveTrait.isDisabled()||
        specs.length!==1||specs[0].count!==1||specs[0].type!==actor.name||
        !task||[...task.entries.keys()].filter(key=>/^\d+$/.test(key)).length!==1||
        String(Array.isArray(raw)?raw.join(","):raw).trim()!=="1,"+actor.name||
        map?.isCampaign!==true||map.getSection(team.id)!==team.section||!listed("TeamTypes",team.id)||
        map.getSection(taskName)!==task||!listed("TaskForces",taskName)||
        !map.getSection(scriptName)||!listed("ScriptTypes",scriptName)||
        r?.agent!==true||r.infiltrate!==true||!actor.agentTrait||actor.primaryWeapon||actor.secondaryWeapon||
        actor.deathWeapon||actor.ammoTrait||r.engineer||r.saboteur||r.c4||r.occupier||r.harvester||
        r.deployer||r.deploysInto||r.undeploysInto||r.naval||r.consideredAircraft||r.balloonHover||
        r.spawned||r.slaved||r.isGattling||r.disguiseWhenStill||actor.disguiseTrait?.isDisguised?.()||
        actor.cloakableTrait||actor.transportTrait||r.locomotor!==LocomotorType.Infantry||
        r.movementZone!==MovementZone.Infantry||r.speedType!==SpeedType.Foot)return;
    return actor;
}
/** Whole-cell exact building identity. During ordinary entry the actual
 * original actor may occupy that same cell; no other occupant is qualified. */
function spyTarget(context:any,actor:any,waypoint:number,entryTask?:InfiltrateBuildingTask):any|undefined{
    const tile=stockTeamLoopWaypoint(context,waypoint);
    if(!tile||tile.terrainType!==TerrainType.Clear)return;
    const all=context.map.tileOccupation.getObjectsOnTile(tile),ground=context.map.getGroundObjectsOnTile(tile);
    if(!Array.isArray(all)||!Array.isArray(ground)||all.length!==ground.length||all.some((o:any,i:number)=>o!==ground[i]))return;
    if(!entryTask&&all.length!==1||entryTask&&(all.length<1||all.length>2))return;
    const other=all.filter((o:any)=>o!==actor);
    if(other.length!==1||!entryTask&&all.includes(actor))return;
    const target=other[0],r=target?.rules,owner=target?.owner,footprint=target?.getFoundation?.();
    if(entryTask && all.includes(actor) && actor.tile!==tile &&
        !(entryTask.children.length===1 && entryTask.children[0].constructor===MoveInsideTask &&
            (entryTask.children[0] as MoveInsideTask).hasStockSpyTargetReservation(actor,target,tile)))return;
    if(target?.isBuilding?.()!==true||target.tile!==tile||footprint?.width!==1||footprint?.height!==1||
        !owner||owner.isNeutral||owner.isObserver||owner===actor.owner||context.areFriendly(actor,target)||
        !Number.isSafeInteger(owner.playerListIndex)||!Number.isSafeInteger(target.id)||
        owner.getOwnedObjectById(target.id)!==target||!context.world.hasObjectId(target.id)||
        context.world.getObjectById(target.id)!==target||!target.isSpawned||target.isDestroyed||target.isDisposed||
        target.limboData||target.buildStatus!==BuildStatus.Ready||target.warpedOutTrait?.isActive?.()||
        target.invulnerableTrait?.isActive?.()||target.mindControllableTrait?.isActive?.()||
        !target.healthTrait||target.healthTrait.getHitPoints()<=0||r?.spyable!==true||
        !Number.isFinite(r.storage)||r.storage<=0||r.radar||r.power>0||
        context.rules.ai?.buildTech?.includes(target.name)||r.superWeapon||r.superWeapon2||r.superWeapons?.length||
        resolveAresSpyEffectRules(r).custom||target.factoryTrait||target.hospitalTrait||target.garrisonTrait||
        target.transportTrait||target.tunnelTrait||target.tankBunkerTrait||r.grinding||r.cloning||r.bunker||
        target.primaryWeapon||target.secondaryWeapon||!context.isValidTarget(target))return;
    const fraction=context.rules.general?.spyMoneyStealPercent;
    if(!Number.isFinite(fraction)||fraction<=0||fraction>1)return;
    return target;
}
function occupantTask(context:any,actor:any,target:any):InfiltrateBuildingTask|undefined{
    const order=new OccupyOrder(context);order.set(actor,context.createTarget(target,target.tile));
    if(!order.isValid()||!order.isAllowed())return;
    const tasks=order.process();
    return tasks?.length===1&&tasks[0]?.constructor===InfiltrateBuildingTask?tasks[0]:undefined;
}
function settled(actor:any):boolean{
    return canStartStockTeamLoopMove(actor)&&!actor.guardMode&&!actor.guardArea;
}
export function canStartStockTeamSpyWaypoint(context:any,team:ResolvedTeamType,members:readonly any[],waypoint:number):boolean {
    const actor=spyMember(context,team,members);
    if(!actor||!settled(actor))return false;
    const target=spyTarget(context,actor,waypoint);
    // Ordinary order admission only. Do not create or queue a task as a probe.
    if(!target)return false;
    const order=new OccupyOrder(context);order.set(actor,context.createTarget(target,target.tile));
    return order.isValid()&&order.isAllowed();
}
function hasLiveTask(w:Witness):boolean{
    const a=w.actor,world=w.context.world;
    if(a.isDestroyed||a.isDisposed)return false;
    const present=(world.hasObjectId(a.id)&&world.getObjectById(a.id)===a)||a.owner?.getOwnedObjectById?.(a.id)===a;
    return present&&a.unitOrderTrait?.getTasks().includes(w.task);
}
function bound(run:TeamScriptState,w:Witness,actual:unknown):boolean{
    const {context,actor,target,team,waypoint,task}=w;
    return actual===actor&&context.teamRuntime.isCurrentStockSpyWaypointRun(run)&&
        actor.owner===w.actorOwner&&target.owner===w.targetOwner&&spyMember(context,team,[actor])===actor&&
        spyTarget(context,actor,waypoint,task)===target&&task.target===target&&
        actor.unitOrderTrait.isIsolatedTask(task)&&!task.isCancelling()&&
        !context.triggers.stockTeamAttackWaypointEvents(actor,target).length;
}
export function tickStockTeamSpyWaypoint(context:any,run:TeamScriptState,live:readonly any[]):boolean{
    const ref=active.get(run);
    if(ref){
        // Ordinary infiltration itself consumes the actor from the actual
        // world/owner and emits the real entrance/infiltration events.
        // No subsequent authored flag is admitted; disappearance alone
        // awards absolutely nothing.
        if(!hasLiveTask(ref))return true;
        if(!bound(run,ref,ref.actor)){ref.task.cancel();return true;}
        return false;
    }
    if(run.spyWaypoint||run.pc!==0||run.lastOrderTick!==null)return true;
    const team=resolveTeamType(context,run.team),actor=team&&spyMember(context,team,live),waypoint=run.steps[0].argument;
    if(!actor||!canStartStockTeamSpyWaypoint(context,team!,live,waypoint))return true;
    const target=spyTarget(context,actor,waypoint),task=target&&occupantTask(context,actor,target);
    if(!task)return true;
    const witness:Witness={context,actor,actorOwner:actor.owner,target,targetOwner:target.owner,task,team:team!,waypoint};
    if(!bindStockTeamSpyWaypointGuard(task,actual=>bound(run,witness,actual)))return true;
    actor.unitOrderTrait.addTask(task);
    active.set(run,witness);
    run.spyWaypoint={actor:actor.id,actorOwner:actor.owner.playerListIndex,target:target.id,
        targetOwner:target.owner.playerListIndex,waypoint,issueTick:context.currentTick};
    run.lastOrderTick=context.currentTick;
    return false;
}
/** Real interrupted/removed teams release membership, but retain the exact
 * still-actual task guard and strict checkpoint hold until normal cancel/
 * exit/death/unspawn really settles it. Never remove or relocate an actor. */
export function detachStockTeamSpyWaypoint(run:TeamScriptState):DetachedStockTeamSpyWaypoint|undefined{
    const witness=active.get(run);active.delete(run);
    if(!witness||!run.spyWaypoint||!hasLiveTask(witness))return;
    witness.task.cancel();
    return {witness,state:{...run.spyWaypoint,team:run.team,instance:run.instance,detachedTick:witness.context.currentTick}};
}
export function holdDetachedStockTeamSpyWaypoint(detached:DetachedStockTeamSpyWaypoint):boolean{
    if(!hasLiveTask(detached.witness))return false;
    detached.witness.task.cancel();
    return true;
}
