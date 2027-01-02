import { ObjectType } from "@/engine/type/ObjectType";
import { FactoryType } from "@/game/rules/TechnoRules";
import { QueueStatus } from "@/game/player/production/ProductionQueue";
import { BuildStatus } from "@/game/gameobject/BuildStatus";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { MoveState, CollisionState } from "../trait/MoveTrait";
import { TaskStatus } from "./system/TaskStatus";
import type { TaskStateContext } from "./TaskStateRegistry";
import { isOfflineSoloCampaignReplayOpts } from "@/game/gameopts/CampaignReplayOpts";
import { hasLanCanonicalHashMarker } from "@/game/gameopts/LanCanonicalHashPolicy";
import { YR_ORDINARY_AREA_ARMOR_POLICY } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import { PAID_INFANTRY_ADJACENT_TAIL_EXIT_TASK } from "./PaidInfantryAdjacentTailExitType";

type Cell = { readonly rx: number; readonly ry: number };
export interface PaidInfantryAdjacentTailReleaseReceipt {
    readonly version: 1;
    readonly factory: number;
    readonly member: number;
    readonly owner: number;
    readonly price: number;
    readonly blocker: number;
    readonly tick: number;
    readonly defaultRally: Cell;
    readonly rally: Cell;
    readonly releasedFrom: Cell;
    readonly firstWaypoint: Cell;
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const cell = (p: any): Cell => Object.freeze({ rx: p.rx, ry: p.ry });
const sameCell = (a: any, b: any) => !!a && !!b && a.rx === b.rx && a.ry === b.ry;
const adjacent = (a: any, b: any) => Math.max(Math.abs(a.rx-b.rx),Math.abs(a.ry-b.ry))===1;
const cardinal = (a: any, b: any) => Math.abs(a.rx-b.rx)+Math.abs(a.ry-b.ry)===1;
const finiteVector = (v: any) => Number.isFinite(v?.x) && Number.isFinite(v?.y);
const exactArray = (a: any, b: any[]) => Array.isArray(a) && same(a,b);

function selected(game: any, owner: any): boolean {
    return game?.campaignMode === true && game.soloCampaignSelection === true &&
        game.map?.mapFile?.isCampaign === true &&
        game.rules?.yrOrdinaryAreaArmorPolicy === YR_ORDINARY_AREA_ARMOR_POLICY &&
        game.rules.multiEngineerPolicy === "legacy" && game.rules.npatchEdition === "none" &&
        game.rules.phobosEdition === "none" && isOfflineSoloCampaignReplayOpts(game.gameOpts) &&
        !hasLanCanonicalHashMarker(game.gameOpts) && owner === game.getSoloCampaignHuman?.() &&
        !!owner?.mapHouse && !owner.isAi && !owner.isNeutral && !owner.isObserver &&
        Number.isSafeInteger(owner.playerListIndex) && owner.playerListIndex >= 0 &&
        game.getAllPlayers?.()[owner.playerListIndex] === owner &&
        [0,1,2].includes(game.rules.general.closeEnough);
}
function real(game: any, o: any): boolean {
    return Number.isSafeInteger(o?.id) && o.id >= 0 && o.isSpawned === true &&
        !o.isDestroyed && !o.isDisposed && !o.limboData &&
        game.world.hasObjectId(o.id) && game.world.getObjectById(o.id) === o &&
        o.owner?.getOwnedObjectById?.(o.id) === o;
}
function ordinaryFoot(game: any, actor: any): boolean {
    return real(game,actor) && actor.isInfantry?.() === true &&
        actor.zone === ZoneType.Ground && !actor.onBridge && actor.rules?.locomotor === LocomotorType.Infantry &&
        actor.rules.movementZone === MovementZone.Infantry && actor.rules.speedType === SpeedType.Foot &&
        !actor.rules.consideredAircraft && actor.healthTrait?.health === 100 &&
        !actor.moveTrait?.isDisabled?.() && !actor.mindControllableTrait?.isActive?.() &&
        !actor.mindControllerTrait?.isActive?.();
}
function ground(game: any, point: any): boolean {
    return !!point && game.map.tiles.getByMapCoords(point.rx,point.ry) === point &&
        game.map.mapBounds.isWithinBounds(point) && game.map.getTileZone(point) === ZoneType.Ground &&
        !game.map.tileOccupation.getBridgeOnTile(point);
}
function occupiedExactly(game: any, tile: any, bodies: any[]): boolean {
    const actual = game.map.tileOccupation.getObjectsOnTile(tile);
    return actual.length === bodies.length && bodies.every(b => actual.includes(b));
}
function clearGeometry(game: any, actor: any, host: any, point: any, price: number | undefined) {
    const owner = actor?.owner, trait = host?.factoryTrait;
    if (!selected(game,owner) || !ordinaryFoot(game,actor) || !real(game,host) || host.owner !== owner ||
        !Number.isSafeInteger(price) || price! <= 0 || actor.purchaseValue !== price ||
        !host.isBuilding?.() || host.buildStatus !== BuildStatus.Ready || host.healthTrait?.health !== 100 ||
        host.warpedOutTrait?.isActive?.() || host.rules.deployTime || !host.unitOrderTrait?.isIdle?.() ||
        trait?.type !== FactoryType.InfantryType || trait.isCloningVats || host.rules.cloning ||
        host.getFoundation().custom || host.getFoundation().width !== 1 || host.getFoundation().height !== 1 ||
        !ground(game,host.tile) || !ground(game,point) || point === host.tile ||
        trait.unitIsInsideFactory(actor,host,game) || !trait.unitHasClearedFactory(actor,host,game)) return undefined;
    const def = host.rallyTrait?.getRallyPoint();
    if (!ground(game,def) || trait.computeDefaultRallyPoint(host,FactoryType.InfantryType,game.map) !== def ||
        !cardinal(def,host.tile) || point === def || !adjacent(point,def) ||
        game.map.terrain.getPassableSpeed(point,actor.rules.speedType,true,false) <= 0 ||
        !occupiedExactly(game,host.tile,[host])) return undefined;
    const occupants = game.map.tileOccupation.getObjectsOnTile(def);
    const blocker = occupants[0];
    const blockers = game.map.terrain.findObstacles({tile:def,onBridge:undefined},actor);
    if (occupants.length!==1 || blocker === actor || !ordinaryFoot(game,blocker) || blocker.owner!==owner ||
        blocker.tile!==def || !blocker.unitOrderTrait?.isIdle?.() ||
        blockers.length!==1 || blockers[0].obj!==blocker) return undefined;
    const production = owner.production, queue = production?.getQueueForFactory(FactoryType.InfantryType);
    const built = owner.getUnitsBuilt(ObjectType.Infantry), credits = owner.credits;
    if (!queue || queue.currentSize!==0 || queue.status!==QueueStatus.Idle ||
        production.getPrimaryFactory(FactoryType.InfantryType)!==host ||
        production.usesAresFactoryRouting?.(actor.rules) ||
        owner.getOwnedObjects(true).some((o:any)=>o.factoryTrait?.isCloningVats) ||
        !Number.isSafeInteger(built) || built<=0 || !Number.isSafeInteger(credits) || credits<0) return undefined;
    return { def, blocker, built, credits, queue:queue.captureState() };
}

/** No generic MoveTask or early release support. These are the exact
 * common flags and binding of the actual original marked two-leg exit. */
function commonPath(state: any, actor: any): boolean {
    const opt=state?.options, move=actor.moveTrait.captureState();
    return state?.status===TaskStatus.Running && state.blocking===true &&
        state.waitingForChildrenToFinish===false && state.preventLanding===true &&
        state.isAttackMove===false && state.toBridge===false && exactArray(state.children,[]) &&
        !!opt && opt.allowOutOfBoundsTarget===false && opt.forceMove===false &&
        opt.forceWaitOnPathBlocked===false && opt.targetOffset===undefined &&
        opt.maxExpandedPathNodes===null && opt.stopOnBlockerId===null &&
        exactArray(opt.pathFinderIgnoredBlockerIds,[]) && exactArray(state.blockedPathNodes,[]) &&
        exactArray(state.unreachableTargets,[]) &&
        [state.needsPathUpdate,state.targetChangeRequested,state.allObstaclesAreBlockers,
            state.pushTried,state.cancelProcessed,state.cancelRepositionPending].every(v=>v===false) &&
        state.inPlanningForTicks===null && finiteVector(state.targetOffset) &&
        finiteVector(state.destinationLeptons) && finiteVector(state.currentWaypointLeptons) &&
        move.disabled===false && move.collisionState===CollisionState.Resolved &&
        move.moveState===MoveState.Moving && move.locomotorKind==="foot" &&
        state.plainMoveState?.version===1 && state.plainMoveState.actor===actor.id &&
        state.plainMoveState.useChildTargetLines===false &&
        state.plainMoveState.binding?.hasPath===true &&
        state.plainMoveState.binding.hasPreviewPlan===false &&
        state.plainMoveState.binding.sharedLinePath===true &&
        state.targetLinesConfig?.isRecalc===false &&
        exactArray(state.targetLinesConfig.pathNodes,state.path) &&
        exactArray(state.plainMoveState.blockedLayers,[]);
}
function footPause(move: any, allowed: number[]): boolean {
    const locomotion=move.locomotorState;
    return !!locomotion && allowed.includes(locomotion.endPauseFrames) &&
        finiteVector(locomotion.currentMoveDirection) && finiteVector(locomotion.distanceToWaypoint);
}

/** Only invoked during the real factory release callback with the exact
 * marked task and original node; no checkpoint inference creates this. */
export function captureAdjacentInfantryRelease(game: any, actor: any, host: any, price: number|undefined,
    point:any, node:any, state:any): PaidInfantryAdjacentTailReleaseReceipt|undefined {
    const basis=clearGeometry(game,actor,host,point,price);
    if (!basis || !host.factoryTrait.captureClearedPaidInfantryAdjacentRelease?.(host,actor,game,point,node) ||
        !occupiedExactly(game,point,[]) || !ground(game,actor.tile) ||
        actor.tile===basis.def || actor.tile===point || !adjacent(host.tile,actor.tile) ||
        !occupiedExactly(game,actor.tile,[actor]) || !commonPath(state,actor) ||
        state.cancellable!==false || state.preventOpportunityFire!==true ||
        state.options.strictCloseEnough!==true || state.options.closeEnoughTiles!==0 ||
        !exactArray(state.options.ignoredBlockerIds,[host.id]) || !sameCell(state.targetTile,point) ||
        !Array.isArray(state.path) || state.path.length!==2 || !sameCell(state.path[0],point) ||
        !exactArray(state.pathOnBridge,[false,false])) return undefined;
    const waypoint=game.map.tiles.getByMapCoords(state.path[1].rx,state.path[1].ry);
    const binding=state.plainMoveState.binding, move=actor.moveTrait.captureState();
    if (!ground(game,waypoint) || waypoint===basis.def || waypoint===host.tile ||
        !cardinal(waypoint,point) || !cardinal(waypoint,actor.tile) ||
        !occupiedExactly(game,waypoint,[actor]) ||
        binding.waypointIndex!==1 || !exactArray(binding.layers,["unset","unset"]) ||
        !exactArray(state.plainMoveState.lineLayers,["unset","unset"]) ||
        !exactArray(binding.reservedIndices,[1]) ||
        move.pathIdentity?.waypointReservationIndex!==0 ||
        !exactArray(move.pathIdentity?.reservationLayers,["unset"]) ||
        move.pathIdentity.waypointLayer!=="unset" ||
        move.reservedPathNodes.length!==1 || !sameCell(move.reservedPathNodes[0],waypoint) ||
        !sameCell(move.currentWaypoint,waypoint) || !footPause(move,[1]) ||
        !Number.isSafeInteger(game.currentTick) || game.currentTick<0) return undefined;
    return Object.freeze({version:1,factory:host.id,member:actor.id,owner:actor.owner.playerListIndex,
        price:price!,blocker:basis.blocker.id,tick:game.currentTick,defaultRally:cell(basis.def),
        rally:cell(point),releasedFrom:cell(actor.tile),firstWaypoint:cell(waypoint)});
}

/** Independently replayed final tail only. The receipt already belongs to
 * the original marked task. The actual factory remains Idle. */
export function captureAdjacentInfantryTailIdentity(game:any,actor:any,host:any,price:number|undefined,
    point:any,receipt:PaidInfantryAdjacentTailReleaseReceipt|undefined) {
    const basis=clearGeometry(game,actor,host,point,price);
    if(!basis||!receipt||receipt.version!==1||receipt.factory!==host.id||receipt.member!==actor.id||
        receipt.owner!==actor.owner.playerListIndex||receipt.price!==price||receipt.blocker!==basis.blocker.id||
        !Number.isSafeInteger(receipt.tick)||receipt.tick<0||receipt.tick>=game.currentTick||
        !sameCell(receipt.defaultRally,basis.def)||!sameCell(receipt.rally,point)||
        actor.tile!==point||!occupiedExactly(game,point,[actor])||
        !Number.isSafeInteger(receipt.releasedFrom?.rx)||!Number.isSafeInteger(receipt.releasedFrom?.ry)||
        !Number.isSafeInteger(receipt.firstWaypoint?.rx)||!Number.isSafeInteger(receipt.firstWaypoint?.ry))return undefined;
    const from=game.map.tiles.getByMapCoords(receipt.releasedFrom.rx,receipt.releasedFrom.ry),
        waypoint=game.map.tiles.getByMapCoords(receipt.firstWaypoint.rx,receipt.firstWaypoint.ry);
    if(!ground(game,from)||!ground(game,waypoint)||!adjacent(host.tile,from)||
        !cardinal(from,waypoint)||!cardinal(waypoint,point)||
        !occupiedExactly(game,from,[])||!occupiedExactly(game,waypoint,[]))return undefined;
    const delivery=host.factoryTrait.captureReleasedPaidInfantryAdjacentTail?.(host,actor,game,point);
    if(!delivery)return undefined;
    return {actor:actor.id,host:host.id,price,phase:"released-adjacent-final-tail",releaseReceipt:receipt,
        delivery,built:basis.built,credits:basis.credits,queue:basis.queue};
}
export function supportedAdjacentInfantryTailPath(state:any,actor:any,host:any,game:any):boolean {
    const receipt=state?.releaseReceipt,point=actor.tile,move=actor.moveTrait.captureState();
    if(state?.type!==PAID_INFANTRY_ADJACENT_TAIL_EXIT_TASK||state.version!==1||
        state.actor!==actor.id||state.host!==host.id||!receipt||!sameCell(receipt.rally,point)||
        state.ignoredBlockersAbsent!==true||state.pathFinderIgnoredBlockersAbsent!==true||
        !commonPath(state,actor)||state.cancellable!==true||state.preventOpportunityFire!==false||
        state.options.strictCloseEnough!==false||state.options.closeEnoughTiles!==game.rules.general.closeEnough||
        ![0,1,2].includes(state.options.closeEnoughTiles)||!exactArray(state.options.ignoredBlockerIds,[])||
        !sameCell(state.targetTile,point)||!Array.isArray(state.path)||state.path.length!==1||
        !sameCell(state.path[0],point)||!exactArray(state.pathOnBridge,[false]))return false;
    const binding=state.plainMoveState.binding;
    return binding.waypointIndex===0&&exactArray(binding.layers,["unset"])&&
        exactArray(binding.reservedIndices,[])&&exactArray(state.plainMoveState.lineLayers,["unset"])&&
        move.reservedPathNodes.length===0&&move.pathIdentity?.waypointReservationIndex===-1&&
        exactArray(move.pathIdentity.reservationLayers,[])&&move.pathIdentity.waypointLayer==="unset"&&
        sameCell(move.currentWaypoint,point)&&footPause(move,[0,1]);
}
export function validateAdjacentInfantryTail(payload:any,context:TaskStateContext,actor:any,host:any):void {
    const order=context.checkpointOrders as any, identity=captureAdjacentInfantryTailIdentity(
        context.game,actor,host,payload?.price,actor.tile,payload?.releaseReceipt);
    if(!identity||!same(identity.releaseReceipt,payload?.releaseReceipt)||!same(identity.delivery,payload?.delivery)||
        !same(identity.queue,payload?.queue)||identity.phase!==payload?.phase||identity.built!==payload?.built||
        identity.credits!==payload?.credits||order?.version!==2||!Array.isArray(order.orders)||order.orders.length||
        !Array.isArray(order.tasks)||order.tasks.length!==1||order.tasks[0]!==payload||
        order.waypointPath!==null||order.currentWaypointIndex!==null||
        !supportedAdjacentInfantryTailPath(payload,actor,host,context.game))throw Error("Invalid paid infantry adjacent tail checkpoint");
}
