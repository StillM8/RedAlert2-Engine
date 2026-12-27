import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
import { Task } from "@/game/gameobject/task/system/Task";
import { ScatterPositionHelper } from "@/game/gameobject/unit/ScatterPositionHelper";
import { registerTaskStateFactory, captureTaskCell, validateTaskCell, type TaskStateContext } from "./TaskStateRegistry";
import { TurnTask } from "./TurnTask";
import { MoveState, CollisionState } from "../trait/MoveTrait";
import { FacingUtil } from "../unit/FacingUtil";
import { Coords } from "@/game/Coords";
import { Vector2 } from "@/game/math/Vector2";
import { TaskStatus } from "./system/TaskStatus";
import { ZoneType } from "../unit/ZoneType";
import { MovementZone } from "@/game/type/MovementZone";
export class ScatterTask extends Task {
    private game: any;
    private target: any;
    private options: any;
    private checkpointActor?: any;
    constructor(game: any, target?: any, options?: any, private readonly playerOrder = false) {
        super();
        this.game = game;
        this.target = target;
        this.options = options;
    }
    static forPlayerOrder(game: any, target: any): ScatterTask {
        return new ScatterTask(game, target, undefined, true);
    }
    private static supportsActor(actor: any): boolean {
        return Number.isSafeInteger(actor?.id) && actor.id >= 0 && actor.isSpawned &&
            !actor.isDestroyed && !actor.isDisposed && (actor.isInfantry?.() || actor.isVehicle?.()) &&
            actor.zone === ZoneType.Ground && !actor.onBridge && actor.rules?.movementZone !== MovementZone.Fly;
    }
    private static supportsDestination(game: any, tile: any): boolean {
        return !!game?.map && !!tile && game.map.tiles.getByMapCoords(tile.rx, tile.ry) === tile &&
            game.map.mapBounds.isWithinBounds(tile) && !game.map.tileOccupation.getBridgeOnTile(tile) &&
            game.map.getTileZone(tile) === ZoneType.Ground;
    }
    private static supportsTurn(child: any, actor: any, cell: {rx:number;ry:number}): boolean {
        // The ordinary Drive locomotor's initial, stationary waypoint turn.
        // Do not adopt turns on curved/replanned routes, a different target,
        // a reserved moving waypoint, or an arbitrary nested task graph.
        const turn = child.children?.[0], binding = child.plainMoveState?.binding;
        if (!actor.isVehicle?.() || child.children.length !== 1 || turn?.type !== "turn" ||
            (turn.status !== TaskStatus.NotStarted && turn.status !== TaskStatus.Running) ||
            turn.cancellable !== false || turn.blocking !== true || turn.waitingForChildrenToFinish !== false ||
            turn.preventOpportunityFire !== true || turn.preventLanding !== true || turn.isAttackMove !== false ||
            !Array.isArray(turn.children) || turn.children.length !== 0 ||
            !Number.isFinite(turn.direction) || turn.direction < 0 || turn.direction >= 360 ||
            !Number.isFinite(actor.direction) || actor.direction < 0 || actor.direction >= 360 ||
            !Number.isFinite(actor.spinVelocity) || !Number.isFinite(actor.rules?.rot) || actor.rules.rot <= 0 ||
            (turn.status === TaskStatus.NotStarted && (actor.direction === turn.direction || actor.spinVelocity !== 0)) ||
            (turn.status === TaskStatus.Running && actor.direction !== turn.direction && Math.abs(actor.spinVelocity) !== actor.rules.rot) ||
            (turn.status === TaskStatus.Running && actor.direction === turn.direction &&
                actor.spinVelocity !== 0 && Math.abs(actor.spinVelocity) !== actor.rules.rot) ||
            !Array.isArray(child.path) || child.path.length !== 1 || child.path[0]?.rx !== cell.rx || child.path[0]?.ry !== cell.ry ||
            binding?.waypointIndex !== 0 || !Array.isArray(binding.reservedIndices) || binding.reservedIndices.length !== 0)
            return false;
        const move = actor.moveTrait?.captureState?.(), state = move?.locomotorState as any;
        const pos = actor.position?.getMapPosition?.(), offset = child.targetOffset;
        const expectedWaypoint = offset && {x:cell.rx*Coords.LEPTONS_PER_TILE+offset.x,y:cell.ry*Coords.LEPTONS_PER_TILE+offset.y};
        const sameVector=(a:any,b:any)=>!!a&&!!b&&Number.isFinite(a.x)&&Number.isFinite(a.y)&&a.x===b.x&&a.y===b.y;
        if (move?.locomotorKind !== "drive" || move.moveState !== MoveState.PlanMove || move.collisionState !== CollisionState.Resolved ||
            move.disabled !== false || move.velocity?.x !== 0 || move.velocity?.y !== 0 || move.velocity?.z !== 0 ||
            !Array.isArray(move.reservedPathNodes) || move.reservedPathNodes.length !== 0 ||
            move.currentWaypoint?.rx !== cell.rx || move.currentWaypoint?.ry !== cell.ry ||
            move.currentWaypoint?.onBridge !== false || !sameVector(offset,actor.position?.computeSubCellOffset?.(0)) ||
            // DriveLocomotor.WaypointType.Single is the one direct waypoint.
            !state || state.currentWaypointType !== 4 || state.moveOnCurve !== false || state.currentSpeed !== 0 ||
            state.distanceTravelled !== 0 || state.carryOverDistance !== 0 || !sameVector(state.initialPosition,pos) ||
            !sameVector(child.currentWaypointLeptons,expectedWaypoint) || !sameVector(child.destinationLeptons,expectedWaypoint)) return false;
        const delta = new Vector2(expectedWaypoint.x-pos.x,expectedWaypoint.y-pos.y);
        return delta.length() > 0 && state.totalDistanceToTravel === delta.length() &&
            turn.direction === FacingUtil.fromMapCoords(delta);
    }
    private static supportsChild(child: any, actor: any, cell: {rx:number;ry:number}, version:1|2): boolean {
        // A player-order Scatter creates exactly one plain, ground MoveTask.
        // Do not adopt autonomous options, retargeted routes, bridge paths,
        // waiting/attack child graphs or incomplete older MoveTask payloads.
        const opt = child?.options, plain = child?.plainMoveState;
        const groundLayer = (l: any) => ["unset","absent","null",false].includes(l);
        const layers = plain?.binding?.layers;
        return child?.type === "move" && child.status === TaskStatus.Running &&
            child.isAttackMove === false && Array.isArray(child.children) &&
            (version===1?child.children.length===0:ScatterTask.supportsTurn(child,actor,cell)) &&
            child.targetTile?.rx === cell.rx && child.targetTile?.ry === cell.ry && child.toBridge === false &&
            plain?.version === 1 && plain.actor === actor.id && plain.binding?.hasPath === true &&
            plain.binding?.hasPreviewPlan === false && Array.isArray(layers) && layers.every(groundLayer) &&
            Array.isArray(child.path) && child.path.length > 0 && child.path.length === layers.length &&
            Array.isArray(child.pathOnBridge) && child.pathOnBridge.every((onBridge:any)=>onBridge === false) &&
            Array.isArray(plain.lineLayers) && plain.lineLayers.every(groundLayer) &&
            Array.isArray(plain.blockedLayers) && plain.blockedLayers.length === 0 &&
            Array.isArray(child.blockedPathNodes) && child.blockedPathNodes.length === 0 &&
            Array.isArray(child.unreachableTargets) && child.unreachableTargets.length === 0 &&
            [child.needsPathUpdate,child.targetChangeRequested,child.allObstaclesAreBlockers,child.pushTried,
                child.cancelProcessed,child.cancelRepositionPending].every(flag=>flag===false) &&
            opt?.closeEnoughTiles === 0 && opt.allowOutOfBoundsTarget === false && opt.forceMove === false &&
            opt.strictCloseEnough === false && opt.forceWaitOnPathBlocked === false && opt.targetOffset === undefined &&
            opt.maxExpandedPathNodes === null && opt.stopOnBlockerId === null &&
            Array.isArray(opt.ignoredBlockerIds) && opt.ignoredBlockerIds.length === 0 &&
            Array.isArray(opt.pathFinderIgnoredBlockerIds) && opt.pathFinderIgnoredBlockerIds.length === 0;
    }
    getDeterministicState(): Record<string, unknown> {
        const base = super.getDeterministicState(), actor = this.checkpointActor, cell = captureTaskCell(this.target?.tile);
        if (!this.playerOrder || this.options !== undefined || this.status !== TaskStatus.Running ||
            !ScatterTask.supportsActor(actor) || this.target?.toBridge !== false || !cell ||
            !ScatterTask.supportsDestination(this.game, this.target.tile) ||
            this.children.length !== 1 || this.children[0].constructor !== MoveTask) return base;
        const move=this.children[0] as MoveTask, version=move.children.length===0?1:2;
        if(version===2&&(move.children.length!==1||move.children[0].constructor!==TurnTask))return base;
        if(!ScatterTask.supportsChild((base.children as any[])[0], actor, cell,version))return base;
        // Preserve the qualified v1 descriptor after the turn finishes; v2
        // describes only a known, already-registered stationary TurnTask.
        return {...base, type:"player-ground-scatter", version, actor:actor.id, targetTile:cell, toBridge:false};
    }
    static fromState(payload: any, context: TaskStateContext): ScatterTask {
        const actor = context.gameObject;
        if ((payload?.version !== 1 && payload?.version !== 2) || payload.status !== TaskStatus.Running || payload.toBridge !== false ||
            !ScatterTask.supportsActor(actor) || payload.actor !== actor.id ||
            context.resolveObjectById?.(payload.actor) !== actor ||
            payload.cancellable !== true || payload.blocking !== true || payload.waitingForChildrenToFinish !== false ||
            payload.preventOpportunityFire !== true || payload.preventLanding !== true || payload.isAttackMove !== false)
            throw Error("Invalid player ground scatter checkpoint");
        const cell = validateTaskCell(payload.targetTile, "scatter target"), tile = context.resolveTile?.(cell.rx,cell.ry);
        if (!ScatterTask.supportsDestination(context.game,tile) ||
            !Array.isArray(payload.children) || payload.children.length !== 1 ||
            !ScatterTask.supportsChild(payload.children[0], actor, cell,payload.version))
            throw Error("Invalid scatter destination or ordinary child");
        // Registry restores the independently validated child detached, then
        // publishes the order queue. It does not call onStart, select another
        // random tile, or draw from the PRNG.
        const task = ScatterTask.forPlayerOrder(context.game,{tile,toBridge:false});
        task.checkpointActor = actor;
        return task;
    }
    onStart(unit: any): void {
        if(this.playerOrder) this.checkpointActor = unit;
        if (!unit.moveTrait.isDisabled() &&
            unit.rules.movementZone !== MovementZone.Fly) {
            let tile: any, toBridge: boolean;
            if (this.target) {
                ({ tile, toBridge } = this.target);
            }
            else {
                const position = new ScatterPositionHelper(this.game)
                    .findPositions([unit], this.options)
                    .get(unit);
                if (!position)
                    return;
                tile = position.tile;
                toBridge = !!position.onBridge;
            }
            this.children.push(new MoveTask(this.game, tile, toBridge, {
                closeEnoughTiles: 0,
                ignoredBlockers: this.options?.ignoredBlockers,
            }));
        }
    }
    onTick(unit: any): boolean {
        return true;
    }
}

registerTaskStateFactory("player-ground-scatter",ScatterTask.fromState);
