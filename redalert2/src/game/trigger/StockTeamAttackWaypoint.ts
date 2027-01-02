import { TerrainType } from "@/engine/type/TerrainType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";
import { AttackOrder } from "@/game/order/AttackOrder";
import { AttackTask } from "@/game/gameobject/task/AttackTask";
import { TaskStatus } from "@/game/gameobject/task/system/TaskStatus";
import { ObjectDestroyEvent } from "@/game/event/ObjectDestroyEvent";
import { ObjectOwnerChangeEvent } from "@/game/event/ObjectOwnerChangeEvent";
import { stockTeamLoopMember, canStartStockTeamLoopMove } from "./StockTeamWaypointLoop";
import { stockTeamLoopWaypoint } from "./TeamScriptProgram";
import { resolveTeamType, resolveTaskForce, type ResolvedTeamType } from "./TeamReference";
import type { TeamScriptState } from "./TeamScriptRunner";

export interface StockTeamAttackWaypointState {
    actor:number;
    actorOwner:number;
    target:number;
    targetOwner:number;
    weapon:string;
    destroyedTick:number|null;
}
export interface StockTeamAttackWaypointSkipState {
    actor:number;
    actorOwner:number;
    actorCell:[number,number];
    waypoint:number;
    cell:[number,number];
    occupant:{id:number;type:number;name:string;owner:number}|null;
    resolvedTick:number;
}
interface SkipWitness {
    actor:any;
    actorOwner:any;
    actorTile:any;
    tile:any;
    occupant:any|null;
    occupantOwner:any|null;
}
interface Witness {
    actor:any;
    actorOwner:any;
    target:any;
    targetOwner:any;
    weapon:any;
    task:AttackTask;
}
const active=new WeakMap<TeamScriptState,Witness>();
const skips=new WeakMap<TeamScriptState,SkipWitness>();

/** One conventional unlimited-ammo single direct infantry weapon. Hold
 * alternate selection, splash/cell attacks, special effects and cargo. */
