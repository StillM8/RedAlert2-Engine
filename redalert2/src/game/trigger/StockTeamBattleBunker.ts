import { TerrainType } from "@/engine/type/TerrainType";
import { BuildStatus } from "@/game/gameobject/BuildStatus";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";
import { OccupyOrder } from "@/game/order/OccupyOrder";
import { MoveInsideTask } from "@/game/gameobject/task/move/MoveInsideTask";
import { GarrisonBuildingTask } from "@/game/gameobject/task/GarrisonBuildingTask";
import { bindStockTeamBattleBunkerGuard } from "@/game/gameobject/task/StockTeamBattleBunkerGuard";
import { isOrdinaryGarrisonWeaponHost,selectGarrisonOccupyWeapon } from "@/game/gameobject/trait/GarrisonOccupyWeapon";
import { resolveHousePlayers } from "./HouseReference";
import { resolveTeamType,resolveTaskForce,taskForceEntries,type ResolvedTeamType } from "./TeamReference";
import { canStartStockTeamLoopMove } from "./StockTeamWaypointLoop";
import type { TeamScriptState } from "./TeamScriptRunner";

export interface StockTeamBattleBunkerState {
    actor:number;
    owner:number;
    host:number;
    issueTick:number;
}
export interface DetachedStockTeamBattleBunkerState extends StockTeamBattleBunkerState {
    team:string;
    instance:number;
    detachedTick:number;
}
interface Witness {
    context:any;
    actor:any;
    owner:any;
    host:any;
    task:GarrisonBuildingTask;
    team:ResolvedTeamType;
}
export interface DetachedStockTeamBattleBunker {
    state:DetachedStockTeamBattleBunkerState;
    witness:Witness;
}
const active=new WeakMap<TeamScriptState,Witness>();

/** Exact ordinary ground identity and readiness; not a substitute for
 * native selection of among multiple owned registered occupiable hosts. */
function ground(context:any,o:any):boolean{
    return !!o?.tile&&!o.onBridge&&context.map.tiles.getByMapCoords(o.tile.rx,o.tile.ry)===o.tile&&
        context.map.isWithinBounds(o.tile)&&context.map.getTileZone(o.tile)===ZoneType.Ground&&
        !context.map.tileOccupation.getBridgeOnTile(o.tile);
}
function actualOwned(context:any,o:any):boolean{
    return !!o&&Number.isSafeInteger(o.id)&&Number.isSafeInteger(o.owner?.playerListIndex)&&
        o.owner.getOwnedObjectById(o.id)===o&&context.world.hasObjectId(o.id)&&
        context.world.getObjectById(o.id)===o&&o.isSpawned&&!o.isDestroyed&&!o.isDisposed&&!o.limboData&&
        !o.warpedOutTrait?.isActive?.()&&!o.mindControllableTrait?.isActive?.()&&!o.mindControllerTrait?.isActive?.()&&
        o.healthTrait?.getHitPoints()>0&&ground(context,o);
}
function bunkerMember(context:any,team:ResolvedTeamType,members:readonly any[]):any|undefined{
    if(members.length!==1)return;
    const a=members[0],r=a?.rules,force=resolveTaskForce(context,team),specs=taskForceEntries(context,team);
    const map=context.map?.mapFile,forceName=team.section.getString("TaskForce").trim(),scriptName=team.section.getString("Script").trim();
    const listed=(list:string,id:string)=>[...(map?.getSection(list)?.entries??[])].filter(([key,value]:[string,unknown])=>
        /^(0|[1-9]\d*)$/.test(key)&&String(value).trim()===id).length===1;
    const raw=force?.entries.get("0"),house=team.section.getString("House").trim();
    const owners=house&&!["<none>","none"].includes(house.toLowerCase())?resolveHousePlayers(context,house):[];
    if(!actualOwned(context,a)||!a.isInfantry?.()||owners.length!==1||owners[0]!==a.owner||
        a.owner.isNeutral||a.owner.isObserver||a.owner.isAi||
        // Native Can_Add avoids already entering structures; restrict to one
        // existing exact type in this ordinary house, no recruiter tie.
        a.owner.getOwnedObjects(true).filter((o:any)=>o.name===a.name).length!==1||
        a.isCrashing||a.isPanicked||a.stance!==StanceType.None||a.zone!==ZoneType.Ground||
        !a.unitOrderTrait||!a.moveTrait||a.moveTrait.isDisabled()||
        a.aresGarrisonOccupantTrait?.serializeState?.().buildingId!==undefined||
        specs.length!==1||specs[0].count!==1||specs[0].type!==a.name||
        !force||[...force.entries.keys()].filter(key=>/^\d+$/.test(key)).length!==1||
        String(Array.isArray(raw)?raw.join(","):raw).trim()!=="1,"+a.name||
        map?.isCampaign!==true||map.getSection(team.id)!==team.section||!listed("TeamTypes",team.id)||
        map.getSection(forceName)!==force||!listed("TaskForces",forceName)||
        !map.getSection(scriptName)||!listed("ScriptTypes",scriptName)||
        r?.occupier!==true||!r.occupyWeapon||r.assaulter||r.agent||r.infiltrate||r.engineer||r.saboteur||r.c4||
        a.secondaryWeapon||a.deathWeapon||a.ammoTrait||r.harvester||r.secondary||r.elitePrimary||r.eliteSecondary||r.weaponCount||
        (r.primary?(!a.primaryWeapon||a.primaryWeapon.rules.name!==r.primary):!!a.primaryWeapon)||
        r.deployer||r.deploysInto||r.undeploysInto||r.naval||r.consideredAircraft||r.balloonHover||
        r.spawned||r.slaved||r.isGattling||r.disguiseWhenStill||a.disguiseTrait?.isDisguised?.()||
        a.cloakableTrait||a.transportTrait||r.locomotor!==LocomotorType.Infantry||
        r.movementZone!==MovementZone.Infantry||r.speedType!==SpeedType.Foot)return;
    const weapon=selectGarrisonOccupyWeapon([a]);
    if(!weapon||weapon.id!==a.id||weapon.name!==r.occupyWeapon)return;
    try{if(!context.rules.getWeapon(weapon.name))return;}catch{return;}
    return a;
}
/** Native House::Occupiables admits CanBeOccupied && TechLevel>-1.
 * One exact own roster candidate only, even if another candidate might be
 * currently ineligible; never approximate native distance/retry selection. */
