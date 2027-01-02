import { Task } from "@/game/gameobject/task/system/Task";
import { INFANTRY_SUB_CELLS } from "@/game/gameobject/unit/InfantryConstants";
import { MovementZone } from "@/game/type/MovementZone";
import { LocomotorType } from "@/game/type/LocomotorType";
import { captureGroundLocomotorKind } from "@/game/gameobject/locomotor/GroundLocomotorCheckpoint";
import { captureMovePathLayer, resolveMovePathNode, sameMovePathNode } from "@/game/gameobject/trait/MovePathIdentity";
import { findIndexReverse, findReverse } from "@/util/array";
import { SpeedType } from "@/game/type/SpeedType";
import { MoveState, CollisionState, MoveResult } from "@/game/gameobject/trait/MoveTrait";
import { WaitTicksTask } from "@/game/gameobject/task/system/WaitTicksTask";
import { MoveAsideTask } from "@/game/gameobject/task/move/MoveAsideTask";
import { MovePositionHelper } from "@/game/gameobject/unit/MovePositionHelper";
import { RadialTileFinder } from "@/game/map/tileFinder/RadialTileFinder";
import { RangeHelper } from "@/game/gameobject/unit/RangeHelper";
import AppLogger from "@/util/logger";
const Logger = AppLogger;
import { Coords } from "@/game/Coords";
import { TaskStatus } from "@/game/gameobject/task/system/TaskStatus";
import { getZoneType, ZoneType } from "@/game/gameobject/unit/ZoneType";
import { LocomotorFactory } from "@/game/gameobject/locomotor/LocomotorFactory";
import { RandomTileFinder } from "@/game/map/tileFinder/RandomTileFinder";
import { ObjectTeleportEvent } from "@/game/event/ObjectTeleportEvent";
import { NotifyTeleport } from "@/game/gameobject/trait/interface/NotifyTeleport";
import { PowerupType } from "@/game/type/PowerupType";
import { ScatterTask } from "@/game/gameobject/task/ScatterTask";
import { VeteranAbility } from "@/game/gameobject/unit/VeteranAbility";
import { Vector2 } from "@/game/math/Vector2";
import type { Game } from "@/game/Game";
import type { Tile } from "@/game/map/Tile";
import type { GameObject } from "@/game/gameobject/GameObject";
import type { Bridge } from "@/game/gameobject/Bridge";
import type { Unit } from "@/game/gameobject/Unit";
import type { Locomotor } from "@/game/gameobject/locomotor/Locomotor";
import type { Weapon } from "@/game/gameobject/Weapon";
import { Target } from "@/game/Target";
import {
    captureTaskCell,
    captureTaskCells,
    registerTaskStateFactory,
    restoreTaskCells,
    validateTaskCell,
    validateTaskCells,
    type TaskStateContext,
} from "@/game/gameobject/task/TaskStateRegistry";
const VELOCITY_FACTOR = 1.5;
const MAX_PLANNING_TICKS = 200;
const WAIT_TICKS = 40;
const MAX_UNREACHABLE_TARGETS = 5;
interface MoveOptions {
    targetOffset?: Vector2;
    allowOutOfBoundsTarget?: boolean;
    forceMove?: boolean;
    strictCloseEnough?: boolean;
    closeEnoughTiles?: number;
    ignoredBlockers?: GameObject[];
    pathFinderIgnoredBlockers?: GameObject[];
    maxExpandedPathNodes?: number;
    stopOnBlocker?: GameObject;
    forceWaitOnPathBlocked?: boolean;
}
interface PathNode {
    tile: Tile;
    onBridge?: Bridge;
}
interface BlockedPathNode {
    node: PathNode;
    obj: GameObject;
}
interface GroundPathPlan {
    path: PathNode[];
    ignoredBlockers: GameObject[];
    blockedPathNodes: BlockedPathNode[];
}
interface TargetLinesConfig {
    pathNodes: PathNode[];
    isRecalc?: boolean;
}
interface UnreachableTarget {
    tile: Tile;
    toBridge: boolean;
}
export class MoveTask extends Task {
    /** Used by MoveTrait without importing this module back into its state tracker. */
    public readonly isMoveTask = true;
    protected game: Game;
    protected targetTile: Tile;
    protected toBridge: boolean;
    protected options?: MoveOptions;
    public preventOpportunityFire = false;
    private logger: typeof Logger;
    private destinationLeptons: Vector2;
    private currentWaypointLeptons: Vector2;
    private needsPathUpdate = false;
    private targetChangeRequested = false;
    private allObstaclesAreBlockers = false;
    private blockedPathNodes: BlockedPathNode[] = [];
    private unreachableTargets: UnreachableTarget[] = [];
    private pushTried = false;
    private cancelProcessed = false;
    private cancelRepositionPending = false;
    private targetLinesConfig: TargetLinesConfig;
    private path?: PathNode[];
    private groundPathPlan?: GroundPathPlan;
    private targetOffset?: Vector2;
    private inPlanningForTicks?: number;
    /** Only exact ordinary MoveTask checkpoints use this actor binding. */
    private checkpointActor?: Unit;
    constructor(game: Game, targetTile: Tile, toBridge: boolean, options?: MoveOptions) {
        super();
        this.game = game;
        this.targetTile = targetTile;
        this.toBridge = toBridge;
        this.options = options;
        this.logger = AppLogger.get("move") as any;
        this.destinationLeptons = new Vector2();
        this.currentWaypointLeptons = new Vector2();
        this.targetLinesConfig = { pathNodes: [] };
    }
    duplicate(): MoveTask {
        return new MoveTask(this.game, this.targetTile, this.toBridge, this.options);
    }
    /**
     * Stable type id used by the task-state registry. A moving unit's live path,
     * planning latches, and cell targets all change what it does next, so this
     * task participates in the checkpoint rather than staying unclassified.
     */
    public readonly deterministicType: string = "move";

    /**
     * Path, planning latches, and cell targets are all map-coordinate data, so
     * they cross worlds without reference identity. Object references in the
     * options (ignored blockers, a stop-on blocker) are stored by stable id.
     */
    getDeterministicState(): Record<string, unknown> {
        const base = {
            ...super.getDeterministicState(),
            targetTile: captureTaskCell(this.targetTile),
            toBridge: this.toBridge,
            options: this.options
                ? {
                    targetOffset: this.options.targetOffset
                        ? { x: this.options.targetOffset.x, y: this.options.targetOffset.y }
                        : undefined,
                    allowOutOfBoundsTarget: this.options.allowOutOfBoundsTarget === true,
                    forceMove: this.options.forceMove === true,
                    strictCloseEnough: this.options.strictCloseEnough === true,
                    closeEnoughTiles: this.options.closeEnoughTiles ?? null,
                    ignoredBlockerIds: (this.options.ignoredBlockers ?? [])
                        .map(blocker => blocker?.id)
                        .filter((id: any) => Number.isSafeInteger(id)),
                    pathFinderIgnoredBlockerIds: (this.options.pathFinderIgnoredBlockers ?? [])
                        .map(blocker => blocker?.id)
                        .filter((id: any) => Number.isSafeInteger(id)),
                    maxExpandedPathNodes: this.options.maxExpandedPathNodes ?? null,
                    stopOnBlockerId: Number.isSafeInteger(this.options.stopOnBlocker?.id)
                        ? this.options.stopOnBlocker.id
                        : null,
                    forceWaitOnPathBlocked: this.options.forceWaitOnPathBlocked === true,
                }
                : null,
            destinationLeptons: { x: this.destinationLeptons.x, y: this.destinationLeptons.y },
            currentWaypointLeptons: { x: this.currentWaypointLeptons.x, y: this.currentWaypointLeptons.y },
            needsPathUpdate: this.needsPathUpdate,
            targetChangeRequested: this.targetChangeRequested,
            allObstaclesAreBlockers: this.allObstaclesAreBlockers,
            blockedPathNodes: this.blockedPathNodes
                .map(entry => ({
                    cell: captureTaskCell(entry.node?.tile),
                    onBridge: !!entry.node?.onBridge,
                    objectId: Number.isSafeInteger(entry.obj?.id) ? entry.obj.id : null,
                }))
                .filter(entry => entry.cell !== null),
            unreachableTargets: this.unreachableTargets.map(entry => ({
                cell: captureTaskCell(entry.tile),
                toBridge: entry.toBridge,
            })),
            pushTried: this.pushTried,
            cancelProcessed: this.cancelProcessed,
            cancelRepositionPending: this.cancelRepositionPending,
            path: captureTaskCells(this.path?.map(node => node.tile)),
            pathOnBridge: (this.path ?? []).map(node => !!node.onBridge),
            targetOffset: this.targetOffset ? { x: this.targetOffset.x, y: this.targetOffset.y } : null,
            inPlanningForTicks: this.inPlanningForTicks ?? null,
            targetLinesConfig: this.targetLinesConfig
                ? {
                    pathNodes: captureTaskCells(this.targetLinesConfig.pathNodes.map(node => node.tile)),
                    isRecalc: this.targetLinesConfig.isRecalc === true,
                }
                : null,
        };
        // A subclass with additional behavior must opt into its own codec;
        // the ordinary movement factory cannot correctly replace it.
        if(this.constructor!==MoveTask) return {...base,type:this.deterministicType==="move"?"unclassified-move-subclass":this.deterministicType};
        return this.captureBoundOrdinaryPath(base);
    }