function ordinaryArmedMember(context:any,team:ResolvedTeamType,members:readonly any[]) {
    const actor=stockTeamLoopMember(context,team,members), weapon=actor?.primaryWeapon;
    const map=context.map?.mapFile,task=resolveTaskForce(context,team);
    const taskName=team.section.getString("TaskForce").trim(),scriptName=team.section.getString("Script").trim();
    const listed=(list:string,id:string)=>[...(map?.getSection(list)?.entries??[])].filter(([key,value]:[string,unknown])=>
        /^(0|[1-9]\d*)$/.test(key)&&String(value).trim()===id).length===1;
    const rawTask=task?.entries.get("0");
    if(map?.isCampaign!==true||map.getSection(team.id)!==team.section||!listed("TeamTypes",team.id)||
        map.getSection(taskName)!==task||!listed("TaskForces",taskName)||
        !map.getSection(scriptName)||!listed("ScriptTypes",scriptName)||
        String(Array.isArray(rawTask)?rawTask.join(","):rawTask).trim()!=="1,"+actor?.name)return;
    const w=weapon?.rules,p=weapon?.projectileRules,h=weapon?.warhead?.rules;
    if(!actor||!weapon||actor.secondaryWeapon||actor.deathWeapon||actor.ammoTrait||
        actor.rules.ammo>=0||actor.rules.occupier||actor.rules.spawned||actor.rules.slaved||
        actor.rules.ivan||actor.rules.isGattling||actor.rules.weaponCount||actor.cloakableTrait||
        actor.disguiseTrait||actor.attackTrait?.isDisabled()!==false||
        !Number.isFinite(w?.damage)||w.damage<=0||w.burst!==1||
        !Number.isFinite(w.range)||w.range<=0||w.neverUse||w.areaFire||w.limboLaunch||w.spawner||
        w.suicide||w.isSonic||w.isLaser||w.isMagBeam||w.isRadBeam||w.isElectricBolt||
        w.ambientDamage||w.radLevel||w.aresChronoPrison||w.aresApplyDamage===false||
        w.useFireParticles||w.useSparkParticles||w.sabotageCursor||
        p?.inviso!==true||p.isAntiGround!==true||p.isAntiAir||p.arcing||p.airburst||p.splits||p.shrapnelCount||
        !h||h.cellSpread!==0||h.temporal||h.mindControl||h.ivanBomb||h.bombDisarm||h.airstrike||
        h.psychedelic||h.electricAssault||h.nukeMaker||h.parasite||h.isLocomotor||h.makesDisguise||
        h.aresAttachEffect||h.emEffect||h.empDuration||h.ironCurtainDuration||h.paralyzes||
        h.causesDelayKill||h.relativeDamage||h.relativeDamageInfantry||h.radiation||h.preImpactAnim)return;
    return actor;
}
function ordinaryTarget(context:any,actor:any,argument:number) {
    const tile=stockTeamLoopWaypoint(context,argument);
    if(!tile)return;
    const objects=context.map.getGroundObjectsOnTile(tile);
    if(objects.length!==1)return;
    const target=objects[0];
    const foundation=target?.getFoundation?.(),owner=target?.owner;
    if(target?.isBuilding?.()!==true||target.tile!==tile||foundation?.width!==1||foundation?.height!==1||
        !owner||owner.isNeutral||owner.isObserver||owner===actor.owner||context.areFriendly(actor,target)||
        !Number.isSafeInteger(owner.playerListIndex)||!Number.isSafeInteger(target.id)||
        owner.getOwnedObjectById(target.id)!==target||!context.world.hasObjectId(target.id)||
        context.world.getObjectById(target.id)!==target||!target.isSpawned||target.isDestroyed||target.isDisposed||
        !target.healthTrait||target.healthTrait.getHitPoints()<=0||target.limboData||
        target.warpedOutTrait?.isActive?.()||target.invulnerableTrait?.isActive?.()||
        target.mindControllableTrait?.isActive?.()||target.rules.leaveRubble||target.rules.capturable||
        target.hospitalTrait||target.cabHutTrait||target.primaryWeapon||target.secondaryWeapon||
        context.isValidTarget(target)!==true)return;
    return target;
}
/** Native Cell_Object checks aircraft first, then the nearest techno and
 * finally terrain. Without a complete native occupancy/selection codec,
 * qualify only an actual empty clear ground cell or exactly one ground
 * object in the complete occupancy index; never select among candidates. */