function bunkerHost(context:any,a:any,entryTask?:GarrisonBuildingTask):any|undefined{
    const roster=a.owner.getOwnedObjects(true).filter((o:any)=>o.isBuilding?.()&&o.rules?.canBeOccupied===true);
    if(roster.some((o:any)=>!Number.isSafeInteger(o.rules.techLevel)))return;
    const candidates=roster.filter((o:any)=>o.rules.techLevel>=0);
    const worldRoster=context.world.getAllObjects().filter((o:any)=>o.isBuilding?.()&&o.owner===a.owner&&o.rules?.canBeOccupied===true);
    if(worldRoster.some((o:any)=>!roster.includes(o)||!Number.isSafeInteger(o.rules.techLevel)))return;
    const worldCandidates=worldRoster.filter((o:any)=>o.rules.techLevel>=0);
    if(candidates.length!==1||worldCandidates.length!==1||worldCandidates[0]!==candidates[0])return;
    const host=candidates[0],r=host.rules,f=host.getFoundation?.(),tile=host.tile,g=host.garrisonTrait;
    if(!actualOwned(context,host)||host.owner!==a.owner||host.buildStatus!==BuildStatus.Ready||
        !isOrdinaryGarrisonWeaponHost(host)||!g||!g.canBeOccupied()||g.getOccupantCount()!==0||
        g.getAvailableOccupantSlots()<=0||g.isTemporarilyOccupied()||!g.canAcceptOccupant(a,context)||
        host.healthTrait.getHitPoints()!==host.healthTrait.getMaxHitPoints()||
        r.occupantsPowerBonus||r.aresUrbanCombat!==undefined||r.grinding||r.bunker||r.factory||
        host.factoryTrait||host.transportTrait||host.tankBunkerTrait||host.hospitalTrait||host.tunnelTrait||
        host.primaryWeapon||host.secondaryWeapon||host.invulnerableTrait?.isActive?.()||
        f?.width!==1||f?.height!==1||tile.terrainType!==TerrainType.Clear)return;
    try{
        const state=g.captureState();
        if(state.temporaryOccupation||state.occupantObjectIds.length||(state.trueOwnerPlayerIndex!==undefined&&state.trueOwnerPlayerIndex!==a.owner.playerListIndex))return;
    }catch{return;}
    const all=context.map.tileOccupation.getObjectsOnTile(tile),ground=context.map.getGroundObjectsOnTile(tile);
    if(!Array.isArray(all)||!Array.isArray(ground)||all.length!==ground.length||all.some((o:any,i:number)=>o!==ground[i]))return;
    if(!entryTask&&all.length!==1||entryTask&&(all.length<1||all.length>2))return;
    if(all.filter((o:any)=>o!==a).length!==1||!all.includes(host)||!entryTask&&all.includes(a))return;
    if(entryTask&&all.includes(a)&&a.tile!==tile&&
        !(entryTask.children.length===1&&entryTask.children[0].constructor===MoveInsideTask&&
            (entryTask.children[0] as MoveInsideTask).hasStockTeamEntryReservation(a,host,tile)))return;
    return host;
}
function ordinaryAdmission(context:any,a:any,host:any):boolean{
    const order=new OccupyOrder(context);order.set(a,context.createTarget(host,host.tile));
    return order.isValid()&&order.isAllowed();
}
function settled(a:any):boolean{return canStartStockTeamLoopMove(a)&&!a.guardMode&&!a.guardArea;}
export function canStartStockTeamBattleBunker(context:any,team:ResolvedTeamType,members:readonly any[]):boolean{
    const a=bunkerMember(context,team,members);
    if(!a||!settled(a))return false;
    const host=bunkerHost(context,a);
    return !!host&&ordinaryAdmission(context,a,host);
}
function hasLiveTask(w:Witness):boolean{
    const a=w.actor,world=w.context.world;
    if(a.isDestroyed||a.isDisposed)return false;
    return ((world.hasObjectId(a.id)&&world.getObjectById(a.id)===a)||a.owner?.getOwnedObjectById?.(a.id)===a)&&
        a.unitOrderTrait?.getTasks().includes(w.task);
}
function bound(run:TeamScriptState,w:Witness,actual:unknown):boolean{
    const {context,actor,owner,host,task,team}=w;
    return actual===actor&&context.teamRuntime.isCurrentStockBattleBunkerRun(run)&&
        actor.owner===owner&&host.owner===owner&&bunkerMember(context,team,[actor])===actor&&
        bunkerHost(context,actor,task)===host&&task.target===host&&actor.unitOrderTrait.isIsolatedTask(task)&&
        !task.isCancelling()&&!context.triggers.stockTeamAttackWaypointEvents(actor,host).length;
}
export function tickStockTeamBattleBunker(context:any,run:TeamScriptState,live:readonly any[]):boolean{
    const ref=active.get(run);
    if(ref){
        // The actual GarrisonBuildingTask moves the actor into limbo and
        // adds its genuine occupant; this terminal script emits no flag.
        if(!hasLiveTask(ref))return true;
        if(!bound(run,ref,ref.actor)){ref.task.cancel();return true;}
        return false;
    }
    if(run.battleBunker||run.pc!==0||run.lastOrderTick!==null)return true;
    const team=resolveTeamType(context,run.team),a=team&&bunkerMember(context,team,live);
    if(!a||!canStartStockTeamBattleBunker(context,team!,live))return true;
    const host=bunkerHost(context,a);
    if(!host||!ordinaryAdmission(context,a,host))return true;
    // Do not use OccupyOrder.process here: that is the actual explicit
    // player path and may bind a supported player-order checkpoint codec.
    const task=new GarrisonBuildingTask(context,host);
    const witness:Witness={context,actor:a,owner:a.owner,host,task,team:team!};
    if(!bindStockTeamBattleBunkerGuard(task,actual=>bound(run,witness,actual)))return true;
    a.unitOrderTrait.addTask(task);
    active.set(run,witness);
    run.battleBunker={actor:a.id,owner:a.owner.playerListIndex,host:host.id,issueTick:context.currentTick};
    run.lastOrderTick=context.currentTick;
    return false;
}
export function detachStockTeamBattleBunker(run:TeamScriptState):DetachedStockTeamBattleBunker|undefined{
    const witness=active.get(run);active.delete(run);
    if(!witness||!run.battleBunker||!hasLiveTask(witness))return;
    witness.task.cancel();
    return {witness,state:{...run.battleBunker,team:run.team,instance:run.instance,detachedTick:witness.context.currentTick}};
}
export function isDetachedStockTeamBattleBunkerLive(detached:DetachedStockTeamBattleBunker):boolean{
    return hasLiveTask(detached.witness);
}
export function holdDetachedStockTeamBattleBunker(detached:DetachedStockTeamBattleBunker):boolean{
    if(!hasLiveTask(detached.witness))return false;
    detached.witness.task.cancel();return true;
}