    /** A specialized task may explicitly reuse the exact ordinary ground path
     * binding only after it supplies and validates its own separate behavior
     * descriptor. This does not classify other MoveTask subclasses. */
    protected captureBoundOrdinaryPath(base:any,expectedActor?:Unit):Record<string,unknown>{
        const actor=this.checkpointActor;
        if(expectedActor&&actor!==expectedActor)return {...base,type:"unclassified-plain-move"};
        if(!actor) return base; // unstarted ordinary movement/old descriptor
        const binding=this.capturePathBinding(actor);
        if(!this.supportsPlainCheckpoint(actor)||binding.hasPreviewPlan||
            ((this.isRunning()||this.isCancelling())&&!actor.moveTrait.locomotor)||
            base.path.length!==(this.path?.length??0)||base.blockedPathNodes.length!==this.blockedPathNodes.length)
            return {...base,type:"unclassified-plain-move"};
        binding.layers=(this.path??[]).map(captureMovePathLayer);
        return {...base,plainMoveState:{version:1,actor:actor.id,binding,
            lineLayers:this.targetLinesConfig.pathNodes.map(captureMovePathLayer),
            blockedLayers:this.blockedPathNodes.map(entry=>captureMovePathLayer(entry.node)),
            useChildTargetLines:this.useChildTargetLines}};
    }

    /** A specialized codec may retain a separate, concrete node only when
     * it is not one of the ordinary restored movement aliases. Read only. */
    protected isIndependentCheckpointNode(node:any,actor:any):boolean {
        const move=actor?.moveTrait as any;
        return !!node&&!!move&&!(this.path??[]).includes(node)&&
            !this.targetLinesConfig.pathNodes.includes(node)&&move.currentWaypoint!==node&&
            !(move.reservedPathNodes??[]).includes(node);
    }

    private supportsPlainCheckpoint(actor: any): boolean {
        // The legacy scalar locomotor codec cannot create curved steering
        // graphs or aerial/teleport task state. Keep those explicitly open.
        const locomotor=actor?.moveTrait?.locomotor;
        return !!actor && Number.isSafeInteger(actor.id) && actor.id>=0 && actor.rules?.movementZone!==MovementZone.Fly &&
            [LocomotorType.Vehicle,LocomotorType.Infantry,LocomotorType.Mech].includes(actor.rules?.locomotor) &&
            captureGroundLocomotorKind(actor,locomotor)!==undefined;
    }

    /** The actor's movement trait has already restored exact nodes. Bind
     * this ordinary route to those references, rather than synthesizing
     * independent copies with the same coordinates. No published order
     * queue or trait is mutated until the detached task validates. */
    restorePlainCheckpoint(payload:any,context:TaskStateContext):void {
        const plain=payload.plainMoveState,actor=context.gameObject as Unit;
        if(!plain){
            if(context.strict!==false && actor?.moveTrait &&
                (payload.status===TaskStatus.Running||payload.status===TaskStatus.Cancelling||payload.path?.length))
                throw Error("Cannot restore legacy in-flight ordinary movement without path identity");
            // A never-started legacy move with no path has no live references.
            if(!payload.path?.length && actor?.moveTrait) this.path=undefined;
            return;
        }
        if(plain.version!==1 || !Number.isSafeInteger(plain.actor) || plain.actor!==actor?.id ||
            context.resolveObjectById?.(plain.actor)!==actor || !this.supportsPlainCheckpoint(actor) || typeof plain.useChildTargetLines!=="boolean")
            throw Error("Cannot restore ordinary movement actor or locomotor");
        const b=plain.binding,reserved=(actor.moveTrait as any).reservedPathNodes??[],waypoint=(actor.moveTrait as any).currentWaypoint;
        const integerIndex=(v:any,n:number)=>Number.isSafeInteger(v)&&v>=-1&&v<n;
        if(!b||typeof b.hasPath!=="boolean"||b.hasPreviewPlan!==false||typeof b.sharedLinePath!=="boolean"||
            !Array.isArray(b.layers)||b.layers.length!==(this.path?.length??0)||
            !integerIndex(b.waypointIndex,b.layers.length)||!Array.isArray(b.reservedIndices)||b.reservedIndices.length!==reserved.length||
            b.reservedIndices.some((v:any)=>!integerIndex(v,b.layers.length))||
            new Set(b.reservedIndices.filter((v:number)=>v>=0)).size!==b.reservedIndices.filter((v:number)=>v>=0).length||
            !Array.isArray(plain.lineLayers)||plain.lineLayers.length!==this.targetLinesConfig.pathNodes.length||
            !Array.isArray(plain.blockedLayers)||plain.blockedLayers.length!==this.blockedPathNodes.length||
            !Array.isArray(payload.pathOnBridge)||payload.pathOnBridge.length!==b.layers.length||payload.pathOnBridge.some((v:any)=>typeof v!=="boolean")||
            [...b.layers,...plain.lineLayers,...plain.blockedLayers].some((layer:any)=>layer===true))
            throw Error("Invalid ordinary movement path binding");
        const occupation=this.game.map.tileOccupation;
        const layerFlag=(layer:any)=>layer===true||!!(layer&&typeof layer==="object");
        const samePathLayer=(a:any,b:any)=>sameMovePathNode(a,b);
        const nodes=(this.path??[]).map((node,i)=>resolveMovePathNode(node.tile,b.layers[i],payload.pathOnBridge[i],occupation));
        const lines=this.targetLinesConfig.pathNodes.map((node,i)=>resolveMovePathNode(node.tile,plain.lineLayers[i],layerFlag(plain.lineLayers[i]),occupation));
        const blocked=this.blockedPathNodes.map((entry,i)=>{
            if(!entry.obj||!Number.isSafeInteger(entry.obj.id)) throw Error("Cannot restore ordinary movement blocker reference");
            return {...entry,node:resolveMovePathNode(entry.node.tile,plain.blockedLayers[i],payload.blockedPathNodes[i].onBridge,occupation)};
        });
        const active=payload.status===TaskStatus.Running||payload.status===TaskStatus.Cancelling;
        if(active&&!(actor.moveTrait as any).locomotor) throw Error("Cannot restore active ordinary movement without locomotor");
        if(!b.hasPath&&(nodes.length||b.waypointIndex!==-1||b.sharedLinePath||b.reservedIndices.some((v:number)=>v!==-1)))
            throw Error("Invalid absent ordinary movement path");
        if(active&&waypoint&&b.waypointIndex===-1) throw Error("Cannot restore unbound ordinary movement waypoint");
        if(active&&reserved.length&&b.reservedIndices.some((v:number)=>v===-1)) throw Error("Cannot restore unbound ordinary movement reservation");
        if(b.waypointIndex>=0){
            if(!samePathLayer(nodes[b.waypointIndex],waypoint)) throw Error("Cannot restore ordinary movement waypoint identity");
            nodes[b.waypointIndex]=waypoint;
        }
        b.reservedIndices.forEach((index:number,i:number)=>{
            if(index<0)return;
            const node=reserved[i];
            if(!samePathLayer(nodes[index],node)||(index===b.waypointIndex&&node!==waypoint))
                throw Error("Cannot restore ordinary movement reservation identity");
            nodes[index]=node;
        });
        if(b.sharedLinePath&&(!b.hasPath||lines.length!==nodes.length||nodes.some((n,i)=>!samePathLayer(n,lines[i]))))
            throw Error("Cannot restore ordinary movement target-line identity");
        this.path=b.hasPath?nodes:undefined;
        this.targetLinesConfig.pathNodes=b.sharedLinePath?nodes:lines;
        this.blockedPathNodes=blocked;
        this.checkpointActor=actor;
        this.useChildTargetLines=plain.useChildTargetLines;
    }