function wholeCell(context:any,argument:number):{tile:any;object:any|null}|undefined {
    const tile=stockTeamLoopWaypoint(context,argument);
    if(!tile||tile.terrainType!==TerrainType.Clear)return;
    const all=context.map.tileOccupation.getObjectsOnTile(tile),ground=context.map.getGroundObjectsOnTile(tile);
    if(!Array.isArray(all)||!Array.isArray(ground)||all.length>1||ground.length!==all.length||
        all.some((o:any,i:number)=>o!==ground[i]))return;
    return {tile,object:all[0]??null};
}
function ordinaryNonBuilding(context:any,o:any,tile:any):boolean {
    const r=o?.rules,owner=o?.owner;
    return o?.isInfantry?.()===true&&o.isBuilding?.()===false&&o.tile===tile&&o.zone===ZoneType.Ground&&!o.onBridge&&
        !!owner&&!owner.isNeutral&&!owner.isObserver&&Number.isSafeInteger(owner.playerListIndex)&&
        Number.isSafeInteger(o.id)&&owner.getOwnedObjectById(o.id)===o&&context.world.hasObjectId(o.id)&&
        context.world.getObjectById(o.id)===o&&o.isSpawned===true&&!o.isDestroyed&&!o.isDisposed&&!o.limboData&&
        !o.isCrashing&&!o.isPanicked&&!o.warpedOutTrait?.isActive?.()&&!o.invulnerableTrait?.isActive?.()&&
        !o.mindControllableTrait?.isActive?.()&&!o.mindControllerTrait?.isActive?.()&&
        !!o.healthTrait&&o.healthTrait.getHitPoints()>0&&context.isValidTarget(o)===true&&
        r.locomotor===LocomotorType.Infantry&&r.movementZone===MovementZone.Infantry&&r.speedType===SpeedType.Foot&&
        !r.naval&&!r.consideredAircraft&&!r.balloonHover&&!r.deployer&&!r.deploysInto&&!r.undeploysInto&&
        !r.engineer&&!r.agent&&!r.infiltrate&&!r.c4&&!r.harvester&&!r.occupier&&!r.spawned&&!r.slaved&&
        !o.transportTrait&&!o.disguiseTrait&&!o.cloakableTrait&&o.stance===StanceType.None&&
        !!o.unitOrderTrait&&!!o.moveTrait&&!o.moveTrait.isDisabled()&&canStartStockTeamLoopMove(o)&&
        (!o.attackTrait||o.attackTrait.isSettledWithoutTargets());
}
function buildingResolution(context:any,actor:any,argument:number):{tile:any;target:any|null;occupant:any|null}|undefined {
    const cell=wholeCell(context,argument);
    if(!cell)return;
    const {object,tile}=cell;
    if(!object)return {tile,target:null,occupant:null};
    if(object.isBuilding?.()===true){
        return ordinaryTarget(context,actor,argument)===object?{tile,target:object,occupant:null}:undefined;
    }
    if(ordinaryNonBuilding(context,object,tile))return {tile,target:null,occupant:object};
}
function actorSettled(actor:any):boolean {
    return canStartStockTeamLoopMove(actor)&&actor.attackTrait.isSettledWithoutTargets()&&
        !actor.guardMode&&!actor.guardArea&&Number.isSafeInteger(actor.owner.playerListIndex);
}
function makeOrder(context:any,actor:any,target:any) {
    const order=new AttackOrder(context,{noIvanBomb:true});
    order.set(actor,context.createTarget(target,target.tile));
    return order.isValid()&&order.isAllowed()?order:undefined;
}
export function canStartStockTeamAttackWaypoint(context:any,team:ResolvedTeamType,members:readonly any[],argument:number,action=1):boolean {
    const actor=ordinaryArmedMember(context,team,members);
    if(!actor||!actorSettled(actor))return false;
    if(action===59){
        const resolution=buildingResolution(context,actor,argument);
        return !!resolution&&(!resolution.target||!!makeOrder(context,actor,resolution.target));
    }
    const target=ordinaryTarget(context,actor,argument);
    return !!target&&!!makeOrder(context,actor,target);
}

/** Retain the exact real order-produced task, target and attributable kill.
 * Never retry, retarget, force-fire a cell or infer success from absence. */