    restoreDeterministicState(payload: any, context: TaskStateContext): void {
        if (!payload || typeof payload !== "object" || payload.type !== "move") {
            throw new Error("Invalid move task state");
        }
        const strict = context.strict !== false;
        const targetTileCell = validateTaskCell(payload.targetTile, "move.targetTile");
        const targetTile = context.resolveTile?.(targetTileCell.rx, targetTileCell.ry);
        if (!targetTile) {
            throw new Error(
                `Cannot restore move task: target cell ${targetTileCell.rx},${targetTileCell.ry} is unresolved`,
            );
        }
        if (typeof payload.toBridge !== "boolean") {
            throw new Error("Invalid move task state: toBridge");
        }
        if(payload.plainMoveState!==undefined){
            const vector=(v:any)=>v&&Number.isFinite(v.x)&&Number.isFinite(v.y);
            if(!vector(payload.destinationLeptons)||!vector(payload.currentWaypointLeptons)||
                (payload.targetOffset!==null&&!vector(payload.targetOffset))||
                !Array.isArray(payload.blockedPathNodes)||payload.blockedPathNodes.some((x:any)=>!x||typeof x.onBridge!=="boolean"||!Number.isSafeInteger(x.objectId)||x.objectId<0)||
                !Array.isArray(payload.unreachableTargets)||payload.unreachableTargets.some((x:any)=>!x||typeof x.toBridge!=="boolean")||
                !payload.targetLinesConfig||typeof payload.targetLinesConfig.isRecalc!=="boolean"||
                (payload.inPlanningForTicks!==null&&(!Number.isSafeInteger(payload.inPlanningForTicks)||payload.inPlanningForTicks<0))||
                ["needsPathUpdate","targetChangeRequested","allObstaclesAreBlockers","pushTried","cancelProcessed","cancelRepositionPending"].some(k=>typeof payload[k]!=="boolean"))
                throw Error("Invalid ordinary movement state");
            const option=payload.options;
            if(option!==null&&(!option||typeof option!=="object"||
                (option.targetOffset!==undefined&&!vector(option.targetOffset))||
                !Array.isArray(option.ignoredBlockerIds)||!Array.isArray(option.pathFinderIgnoredBlockerIds)||
                (option.stopOnBlockerId!==null&&(!Number.isSafeInteger(option.stopOnBlockerId)||option.stopOnBlockerId<0))||
                ["allowOutOfBoundsTarget","forceMove","strictCloseEnough","forceWaitOnPathBlocked"].some(k=>typeof option[k]!=="boolean")||
                ["closeEnoughTiles","maxExpandedPathNodes"].some(k=>option[k]!==null&&(!Number.isSafeInteger(option[k])||option[k]<0))))
                throw Error("Invalid ordinary movement options");
        }
        // Every referenced cell and object is resolved before any assignment, so
        // a rejected checkpoint cannot leave a half-restored task behind.
        const pathCells = validateTaskCells(payload.path, "move.path");
        const pathTiles = restoreTaskCells(pathCells, context, "move.path");
        const blockedPathNodes = (payload.blockedPathNodes ?? []).map((entry: any, index: number) => {
            const cell = validateTaskCell(entry?.cell, `move.blockedPathNodes[${index}].cell`);
            const tile = context.resolveTile?.(cell.rx, cell.ry);
            if (!tile && strict) {
                throw new Error(`Cannot restore move task: blocked cell ${cell.rx},${cell.ry} is unresolved`);
            }
            const object = entry.objectId === null
                ? undefined
                : context.resolveObjectById?.(entry.objectId);
            if (entry.objectId !== null && !object && strict) {
                throw new Error(`Cannot restore move task: blocker ${entry.objectId} is unresolved`);
            }
            return {
                node: entry.onBridge
                    ? { tile, onBridge: (tile as any).onBridgeLandType ? context.game?.map?.tileOccupation?.getBridgeOnTile?.(tile) : undefined }
                    : { tile },
                obj: object,
            };
        });
        const unreachableTargets = (payload.unreachableTargets ?? []).map((entry: any, index: number) => {
            const cell = validateTaskCell(entry?.cell, `move.unreachableTargets[${index}].cell`);
            const tile = context.resolveTile?.(cell.rx, cell.ry);
            if (!tile && strict) {
                throw new Error(`Cannot restore move task: unreachable cell ${cell.rx},${cell.ry} is unresolved`);
            }
            return { tile, toBridge: entry.toBridge === true };
        });
        const options = payload.options
            ? this.restoreOptions(payload.options, context, strict)
            : undefined;

        this.targetTile = targetTile;
        this.toBridge = payload.toBridge;
        this.options = options;
        this.destinationLeptons.set(payload.destinationLeptons?.x ?? 0, payload.destinationLeptons?.y ?? 0);
        this.currentWaypointLeptons.set(
            payload.currentWaypointLeptons?.x ?? 0,
            payload.currentWaypointLeptons?.y ?? 0,
        );
        this.needsPathUpdate = payload.needsPathUpdate === true;
        this.targetChangeRequested = payload.targetChangeRequested === true;
        this.allObstaclesAreBlockers = payload.allObstaclesAreBlockers === true;
        this.blockedPathNodes = blockedPathNodes;
        this.unreachableTargets = unreachableTargets;
        this.pushTried = payload.pushTried === true;
        this.cancelProcessed = payload.cancelProcessed === true;
        this.cancelRepositionPending = payload.cancelRepositionPending === true;
        this.path = pathTiles.map((tile, index) => (payload.pathOnBridge?.[index]
            ? { tile, onBridge: tile.onBridgeLandType ? this.game.map.tileOccupation.getBridgeOnTile(tile) : undefined }
            : { tile }));
        this.groundPathPlan = undefined;
        this.targetOffset = payload.targetOffset
            ? new Vector2(payload.targetOffset.x, payload.targetOffset.y)
            : undefined;
        this.inPlanningForTicks = payload.inPlanningForTicks ?? undefined;
        this.targetLinesConfig = payload.targetLinesConfig
            ? {
                pathNodes: restoreTaskCells(
                    validateTaskCells(payload.targetLinesConfig.pathNodes, "move.targetLinesConfig"),
                    context,
                    "move.targetLinesConfig",
                ).map((tile: any) => ({
                    tile,
                    onBridge: (tile as any).onBridgeLandType
                        ? context.game?.map?.tileOccupation?.getBridgeOnTile?.(tile)
                        : undefined,
                })),
                isRecalc: payload.targetLinesConfig.isRecalc === true,
            }
            : { pathNodes: [] };
    }