export function tickStockTeamAttackWaypoint(context:any,run:TeamScriptState,members:readonly any[]):boolean {
    const finish=()=>{active.delete(run);skips.delete(run);return true;};
    const team=resolveTeamType(context,run.team),actor=team&&ordinaryArmedMember(context,team,members);
    if(!actor)return finish();
    const {argument,action}=run.steps[0];
    if(run.attackWaypointSkip){
        // Native 59 explicitly nulls the target on a valid cell with no
        // building. Follow its next instruction only for the exact retained
        // empty/nonbuilding basis, never because an attack disappeared.
        const witness=skips.get(run),resolved=buildingResolution(context,actor,argument);
        if(action!==59||run.pc!==1||run.steps[1].action!==39||run.lastOrderTick!==null||
            !witness||!resolved||resolved.target||resolved.tile!==witness.tile||
            resolved.occupant!==witness.occupant||actor!==witness.actor||actor.owner!==witness.actorOwner||
            actor.tile!==witness.actorTile||!actorSettled(actor)||
            (resolved.occupant?.owner??null)!==witness.occupantOwner||
            context.triggers.stockTeamAttackWaypointEvents(actor,witness.occupant).length)return finish();
        context.triggers.toggleLocalVariable(run.steps[1].argument,true);
        return finish();
    }
    if(!run.attackWaypoint){
        if(run.pc!==0||run.lastOrderTick!==null||!canStartStockTeamAttackWaypoint(context,team!,members,argument,action))return finish();
        const resolution=action===59?buildingResolution(context,actor,argument):undefined;
        if(action===59){
            if(!resolution)return finish();
            if(!resolution.target){
                const {tile,occupant}=resolution;
                skips.set(run,{actor,actorOwner:actor.owner,actorTile:actor.tile,tile,occupant,occupantOwner:occupant?.owner??null});
                run.attackWaypointSkip={actor:actor.id,actorOwner:actor.owner.playerListIndex,
                    actorCell:[actor.tile.rx,actor.tile.ry],waypoint:argument,cell:[tile.rx,tile.ry],
                    occupant:occupant?{id:occupant.id,type:occupant.type,name:occupant.name,owner:occupant.owner.playerListIndex}:null,
                    resolvedTick:context.currentTick};
                run.pc=1;
                return false;
            }
        }
        const target=action===59?resolution?.target:ordinaryTarget(context,actor,argument),order=target&&makeOrder(context,actor,target);
        const tasks=order?.process(),task=tasks?.[0],weapon=actor.primaryWeapon;
        if(tasks?.length!==1||task?.constructor!==AttackTask||!task.matchesStockTeamAttackWaypoint(target,weapon))return finish();
        // The real plain AttackOrder validates/chooses the weapon and builds
        // the same AttackTask as a player. This autonomous native-like team
        // instruction does not synthesize a human selection/action record.
        actor.unitOrderTrait.addTask(task);
        active.set(run,{actor,actorOwner:actor.owner,target,targetOwner:target.owner,weapon,task});
        run.attackWaypoint={actor:actor.id,actorOwner:actor.owner.playerListIndex,target:target.id,
            targetOwner:target.owner.playerListIndex,weapon:weapon.rules.name,destroyedTick:null};
        run.lastOrderTick=context.currentTick;
        return false;
    }
    const state=run.attackWaypoint,ref=active.get(run);
    if(!ref||actor!==ref.actor||actor.owner!==ref.actorOwner||ref.target.owner!==ref.targetOwner||
        actor.primaryWeapon!==ref.weapon||!ref.task.matchesStockTeamAttackWaypoint(ref.target,ref.weapon)||
        context.areFriendly(actor,ref.target))return finish();
    for(const event of context.triggers.stockTeamAttackWaypointEvents(actor,ref.target)){
        if(event instanceof ObjectOwnerChangeEvent)return finish();
        if(event instanceof ObjectDestroyEvent){
            if(event.target===actor||event.incidental!==false||event.attackerInfo?.obj!==actor||
                event.attackerInfo?.player!==actor.owner||event.attackerInfo?.weapon!==ref.weapon||
                state.destroyedTick!==null)return finish();
            state.destroyedTick=context.currentTick;
        }
    }
    if(state.destroyedTick===null){
        if(ordinaryTarget(context,actor,argument)!==ref.target||action===59&&wholeCell(context,argument)?.object!==ref.target)return finish();
    }else if(!ref.target.isDestroyed||!ref.target.isDisposed||ref.target.isSpawned||
        ref.target.healthTrait.getHitPoints()!==0||context.world.hasObjectId(ref.target.id)||
        action===59&&wholeCell(context,argument)?.object!==null)return finish();
    if(ref.task.status===TaskStatus.Cancelled||ref.task.status===TaskStatus.Cancelling)return finish();
    if(ref.task.status!==TaskStatus.Finished){
        return !actor.unitOrderTrait.isIsolatedTask(ref.task)||run.pc!==0?finish():false;
    }
    if(state.destroyedTick===null||!canStartStockTeamLoopMove(actor)||!actor.attackTrait.isSettledWithoutTargets())return finish();
    if(run.pc===0){
        run.pc=1;
        run.lastOrderTick=null;
        return false;
    }
    if(run.pc!==1||run.steps[1].action!==39)return finish();
    context.triggers.toggleLocalVariable(run.steps[1].argument,true);
    return finish();
}