    /** A moving unit's current waypoint is a reference into this path, not
     * merely another object containing the same tile. Keep identity even if a
     * route repeats a cell, without mutating the already-restored MoveTrait. */
    /** Read-only exact live ground reservation belonging to this actual
     * movement path, not merely another node with matching coordinates. */
    protected hasBoundGroundReservation(unit:any,tile:any):boolean {
        return this.status===TaskStatus.Running && !this.isCancelling() &&
            (unit?.moveTrait?.reservedPathNodes??[]).some((node:any)=>
                node.tile===tile && !node.onBridge && this.path?.includes(node));
    }
    protected capturePathBinding(unit:any) {
        return { hasPath:this.path!==undefined,waypointIndex:this.path?.indexOf(unit?.moveTrait?.currentWaypoint)??-1,
            // Generic movement hashes distinguish an own property containing
            // undefined from no property. Preserve the actual node shape and
            // object id where the bridge is a real overlay, without hashing
            // an entire live bridge object into save data.
            layers:(this.path??[]).map((n:any)=>!Object.prototype.hasOwnProperty.call(n,"onBridge")?"absent":n.onBridge===undefined?"unset":
                n.onBridge===null?"null":typeof n.onBridge==="boolean"?n.onBridge:{id:n.onBridge.id}),
            reservedIndices:(unit?.moveTrait?.reservedPathNodes??[]).map((node:any)=>this.path?.indexOf(node)??-1),
            sharedLinePath:this.targetLinesConfig?.pathNodes===this.path,hasPreviewPlan:!!this.groundPathPlan };
    }
    protected restorePathBinding(binding:any,unit:any,context:TaskStateContext):void {
        if(!binding || typeof binding.hasPath!=="boolean" || binding.hasPreviewPlan!==false ||
            !Number.isSafeInteger(binding.waypointIndex) || binding.waypointIndex < -1) throw new Error("Invalid movement path binding");
        if(!Array.isArray(binding.layers)||binding.layers.length!==(this.path?.length??0)) throw new Error("Invalid movement path layers");
        (this.path??[]).forEach((node:any,i:number)=>{
            const layer=binding.layers[i];
            if((layer==="absent"||layer==="unset"||layer==="null"||layer===false) && node.onBridge)
                throw new Error("Cannot restore conflicting path layer");
            if(layer==="absent") delete node.onBridge;
            else if(layer==="unset") node.onBridge=undefined;
            else if(layer==="null") node.onBridge=null;
            else if(typeof layer==="boolean") {
                if(layer && !node.onBridge) throw new Error("Cannot restore missing bridge layer");
                node.onBridge=layer;
            } else {
                const bridge=Number.isSafeInteger(layer?.id)?context.resolveObjectById?.(layer.id):undefined;
                if(!bridge || bridge!==node.onBridge) throw new Error("Cannot restore path bridge identity");
            }
        });
        if(!binding.hasPath) {
            if(this.path?.length || binding.waypointIndex!==-1) throw new Error("Invalid absent movement path");
            this.path=undefined;
        } else if(binding.waypointIndex!==-1) {
            const node=this.path?.[binding.waypointIndex],waypoint=unit?.moveTrait?.currentWaypoint;
            if(!node || !waypoint || node.tile!==waypoint.tile || !!node.onBridge!==!!waypoint.onBridge)
                throw new Error("Cannot restore movement waypoint identity");
            this.path![binding.waypointIndex]=waypoint;
        }
        const reserved=unit?.moveTrait?.reservedPathNodes??[];
        if(!Array.isArray(binding.reservedIndices)||binding.reservedIndices.length!==reserved.length ||
            typeof binding.sharedLinePath!=="boolean") throw new Error("Invalid movement path reservations");
        binding.reservedIndices.forEach((index:any,i:number)=>{
            if(index===-1) return;
            const node=this.path?.[index],reservation=reserved[i];
            if(!Number.isSafeInteger(index)||!node||node.tile!==reservation.tile||!!node.onBridge!==!!reservation.onBridge ||
                (index===binding.waypointIndex && reservation!==unit.moveTrait.currentWaypoint))
                throw new Error("Cannot restore movement reservation identity");
            this.path![index]=reservation;
        });
        if(binding.sharedLinePath) {
            if(!this.path || this.targetLinesConfig.pathNodes.length!==this.path.length ||
                this.path.some((node,i)=>node.tile!==this.targetLinesConfig.pathNodes[i]?.tile))
                throw new Error("Cannot restore movement target-line path identity");
            this.targetLinesConfig.pathNodes=this.path;
        }
    }
    private restoreOptions(payload: any, context: TaskStateContext, strict: boolean): MoveOptions {
        const resolveBlockers = (ids: any, label: string): GameObject[] => (ids ?? []).map((id: number) => {
            if (!Number.isSafeInteger(id)) {
                throw new Error(`Invalid move task state: ${label}`);
            }
            const blocker = context.resolveObjectById?.(id);
            if (!blocker && strict) {
                throw new Error(`Cannot restore move task: ${label} ${id} is unresolved`);
            }
            return blocker;
        }).filter((blocker: any) => !!blocker);
        const stopOnBlocker = payload.stopOnBlockerId === null
            ? undefined
            : context.resolveObjectById?.(payload.stopOnBlockerId);
        if (payload.stopOnBlockerId !== null && !stopOnBlocker && strict) {
            throw new Error(`Cannot restore move task: stopOnBlocker ${payload.stopOnBlockerId} is unresolved`);
        }
        return {
            targetOffset: payload.targetOffset
                ? new Vector2(payload.targetOffset.x, payload.targetOffset.y)
                : undefined,
            allowOutOfBoundsTarget: payload.allowOutOfBoundsTarget === true,
            forceMove: payload.forceMove === true,
            strictCloseEnough: payload.strictCloseEnough === true,
            closeEnoughTiles: payload.closeEnoughTiles ?? undefined,
            ignoredBlockers: resolveBlockers(payload.ignoredBlockerIds, "ignoredBlocker"),
            pathFinderIgnoredBlockers: resolveBlockers(payload.pathFinderIgnoredBlockerIds, "pathFinderIgnoredBlocker"),
            maxExpandedPathNodes: payload.maxExpandedPathNodes ?? undefined,
            stopOnBlocker,
            forceWaitOnPathBlocked: payload.forceWaitOnPathBlocked === true,
        };
    }
    setForceMove(force: boolean): void {
        if (force) {
            this.options ??= {};
            this.options.forceMove = true;
        }
        else if (this.options?.forceMove) {
            this.options.forceMove = undefined;
        }
    }
    onStart(unit: Unit): void {
        this.checkpointActor=unit;
        if (unit.moveTrait.currentWaypoint) {
            throw new Error("Nested move tasks are not supported");
        }
        if (unit.moveTrait.locomotor === undefined) {
            unit.moveTrait.locomotor = new LocomotorFactory(this.game).create(unit);
        }
        this.ensureGroundLayerUnderBridge(unit);
        if (unit.moveTrait.lastTargetOffset) {
            this.targetOffset = unit.moveTrait.lastTargetOffset;
        }
        else {
            this.targetOffset = this.computeTargetOffset(unit);
        }
        if (unit.moveTrait.lastVelocity) {
            unit.moveTrait.velocity = unit.moveTrait.lastVelocity;
        }
        if (!this.path) {
            if (this.groundPathPlan) {
                if (this.groundPathPlan.path[this.groundPathPlan.path.length - 1].tile === unit.tile) {
                    this.path = this.applyGroundPathPlan(this.groundPathPlan);
                }
                else {
                    this.computePath(unit, unit.moveTrait.locomotor);
                }
                this.groundPathPlan = undefined;
            }
            else {
                this.computePath(unit, unit.moveTrait.locomotor);
            }
            this.targetLinesConfig.isRecalc = false;
        }
        this.updateDestination(this.path, this.targetOffset);
        unit.moveTrait.moveState = MoveState.ReachedNextWaypoint;
        unit.moveTrait.lastMoveResult = undefined;
        unit.moveTrait.lastTargetOffset = undefined;
        unit.moveTrait.lastVelocity = undefined;
    }
    private computeTargetOffset(unit: Unit): Vector2 {
        return this.options?.targetOffset ??
            (unit.isInfantry()
                ? unit.position.getTileOffset()
                : unit.position.computeSubCellOffset(0));
    }
    private computePath(unit: Unit, locomotor: Locomotor): void {
        let path: PathNode[];
        if (!this.options?.allowOutOfBoundsTarget &&
            !this.game.map.mapBounds.isWithinBounds(this.targetTile)) {
            path = [];
        }
        else if (unit.rules.movementZone === MovementZone.Fly) {
            path = this.computeAirPath(unit);
        }
        else if ((locomotor as any).ignoresTerrain) {
            path = this.computeDirectJumpPath(unit);
        }
        else if ((locomotor as any).usesDirectPath?.(unit, this.targetTile)) {
            path = this.computeDirectJumpPath(unit, true);
        }
        else {
            const plan = this.computeGroundPath(unit);
            path = this.applyGroundPathPlan(plan);
        }
        if (unit.rules.movementZone === MovementZone.Fly) {
            this.targetLinesConfig.pathNodes = path.map(({ tile, onBridge }) => ({
                tile,
                onBridge
            }));
            if (path.length) {
                this.targetLinesConfig.pathNodes[0].onBridge = this.toBridge
                    ? this.game.map.tileOccupation.getBridgeOnTile(this.targetTile)
                    : undefined;
            }
        }
        else {
            this.targetLinesConfig.pathNodes = path;
        }
        this.path = path;
    }
    private computeAirPath(unit: Unit): PathNode[] {
        return [
            { tile: this.targetTile, onBridge: undefined },
            { tile: unit.tile, onBridge: undefined }
        ];
    }
    private computeDirectJumpPath(unit: Unit, ignoreObstacles = false): PathNode[] {
        const map = this.game.map;
        const canUseBridgeLayer = !Target.usesGroundLayerUnderBridge(unit);
        const unitBridge = canUseBridgeLayer && unit.onBridge
            ? map.tileOccupation.getBridgeOnTile(unit.tile)
            : undefined;
        let targetTile = this.targetTile;
        let targetBridge = canUseBridgeLayer && this.toBridge
            ? map.tileOccupation.getBridgeOnTile(this.targetTile)
            : undefined;
        const ignoredBlockers = this.options?.ignoredBlockers;
        const finder = new RadialTileFinder(map.tiles, map.mapBounds, targetTile, { width: 1, height: 1 }, 0, 5, (tile) => {
            const bridge = canUseBridgeLayer
                ? map.tileOccupation.getBridgeOnTile(tile)
                : undefined;
            return map.terrain.getPassableSpeed(tile, unit.rules.speedType, unit.isInfantry(), !!bridge, ignoredBlockers) > 0 &&
                (ignoreObstacles || !map.terrain
                    .findObstacles({ tile, onBridge: bridge }, unit)
                    .find((obstacle) => !ignoredBlockers?.includes(obstacle.obj)));
        });
        const newTile = finder.getNextTile();
        if (!newTile) {
            return [];
        }
        if (newTile !== targetTile) {
            targetTile = newTile;
            targetBridge = canUseBridgeLayer
                ? map.tileOccupation.getBridgeOnTile(targetTile)
                : undefined;
        }
        return [
            { tile: targetTile, onBridge: targetBridge },
            { tile: unit.tile, onBridge: unitBridge }
        ];
    }
    private computeGroundPath(unit: Unit): GroundPathPlan {
        const forceGroundLayer = Target.usesGroundLayerUnderBridge(unit);
        let startTile = unit.tile;
        let startBridge = !forceGroundLayer && unit.onBridge
            ? this.game.map.tileOccupation.getBridgeOnTile(startTile)
            : undefined;
        if (unit.moveTrait.moveState === MoveState.Moving &&
            unit.moveTrait.currentWaypoint) {
            startTile = unit.moveTrait.currentWaypoint.tile;
            startBridge = forceGroundLayer
                ? undefined
                : unit.moveTrait.currentWaypoint.onBridge;
        }
        const plan: GroundPathPlan = {
            path: [],
            ignoredBlockers: [],
            blockedPathNodes: []
        };
        const startBuilding = this.game.map
            .getObjectsOnTile(startTile)
            .find((obj) => obj.isBuilding());
        if (startBuilding &&
            !this.game.map.terrain.getPassableSpeed(startTile, unit.rules.speedType, unit.isInfantry(), false)) {
            const isIgnored = this.options?.ignoredBlockers?.includes(startBuilding);
            if (!isIgnored) {
                plan.ignoredBlockers.push(startBuilding);
            }
            if (!isIgnored && startBuilding.dockTrait) {
                const dockTiles = new Set(startBuilding.dockTrait?.getAllDockTiles());
                const buildingTiles = this.game.map.tileOccupation.calculateTilesForGameObject(startBuilding.tile, startBuilding);
                buildingTiles
                    .filter((tile) => !dockTiles.has(tile))
                    .forEach((tile) => plan.blockedPathNodes.push({
                    node: { tile, onBridge: undefined },
                    obj: startBuilding
                }));
            }
        }
        const disguisedUnit = this.game.map
            .getGroundObjectsOnTile(this.targetTile)
            .find((obj) => (obj.isInfantry() || obj.isVehicle()) &&
            obj.disguiseTrait?.hasTerrainDisguise() &&
            !(this.game.alliances.haveSharedIntel(unit.owner, obj.owner) ||
                obj.owner.sharedDetectDisguiseTrait?.has(unit)));
        if (disguisedUnit) {
            const bridge = this.toBridge
                ? this.game.map.tileOccupation.getBridgeOnTile(this.targetTile)
                : undefined;
            plan.blockedPathNodes.push({
                node: { tile: this.targetTile, onBridge: bridge },
                obj: disguisedUnit
            });
        }
        const allIgnoredBlockers = [
            ...new Set([
                ...(this.options?.ignoredBlockers ?? []),
                ...(this.options?.pathFinderIgnoredBlockers ?? []),
                ...plan.ignoredBlockers
            ])
        ];
        const allBlockedNodes = [...this.blockedPathNodes, ...plan.blockedPathNodes];
        const hasExcludedNodes = forceGroundLayer || this.allObstaclesAreBlockers || !!allBlockedNodes.length;
        const path = this.game.map.terrain.computePath(unit.rules.speedType, unit.isInfantry(), startTile, !!startBridge, this.targetTile, forceGroundLayer ? false : this.toBridge, {
            maxExpandedNodes: this.allObstaclesAreBlockers
                ? Math.min(300, this.options?.maxExpandedPathNodes ?? Number.POSITIVE_INFINITY)
                : this.options?.maxExpandedPathNodes,
            bestEffort: !this.options?.strictCloseEnough,
            ignoredBlockers: allIgnoredBlockers,
            excludeTiles: hasExcludedNodes
                ? (node) => (forceGroundLayer && !!node.onBridge) ||
                    ((this.allObstaclesAreBlockers || !!allBlockedNodes.length) &&
                        this.nodeIsBlockedForPathfinding(node, unit, allIgnoredBlockers, allBlockedNodes))
                : undefined
        });
        plan.path = path;
        return plan;
    }
    private ensureGroundLayerUnderBridge(unit: Unit): void {
        if (!Target.usesGroundLayerUnderBridge(unit) || !unit.onBridge) {
            return;
        }
        unit.onBridge = false;
        unit.position.tileElevation = 0;
        unit.zone = getZoneType(unit.tile.landType);
    }
    private nodeIsBlockedForPathfinding(node: PathNode, unit: Unit, ignoredBlockers: GameObject[], blockedNodes: BlockedPathNode[]): boolean {
        if (this.allObstaclesAreBlockers) {
            return !!this.game.map.terrain
                .findObstacles(node, unit)
                .find((obstacle) => !ignoredBlockers?.includes(obstacle.obj));
        }
        return !!blockedNodes.find(({ node: blockedNode }) => blockedNode.tile === node.tile && blockedNode.onBridge === node.onBridge);
    }
    private applyGroundPathPlan(plan: GroundPathPlan): PathNode[] {
        this.blockedPathNodes = this.blockedPathNodes.filter((blocked) => blocked.obj.isSpawned && blocked.node.tile === blocked.obj.tile);
        if (plan.ignoredBlockers.length) {
            this.options ??= {};
            this.options.ignoredBlockers ??= [];
            this.options.ignoredBlockers.push(...plan.ignoredBlockers);
        }
        this.blockedPathNodes.push(...plan.blockedPathNodes);
        return plan.path;
    }
    private updateDestination(path: PathNode[], offset: Vector2): void {
        const tile = path.length ? path[0].tile : this.targetTile;
        this.destinationLeptons
            .set(tile.rx * Coords.LEPTONS_PER_TILE, tile.ry * Coords.LEPTONS_PER_TILE)
            .add(offset);
    }
    protected canStopAtTile(unit: Unit, tile: Tile, onBridge: boolean): boolean {
        if (unit.zone === ZoneType.Air) {
            if ((!unit.isAircraft() || !unit.airportBoundTrait) &&
                !unit.rules.spawned &&
                (!this.options?.forceMove ||
                    !unit.rules.balloonHover ||
                    unit.rules.hoverAttack) &&
                (!this.game.map.terrain.getPassableSpeed(tile, SpeedType.Amphibious, false, onBridge) ||
                    this.game.map
                        .getObjectsOnTile(tile)
                        .filter((obj) => (obj.isBuilding() &&
                        !obj.isDestroyed &&
                        !obj.dockTrait?.hasReservedDockForUnit(unit) &&
                        !unit.rules.dock.includes(obj.name)) ||
                        (obj.isUnit() &&
                            obj.tile === tile &&
                            obj.moveTrait.moveState !== MoveState.Moving &&
                            obj !== unit)).length)) {
                return false;
            }
        }
        else if (unit.isInfantry()) {
            const infantryOnTile = this.game.map
                .getGroundObjectsOnTile(tile)
                .filter((obj) => obj.isInfantry() &&
                obj.tile === tile &&
                obj.onBridge === onBridge &&
                obj.moveTrait.moveState !== MoveState.Moving &&
                obj !== unit);
            if (infantryOnTile.length > 2 ||
                infantryOnTile.find((inf) => inf.position.subCell === unit.position.subCell)) {
                return false;
            }
        }
        if (unit.zone !== ZoneType.Air &&
            unit.rules.tooBigToFitUnderBridge &&
            !onBridge &&
            tile.onBridgeLandType &&
            this.game.map.tileOccupation
                .getBridgeOnTile(tile)
                ?.isHighBridge()) {
            return false;
        }
        if (!this.isCancelling() &&
            this.options?.strictCloseEnough &&
            this.options?.closeEnoughTiles !== undefined &&
            !this.isCloseEnoughToDest(unit, tile, this.options.closeEnoughTiles)) {
            return false;
        }
        return true;
    }
    protected isCloseEnoughToDest(unit: Unit, tile: Tile, maxDistance?: number): boolean {
        if (maxDistance === undefined) {
            return true;
        }
        const rangeHelper = new RangeHelper(this.game.map.tileOccupation);
        return rangeHelper.tileDistance(this.targetTile, tile) <= maxDistance;
    }
    protected hasReachedDestination(unit: Unit): boolean {
        return !this.path!.length;
    }
    updateTarget(tile: Tile, toBridge: boolean): void {
        this.targetTile = tile;
        this.toBridge = toBridge;
        this.needsPathUpdate = true;
        this.targetChangeRequested = true;
    }
    onEnd(unit: Unit): void {
        unit.moveTrait.collisionState = CollisionState.Resolved;
        unit.moveTrait.currentWaypoint = undefined;
        if (!this.targetOffset!.equals(this.computeTargetOffset(unit))) {
            unit.moveTrait.lastTargetOffset = this.targetOffset;
        }
    }
    forceCancel(unit: Unit): boolean {
        if (!this.cancellable || this.children.some((child) => !child.cancellable)) {
            return false;
        }
        if (!this.options?.allowOutOfBoundsTarget &&
            !this.game.map.isWithinBounds(unit.tile)) {
            return false;
        }
        if (this.status === TaskStatus.Running || this.status === TaskStatus.Cancelling) {
            unit.moveTrait.unreservePathNodes();
            unit.moveTrait.lastMoveResult = MoveResult.Cancel;
            this.onEnd(unit);
            unit.moveTrait.lastTargetOffset = this.targetOffset;
            unit.moveTrait.lastVelocity = unit.moveTrait.velocity.clone();
        }
        this.status = TaskStatus.Cancelled;
        return true;
    }
    onTick(unit: Unit): boolean {
        if (unit.moveTrait.isDisabled() &&
            unit.moveTrait.moveState === MoveState.ReachedNextWaypoint) {
            if (this.isCancelling()) {
                unit.moveTrait.lastMoveResult = MoveResult.Cancel;
                return true;
            }
            return false;
        }
        if (this.needsPathUpdate) {
            this.ensureGroundLayerUnderBridge(unit);
            if (unit.moveTrait.moveState === MoveState.PlanMove) {
                this.inPlanningForTicks = undefined;
                unit.moveTrait.currentWaypoint = undefined;
                unit.moveTrait.collisionState = CollisionState.Resolved;
                unit.moveTrait.moveState = MoveState.ReachedNextWaypoint;
                unit.moveTrait.velocity.set(0, 0, 0);
            }
            this.computePath(unit, unit.moveTrait.locomotor);
            if (!this.path!.length) {
                this.unreachableTargets.push({
                    tile: this.targetTile,
                    toBridge: this.toBridge
                });
            }
            this.updateDestination(this.path!, this.targetOffset!);
            this.targetLinesConfig.isRecalc = !this.targetChangeRequested;
            this.targetChangeRequested = false;
            this.needsPathUpdate = false;
            this.allObstaclesAreBlockers = false;
        }
        const map = this.game.map;
        if (unit.moveTrait.moveState === MoveState.ReachedNextWaypoint) {
            unit.moveTrait.unreservePathNodes();
            const waypointIndex = this.path!.findIndex((node) => node === unit.moveTrait.currentWaypoint);
            if (waypointIndex !== -1) {
                this.path!.splice(waypointIndex);
            }
            else {
                this.path!.pop();
            }
            unit.moveTrait.currentWaypoint = undefined;
            if (this.isCancelling() ? !this.cancelProcessed : this.hasReachedDestination(unit)) {
                const notCloseEnough = !this.isCancelling() &&
                    !this.isCloseEnoughToDest(unit, unit.tile, this.options?.closeEnoughTiles);
                if (!notCloseEnough && this.canStopAtTile(unit, unit.tile, unit.onBridge)) {
                    unit.moveTrait.lastMoveResult = this.isCancelling()
                        ? MoveResult.Cancel
                        : MoveResult.Success;
                    return true;
                }
                if (this.unreachableTargets.length > MAX_UNREACHABLE_TARGETS) {
                    unit.moveTrait.lastMoveResult = MoveResult.Fail;
                    this.log(unit, "bail_max_unreachable_dest");
                    return true;
                }
                let relocTile = unit.tile;
                let relocBridge = !Target.usesGroundLayerUnderBridge(unit) && unit.onBridge
                    ? map.tileOccupation.getBridgeOnTile(relocTile)
                    : undefined;
                if (notCloseEnough) {
                    relocTile = this.targetTile;
                    relocBridge = !Target.usesGroundLayerUnderBridge(unit) && this.toBridge
                        ? map.tileOccupation.getBridgeOnTile(relocTile)
                        : undefined;
                }
                const newTile = this.findRelocationTile(relocTile, relocBridge, unit);
                if (!newTile) {
                    unit.moveTrait.lastMoveResult = notCloseEnough
                        ? MoveResult.Fail
                        : MoveResult.CloseEnough;
                    this.log(unit, "bail_no_free_dest");
                    return true;
                }
                const newBridge = !Target.usesGroundLayerUnderBridge(unit) &&
                    (!relocBridge || relocBridge.isHighBridge())
                    ? map.tileOccupation.getBridgeOnTile(newTile)
                    : undefined;
                this.updateTarget(newTile, !!newBridge);
                if (this.isCancelling()) {
                    this.cancelProcessed = true;
                    this.cancelRepositionPending = true;
                }
                return false;
            }
            if (this.cancelProcessed && !this.path!.length) {
                unit.moveTrait.lastMoveResult = MoveResult.Cancel;
                return true;
            }
            this.cancelProcessed = false;
            unit.moveTrait.moveState = MoveState.PlanMove;
            const locomotor = unit.moveTrait.locomotor;
            unit.moveTrait.currentWaypoint = locomotor.selectNextWaypoint
                ? locomotor.selectNextWaypoint(unit, this.path!)
                : this.path![this.path!.length - 1];
            this.currentWaypointLeptons
                .set(unit.moveTrait.currentWaypoint.tile.rx, unit.moveTrait.currentWaypoint.tile.ry)
                .multiplyScalar(Coords.LEPTONS_PER_TILE)
                .add(this.targetOffset!);
            const newWaypointTasks = locomotor.onNewWaypoint(unit, this.currentWaypointLeptons, this.destinationLeptons);
            if (newWaypointTasks) {
                this.children.push(...newWaypointTasks);
                return false;
            }
        }
        if (unit.moveTrait.moveState === MoveState.PlanMove) {
            if (this.isCancelling() && !this.cancelRepositionPending) {
                unit.moveTrait.currentWaypoint = undefined;
                unit.moveTrait.moveState = MoveState.ReachedNextWaypoint;
                return this.onTick(unit);
            }
            this.inPlanningForTicks = this.inPlanningForTicks === undefined
                ? 0
                : this.inPlanningForTicks + 1;
            if (this.inPlanningForTicks > MAX_PLANNING_TICKS) {
                this.needsPathUpdate = true;
                this.allObstaclesAreBlockers = true;
                unit.moveTrait.velocity.set(0, 0, 0);
                this.log(unit, "repath_plan_timeout");
                return false;
            }
            if (unit.rules.movementZone !== MovementZone.Fly &&
                !this.locomotorUsesDirectPath(unit, unit.moveTrait.locomotor)) {
                const pathToCheck = this.path!
                    .slice(this.path!.indexOf(unit.moveTrait.currentWaypoint!))
                    .reverse();
                const currentVelocity = unit.moveTrait.velocity.length();
                for (const node of pathToCheck) {
                    if (node.onBridge?.isDestroyed) {
                        node.onBridge = undefined;
                    }
                    if (Target.usesGroundLayerUnderBridge(unit) && node.onBridge) {
                        this.needsPathUpdate = true;
                        unit.moveTrait.currentWaypoint = undefined;
                        unit.moveTrait.moveState = MoveState.ReachedNextWaypoint;
                        return this.onTick(unit);
                    }
                }
                for (const node of pathToCheck) {
                    if (!map.terrain.getPassableSpeed(node.tile, unit.rules.speedType, unit.isInfantry(), !!node.onBridge, this.options?.ignoredBlockers)) {
                        if (this.options?.stopOnBlocker &&
                            map.terrain
                                .findObstacles(node, unit)
                                .some((obstacle) => obstacle.obj === this.options.stopOnBlocker)) {
                            unit.moveTrait.lastMoveResult = MoveResult.CloseEnough;
                            return true;
                        }
                        this.needsPathUpdate = true;
                        unit.moveTrait.currentWaypoint = undefined;
                        unit.moveTrait.moveState = MoveState.ReachedNextWaypoint;
                        return this.onTick(unit);
                    }
                    if (!node.onBridge) {
                        const crate = map
                            .getGroundObjectsOnTile(node.tile)
                            .find((obj) => obj.isOverlay() && obj.rules.crate);
                        if (crate) {
                            if (this.game.crateGeneratorTrait.peekInsideCrate(crate) === PowerupType.Unit) {
                                this.game.crateGeneratorTrait.pickupCrate(unit, crate, this.game);
                                const spawnedUnit = this.game.map
                                    .getGroundObjectsOnTile(node.tile)
                                    .find((obj) => obj.isUnit() && !obj.onBridge);
                                if (spawnedUnit) {
                                    this.needsPathUpdate = true;
                                    this.blockedPathNodes.push({ node, obj: spawnedUnit });
                                    unit.moveTrait.currentWaypoint = undefined;
                                    unit.moveTrait.moveState = MoveState.ReachedNextWaypoint;
                                    return this.onTick(unit);
                                }
                            }
                        }
                    }
                    const obstacles = map.terrain
                        .findObstacles(node, unit)
                        .filter((obstacle) => !this.options?.ignoredBlockers?.includes(obstacle.obj));
                    for (const obstacle of obstacles) {
                        if (obstacle.static) {
                            this.needsPathUpdate = true;
                            unit.moveTrait.currentWaypoint = undefined;
                            unit.moveTrait.moveState = MoveState.ReachedNextWaypoint;
                            return this.onTick(unit);
                        }
                        if (obstacle.obj.rules.crushable) {
                            if ([SpeedType.Track, SpeedType.Hover].includes(unit.rules.speedType) &&
                                unit.crusher &&
                                (!obstacle.obj.isTechno() || !this.game.areFriendly(obstacle.obj, unit))) {
                                continue;
                            }
                            if (!obstacle.obj.isTechno()) {
                                this.needsPathUpdate = true;
                                unit.moveTrait.currentWaypoint = undefined;
                                unit.moveTrait.moveState = MoveState.ReachedNextWaypoint;
                                return this.onTick(unit);
                            }
                        }
                        if (obstacle.obj.isTerrain()) {
                            if (!unit.isInfantry()) {
                                throw new Error(`Obstacle ${obstacle.obj.name} should be a blocker for non infantry`);
                            }
                            const freeSubCell = this.findFreeSubCell(unit, node);
                            if (freeSubCell !== undefined) {
                                this.relocateToSubCell(unit, freeSubCell);
                            }
                            else {
                                this.needsPathUpdate = true;
                                this.blockedPathNodes.push({ node, obj: obstacle.obj });
                                unit.moveTrait.currentWaypoint = undefined;
                                unit.moveTrait.moveState = MoveState.ReachedNextWaypoint;
                            }
                            return this.onTick(unit);
                        }
                        if (!obstacle.obj.isTechno()) {
                            throw new Error("Unexpected obstacle of type " + obstacle.obj.type);
                        }
                        const blocker = obstacle.obj as Unit;
                        const blockerVelocity = blocker.isUnit() ? blocker.moveTrait.velocity.length() : 0;
                        if (blocker.isAircraft() &&
                            blocker.zone === ZoneType.Ground &&
                            this.options?.ignoredBlockers?.some((ignored) => ignored.isBuilding() && ignored.dockTrait?.isDocked(blocker))) {
                            continue;
                        }
                        if (pathToCheck.length === 1 &&
                            blocker.isUnit() &&
                            blockerVelocity &&
                            currentVelocity &&
                            currentVelocity <= blockerVelocity &&
                            unit.direction === blocker.direction &&
                            blocker.tile === node.tile &&
                            blocker.moveTrait.currentWaypoint?.tile !== node.tile) {
                            break;
                        }
                        if (blocker.isBuilding() ||
                            blocker.moveTrait.moveState === MoveState.Idle ||
                            blocker.moveTrait.collisionState !== CollisionState.Resolved) {
                            if (!currentVelocity &&
                                unit.moveTrait.collisionState !== CollisionState.Resolved &&
                                blocker.isUnit() &&
                                blocker.moveTrait.collisionState !== CollisionState.Resolved) {
                                if (this.inPlanningForTicks + 1 > MAX_PLANNING_TICKS) {
                                    this.needsPathUpdate = true;
                                    this.allObstaclesAreBlockers = true;
                                    this.log(unit, "repath_waited_too_long_blocker " + blocker.id);
                                    unit.moveTrait.velocity.set(0, 0, 0);
                                }
                                return false;
                            }
                            if (blocker.isInfantry() &&
                                unit.isInfantry() &&
                                blocker.moveTrait.collisionState === CollisionState.Resolved) {
                                const freeSubCell = this.findFreeSubCell(unit, node);
                                if (freeSubCell !== undefined) {
                                    this.relocateToSubCell(unit, freeSubCell);
                                    return this.onTick(unit);
                                }
                            }
                            const freeWaypointIndex = findIndexReverse(this.path!.slice(0, this.path!.indexOf(node)), (waypoint) => !map.terrain
                                .findObstacles(waypoint, unit)
                                .filter((obstacle) => !this.options?.ignoredBlockers?.includes(obstacle.obj)).length);
                            if (freeWaypointIndex === -1) {
                                if (this.canStopAtTile(unit, unit.tile, unit.onBridge) &&
                                    this.isCloseEnoughToDest(unit, unit.tile, this.options?.closeEnoughTiles)) {
                                    unit.moveTrait.lastMoveResult = MoveResult.CloseEnough;
                                    this.log(unit, "bail_waypoints_blocked_close_enough");
                                    return true;
                                }
                                if (!(this.options?.closeEnoughTiles === 0 ||
                                    (Math.abs(unit.tile.rx - this.targetTile.rx) <= 1 &&
                                        Math.abs(unit.tile.ry - this.targetTile.ry) <= 1))) {
                                    this.needsPathUpdate = true;
                                    this.blockedPathNodes.push(...this.path!
                                        .slice(0, this.path!.indexOf(node) + 1)
                                        .map((waypoint) => ({
                                        node: waypoint,
                                        obj: map.terrain.findObstacles(waypoint, unit)[0].obj
                                    })));
                                    unit.moveTrait.velocity.set(0, 0, 0);
                                    this.log(unit, "repath_waypoints_blocked_too_far");
                                    return false;
                                }
                            }
                            let alternatePath: PathNode[] = [];
                            if (freeWaypointIndex !== -1) {
                                const targetWaypoint = this.path![freeWaypointIndex];
                                const forceGroundLayer = Target.usesGroundLayerUnderBridge(unit);
                                alternatePath = map.terrain.computePath(unit.rules.speedType, unit.isInfantry(), unit.tile, forceGroundLayer ? false : unit.onBridge, targetWaypoint.tile, forceGroundLayer ? false : !!targetWaypoint.onBridge, {
                                    maxExpandedNodes: 15,
                                    bestEffort: false,
                                    excludeTiles: (testNode) => (forceGroundLayer && !!testNode.onBridge) ||
                                        !!map.terrain
                                            .findObstacles(testNode, unit)
                                            .filter((obstacle) => !this.options?.ignoredBlockers?.includes(obstacle.obj)).length,
                                    ignoredBlockers: this.options?.ignoredBlockers
                                });
                            }
                            if (!alternatePath.length &&
                                blocker.owner === unit.owner &&
                                pathToCheck.length === 1) {
                            }
                            else if (alternatePath.length) {
                                this.path!.splice(freeWaypointIndex, this.path!.length, ...alternatePath);
                                unit.moveTrait.currentWaypoint = undefined;
                                unit.moveTrait.moveState = MoveState.ReachedNextWaypoint;
                                return this.onTick(unit);
                            }
                            else {
                                const weapon = this.selectWeaponVsObstacle(unit, blocker);
                                if (weapon) {
                                    this.children.push(unit.attackTrait.createAttackTask(this.game, blocker, blocker.tile, weapon, { passive: true, holdGround: true }));
                                    unit.moveTrait.velocity.set(0, 0, 0);
                                }
                                else if (this.options?.forceWaitOnPathBlocked) {
                                    this.children.push(new WaitTicksTask(WAIT_TICKS));
                                    this.inPlanningForTicks = 0;
                                    unit.moveTrait.velocity.set(0, 0, 0);
                                    unit.moveTrait.collisionState = CollisionState.Waiting;
                                }
                                else {
                                    this.needsPathUpdate = true;
                                    this.blockedPathNodes.push({ node, obj: blocker });
                                    if (blocker.isBuilding()) {
                                        this.allObstaclesAreBlockers = true;
                                    }
                                    this.log(unit, "repath_unavoidable_blocker " + blocker.id);
                                    unit.moveTrait.velocity.set(0, 0, 0);
                                }
                                return false;
                            }
                            const blockerHasTasks = blocker.unitOrderTrait.hasTasks();
                            if (this.pushTried ||
                                blocker.isBuilding() ||
                                blocker.moveTrait.collisionState === CollisionState.Waiting ||
                                blockerHasTasks ||
                                (blocker.isAircraft() && blocker.missileSpawnTrait)) {
                                if (!this.options?.forceWaitOnPathBlocked &&
                                    (blocker.isBuilding() ||
                                        (blockerHasTasks && blocker.moveTrait.moveState === MoveState.Idle) ||
                                        this.inPlanningForTicks + WAIT_TICKS > MAX_PLANNING_TICKS)) {
                                    this.needsPathUpdate = true;
                                    this.allObstaclesAreBlockers = true;
                                    this.log(unit, "repath_blocker_busy_wait_timeout " + blocker.id);
                                    unit.moveTrait.velocity.set(0, 0, 0);
                                }
                                else {
                                    this.children.push(new WaitTicksTask(WAIT_TICKS));
                                    if (this.options?.forceWaitOnPathBlocked) {
                                        this.inPlanningForTicks = 0;
                                    }
                                    else {
                                        this.inPlanningForTicks += WAIT_TICKS;
                                    }
                                    unit.moveTrait.velocity.set(0, 0, 0);
                                    unit.moveTrait.collisionState = CollisionState.Waiting;
                                }
                                return false;
                            }
                            const pushDirection = new Vector2(blocker.tile.rx - unit.tile.rx, blocker.tile.ry - unit.tile.ry);
                            this.pushTried = true;
                            blocker.unitOrderTrait.addTask(new MoveAsideTask(this.game, pushDirection));
                            this.children.push(new WaitTicksTask(1));
                            unit.moveTrait.velocity.set(0, 0, 0);
                            unit.moveTrait.collisionState = CollisionState.Waiting;
                            this.log(unit, "push " + blocker.id);
                            return false;
                        }
                        if (blocker.isInfantry() && unit.isInfantry()) {
                            const freeSubCell = this.findFreeSubCell(unit, node);
                            if (freeSubCell !== undefined) {
                                this.relocateToSubCell(unit, freeSubCell);
                                return this.onTick(unit);
                            }
                        }
                        if (!currentVelocity) {
                            if (this.inPlanningForTicks > WAIT_TICKS) {
                                unit.moveTrait.collisionState = CollisionState.Waiting;
                            }
                            return false;
                        }
                        if (Math.abs(unit.direction - blocker.direction) === 180) {
                            unit.moveTrait.velocity.set(0, 0, 0);
                            unit.moveTrait.collisionState = CollisionState.Waiting;
                            return false;
                        }
                        if (Math.abs(unit.direction - blocker.direction) <= 45 &&
                            blockerVelocity * VELOCITY_FACTOR < currentVelocity) {
                            const nodeIndex = this.path!.indexOf(node);
                            if (nodeIndex >= 5) {
                                const backtrackIndex = findIndexReverse(this.path!.slice(0, nodeIndex - 5), (waypoint) => !map.terrain.findObstacles(waypoint, unit).length);
                                if (backtrackIndex !== -1) {
                                    const backtrackTarget = this.path![backtrackIndex];
                                    const forceGroundLayer = Target.usesGroundLayerUnderBridge(unit);
                                    const backtrackPath = map.terrain.computePath(unit.rules.speedType, unit.isInfantry(), unit.tile, forceGroundLayer ? false : unit.onBridge, backtrackTarget.tile, forceGroundLayer ? false : !!backtrackTarget.onBridge, {
                                        maxExpandedNodes: 15,
                                        bestEffort: false,
                                        excludeTiles: (testNode) => (forceGroundLayer && !!testNode.onBridge) ||
                                            !!map.terrain.findObstacles(testNode, unit).length ||
                                            this.path!.findIndex((waypoint) => waypoint.tile === testNode.tile &&
                                                waypoint.onBridge === testNode.onBridge) > backtrackIndex
                                    });
                                    if (backtrackPath.length) {
                                        this.path!.splice(backtrackIndex, this.path!.length, ...backtrackPath);
                                        unit.moveTrait.currentWaypoint = undefined;
                                        unit.moveTrait.moveState = MoveState.ReachedNextWaypoint;
                                        return this.onTick(unit);
                                    }
                                }
                            }
                            unit.moveTrait.collisionState = CollisionState.Waiting;
                            unit.moveTrait.velocity.set(0, 0, 0);
                            return false;
                        }
                        unit.moveTrait.velocity.set(0, 0, 0);
                        unit.moveTrait.collisionState = CollisionState.Waiting;
                        return false;
                    }
                }
                if (unit.rules.speedType === SpeedType.Track && currentVelocity) {
                    const currentIndex = this.path!.indexOf(unit.moveTrait.currentWaypoint!);
                    if (currentIndex > 0) {
                        const nextNode = this.path![currentIndex - 1];
                        for (const crushable of map
                            .getGroundObjectsOnTile(nextNode.tile)
                            .filter((obj) => obj.isUnit() &&
                            obj.onBridge === !!nextNode.onBridge &&
                            obj.rules.crushable &&
                            obj.veteranTrait?.hasVeteranAbility(VeteranAbility.SCATTER) &&
                            !this.game.areFriendly(obj, unit))) {
                            if (!crushable.unitOrderTrait.hasTasks()) {
                                crushable.unitOrderTrait.addTask(new ScatterTask(this.game, undefined, undefined));
                            }
                        }
                    }
                }
                if (!unit.moveTrait.reservedPathNodes.length) {
                    unit.moveTrait.reservedPathNodes.push(...pathToCheck);
                    pathToCheck.forEach((node) => {
                        map.tileOccupation.occupySingleTile(node.tile, unit);
                    });
                }
            }
            unit.moveTrait.moveState = MoveState.Moving;
            this.inPlanningForTicks = undefined;
            this.unreachableTargets.length = 0;
            this.pushTried = false;
            if (unit.moveTrait.collisionState === CollisionState.Waiting) {
                unit.moveTrait.collisionState = CollisionState.Resolved;
            }
        }
        if (unit.moveTrait.moveState === MoveState.Moving) {
            const locomotor = unit.moveTrait.locomotor;
            // A previously reserved gate cell is not a continuing permission
            // after ownership/alliance changes. Recheck just the still-ahead
            // reserved ground segment before locomotion advances it. Do not
            // reposition an actor already on the gate; it can leave normally.
            if (unit.zone === ZoneType.Ground && (unit.isVehicle() || unit.isInfantry()) &&
                unit.rules.movementZone !== MovementZone.Fly && !this.locomotorUsesDirectPath(unit, locomotor) &&
                unit.moveTrait.reservedPathNodes.some(node =>
                    node.tile !== unit.tile && map.getGroundObjectsOnTile(node.tile).some(gate =>
                        gate.isBuilding() && gate.rules.gate && gate.isSpawned && !gate.isDestroyed && !gate.isDisposed &&
                        !this.game.areFriendly(gate, unit)))) {
                unit.moveTrait.unreservePathNodes();
                unit.moveTrait.currentWaypoint = undefined;
                unit.moveTrait.moveState = MoveState.PlanMove;
                unit.moveTrait.velocity.set(0, 0, 0);
                this.needsPathUpdate = true;
                return false;
            }
            const { distance, done, isTeleport } = locomotor.tick(unit, this.currentWaypointLeptons, this.destinationLeptons, (this.isCancelling() || !this.path!.length) && !this.cancelRepositionPending);
            if (isTeleport) {
                unit.traits.filter(NotifyTeleport).forEach((trait) => {
                    trait[NotifyTeleport.onBeforeTeleport](unit, this.game, true, true);
                });
            }
            if (distance.length()) {
                const oldTile = unit.tile;
                const allowOutOfBounds = locomotor.allowOutOfBounds;
                if (distance.y) {
                    const oldElevation = unit.tileElevation;
                    unit.position.moveByLeptons3(distance, allowOutOfBounds);
                    unit.moveTrait.handleElevationChange(oldElevation, this.game);
                }
                else {
                    unit.position.moveByLeptons(distance.x, distance.z, allowOutOfBounds);
                }
                if (unit.tile !== oldTile) {
                    const canUseBridgeLayer = !Target.usesGroundLayerUnderBridge(unit);
                    const oldBridge = canUseBridgeLayer && unit.onBridge
                        ? this.game.map.tileOccupation.getBridgeOnTile(oldTile)
                        : undefined;
                    const currentNode = findReverse(this.path!, (node) => node.tile === unit.tile);
                    const newBridge = canUseBridgeLayer
                        ? currentNode
                            ? currentNode.onBridge
                            : oldBridge || unit.moveTrait.currentWaypoint!.onBridge
                                ? this.game.map.tileOccupation.getBridgeOnTile(unit.tile)
                                : undefined
                        : undefined;
                    unit.moveTrait.handleTileChange(oldTile, newBridge, false, this.game, isTeleport);
                    if (isTeleport) {
                        unit.moveTrait.lastTeleportTick = this.game.currentTick;
                        this.game.events.dispatch(new ObjectTeleportEvent(unit, true, oldTile));
                    }
                    if (unit.isDestroyed) {
                        return true;
                    }
                }
            }
            if (done) {
                unit.moveTrait.moveState = MoveState.ReachedNextWaypoint;
                return this.onTick(unit);
            }
        }
        return false;
    }
    private selectWeaponVsObstacle(unit: Unit, target: GameObject): Weapon | undefined {
        if (this.game.areFriendly(target, unit) ||
            !unit.attackTrait ||
            unit.attackTrait.isDisabled() ||
            !unit.attackTrait.isIdle()) {
            return undefined;
        }
        const weapon = unit.attackTrait.selectWeaponVersus(unit, target, this.game, false, true);
        if (!weapon ||
            weapon.name === unit.armedTrait?.deathWeapon?.name ||
            (weapon.rules.limboLaunch && weapon.warhead.rules.parasite) ||
            weapon.warhead.rules.mindControl) {
            return undefined;
        }
        return weapon;
    }
    protected findRelocationTile(preferredTile: Tile, preferredBridge: Bridge | undefined, unit: Unit): Tile | undefined {
        const map = this.game.map;
        if (unit.rules.movementZone === MovementZone.Fly) {
            const isValidTile = (tile: Tile): boolean => !map.tileOccupation
                .getGroundObjectsOnTile(tile)
                .some((obj) => (obj.isBuilding() && !obj.isDestroyed) ||
                obj.isTerrain() ||
                (obj.isOverlay() && obj.rules.isARock));
            const randomFinder = new RandomTileFinder(map.tiles, map.mapBounds, preferredTile, 1, this.game, isValidTile);
            let relocTile = randomFinder.getNextTile();
            if (!relocTile) {
                const radialFinder = new RadialTileFinder(map.tiles, map.mapBounds, preferredTile, unit.getFoundation(), 2, 15, isValidTile);
                relocTile = radialFinder.getNextTile();
            }
            return relocTile;
        }
        else {
            const forceGroundLayer = Target.usesGroundLayerUnderBridge(unit);
            const unitOnBridge = forceGroundLayer ? false : unit.onBridge;
            const islandMap = !this.options?.ignoredBlockers?.length &&
                map.terrain.getPassableSpeed(unit.tile, unit.rules.speedType, unit.isInfantry(), unitOnBridge)
                ? this.game.map.terrain.getIslandIdMap(unit.rules.speedType, unit.isInfantry())
                : undefined;
            const unitIslandId = islandMap?.get(unit.tile, unitOnBridge);
            const moveHelper = new MovePositionHelper(map);
            const finder = new RadialTileFinder(map.tiles, map.mapBounds, preferredTile, { width: 1, height: 1 }, 0, 5, (tile) => {
                const bridge = !forceGroundLayer &&
                    (!preferredBridge || preferredBridge.isHighBridge())
                    ? map.tileOccupation.getBridgeOnTile(tile)
                    : undefined;
                return (!this.unreachableTargets.find((target) => target.tile === tile && target.toBridge === !!bridge) &&
                    (unit.zone === ZoneType.Air ||
                        (islandMap?.get(tile, !!bridge) === unitIslandId &&
                            !map.terrain.findObstacles({ tile, onBridge: bridge }, unit).length &&
                            moveHelper.isEligibleTile(tile as any, bridge, preferredBridge as any, preferredTile as any))) &&
                    this.canStopAtTile(unit, tile, !!bridge));
            });
            return finder.getNextTile();
        }
    }
    private findFreeSubCell(unit: Unit, node: PathNode): number | undefined {
        const groundObjects = this.game.map.getGroundObjectsOnTile(node.tile);
        const occupiedByInfantry = groundObjects
            .filter((obj) => obj.isInfantry() &&
            obj.onBridge === !!node.onBridge &&
            obj !== unit)
            .map((inf) => inf.position.desiredSubCell);
        const occupiedByTerrain = groundObjects
            .filter((obj) => obj.isTerrain())
            .map((terrain) => terrain.rules.getOccupiedSubCells(this.game.map.getTheaterType()))
            .flat();
        const allOccupied = [...occupiedByInfantry, ...occupiedByTerrain];
        return INFANTRY_SUB_CELLS.find((subCell) => !allOccupied.includes(subCell));
    }
    private relocateToSubCell(unit: Unit, subCell: number): void {
        unit.position.desiredSubCell = subCell;
        const newOffset = unit.position.computeSubCellOffset(subCell);
        this.targetOffset = newOffset;
        this.currentWaypointLeptons
            .set(unit.moveTrait.currentWaypoint!.tile.rx, unit.moveTrait.currentWaypoint!.tile.ry)
            .multiplyScalar(Coords.LEPTONS_PER_TILE)
            .add(this.targetOffset);
        this.updateDestination(this.path!, this.targetOffset);
        unit.moveTrait.locomotor.onWaypointUpdate?.(unit, this.currentWaypointLeptons, this.destinationLeptons);
    }
    getTargetLinesConfig(unit: Unit): TargetLinesConfig {
        if(this.constructor===MoveTask)this.checkpointActor=unit;
        if (!this.path) {
            const locomotor = new LocomotorFactory(this.game).create(unit);
            if ((this.options?.allowOutOfBoundsTarget ||
                this.game.map.mapBounds.isWithinBounds(this.targetTile)) &&
                unit.rules.movementZone !== MovementZone.Fly &&
                !this.locomotorUsesDirectPath(unit, locomotor) &&
                unit.unitOrderTrait.getCurrentTask()?.isCancelling()) {
                if (!this.groundPathPlan) {
                    const plan = this.computeGroundPath(unit);
                    this.targetLinesConfig.pathNodes = plan.path;
                    if (plan.path.length) {
                        this.groundPathPlan = plan;
                    }
                }
            }
            else {
                unit.moveTrait.locomotor ??= locomotor;
                this.computePath(unit, unit.moveTrait.locomotor);
            }
            this.targetLinesConfig.isRecalc = false;
        }
        return this.targetLinesConfig;
    }
    private log(unit: Unit, message: string): void {
        this.logger.debug(`<${unit.id}>: ${message}`);
    }

    private locomotorUsesDirectPath(unit: Unit, locomotor: any): boolean {
        return !!locomotor?.ignoresTerrain || !!locomotor?.usesDirectPath?.(unit, this.targetTile);
    }
}

registerTaskStateFactory("move", (payload, context) => {
    // Older saves sometimes tagged AttackMoveTask as ordinary move. Its
    // encounter latches and references were not saved; do not silently march.
    if(payload?.isAttackMove===true) throw new Error("Cannot restore legacy attack-move from ordinary movement state");
    const targetCell = validateTaskCell(payload?.targetTile, "move.targetTile");
    const targetTile = context.resolveTile?.(targetCell.rx, targetCell.ry);
    if (!targetTile) {
        throw new Error(
            `Cannot restore move task: target cell ${targetCell.rx},${targetCell.ry} is unresolved`,
        );
    }
    const task = new MoveTask(context.game, targetTile, payload?.toBridge === true);
    task.restoreDeterministicState(payload, context);
    task.restorePlainCheckpoint(payload,context);
    return task;
});
