import {allowsNpatchControllerBoarding} from "@/extensions/npatch/ControllerBoarding";
import {PLAYER_BOARDING_TASK,supportsPlayerGroundBoarding,supportedPlayerBoardingInside,validatePlayerBoardingParent} from "./PlayerGroundTransportCheckpoint";
import {registerTaskStateFactory,captureTaskCell,type TaskStateContext} from "./TaskStateRegistry";
import {TaskStatus} from "./system/TaskStatus";
import { Task } from "@/game/gameobject/task/system/Task";
import { MoveOutsideTask } from "@/game/gameobject/task/move/MoveOutsideTask";
import { MoveInsideTask } from "@/game/gameobject/task/move/MoveInsideTask";
import { EnterTransportEvent } from "@/game/event/EnterTransportEvent";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { MoveState, MoveResult } from "@/game/gameobject/trait/MoveTrait";
import { RadialTileFinder } from "@/game/map/tileFinder/RadialTileFinder";
import { MovePositionHelper } from "@/game/gameobject/unit/MovePositionHelper";
import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
import { CallbackTask } from "@/game/gameobject/task/system/CallbackTask";
import { EnterObjectEvent } from "@/game/event/EnterObjectEvent";
enum EnterTransportState {
    MoveToQueueingTile = 0,
    WaitForTurn = 1,
    MoveToTransport = 2,
    EnterTransport = 3,
    ClearTransport = 4
}
interface QueueingNode {
    tile: any;
    onBridge: any;
}
export class EnterTransportTask extends Task {
    private game: any;
    public target: any;
    private movePerformed: boolean = false;
    private initialTargetTile: any;
    private state: EnterTransportState;
    private queueingNode?: QueueingNode;
    private checkpointActor?:any;
    private wasFirstAtEntry=false;
    constructor(game: any, target: any,private readonly playerOrder=false) {
        super();
        this.game = game;
        this.target = target;
        this.preventOpportunityFire = false;
    }
    static forPlayerOrder(game:any,target:any):EnterTransportTask{
        return new EnterTransportTask(game,target,true);
    }
    /** An explicit isolated first rider already queued at a stationary
     * conventional ground vehicle, before the actual MoveInsideTask finishes. */
    capturePlayerGroundBoardingCheckpoint():Record<string,unknown>|undefined{
        const actor=this.checkpointActor,host=this.target;
        if(!this.playerOrder||!this.wasFirstAtEntry||this.status!==TaskStatus.Running||this.state!==EnterTransportState.MoveToTransport||
            !this.movePerformed||this.queueingNode!==undefined||this.initialTargetTile!==host.tile||
            !actor?.unitOrderTrait?.isIsolatedTask?.(this)||!supportsPlayerGroundBoarding(this.game,actor,host)||
            this.children.length!==1||this.children[0].constructor!==MoveInsideTask)return undefined;
        const base=super.getDeterministicState(),child=(this.children[0] as MoveInsideTask).capturePlayerGroundBoardingInside(actor,host);
        if(!supportedPlayerBoardingInside(child,actor,host))return undefined;
        return {...base,type:PLAYER_BOARDING_TASK,version:1,actor:actor.id,host:host.id,
            initialTargetTile:captureTaskCell(this.initialTargetTile),children:[child]};
    }
    getDeterministicState():Record<string,unknown>{
        return this.capturePlayerGroundBoardingCheckpoint()??super.getDeterministicState();
    }
    static fromPlayerGroundBoarding(payload:any,context:TaskStateContext):EnterTransportTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host);
        if(!host||context.resolveObjectById?.(payload?.actor)!==actor)
            throw Error("Invalid player ground boarding actor or host");
        validatePlayerBoardingParent(payload,context,actor,host);
        const task=EnterTransportTask.forPlayerOrder(context.game,host);
        task.checkpointActor=actor;
        task.wasFirstAtEntry=true;
        task.initialTargetTile=host.tile;
        task.state=EnterTransportState.MoveToTransport;
        task.movePerformed=true;
        // No onStart, duplicate queue push, retarget, or random draw. The
        // registry restores the independent actual MoveInsideTask child.
        return task;
    }
    isAllowed(unit: any): boolean {
        return (!this.target.isDestroyed &&
            !this.target.isCrashing &&
            this.game.areFriendly(this.target, unit) &&
            unit.zone !== ZoneType.Air &&
            this.target.zone !== ZoneType.Air &&
            this.target.transportTrait.unitFitsInside(unit) &&
            this.target.moveTrait.moveState === MoveState.Idle &&
            !this.target.warpedOutTrait.isActive() &&
            !unit.mindControllableTrait?.isActive() &&
            (!unit.mindControllerTrait?.isActive() ||
                allowsNpatchControllerBoarding(this.game.rules?.npatchEdition, unit, this.target)));
    }
    onStart(unit: any): void {
        if(this.playerOrder)this.checkpointActor=unit;
        if (!this.target.transportTrait) {
            throw new Error(`Unit ${this.target.name} is not a valid transport`);
        }
        this.initialTargetTile = this.target.tile;
        if (this.target.transportTrait.addToLoadQueue(unit) > 0) {
            this.state = EnterTransportState.MoveToQueueingTile;
        }
        else {
            this.wasFirstAtEntry = this.playerOrder;
            this.state = EnterTransportState.MoveToTransport;
        }
    }
    onEnd(unit: any): void {
        if (!this.target.isDestroyed) {
            this.target.transportTrait?.removeFromLoadQueue(unit);
        }
    }
    onTick(unit: any): boolean {
        // A destroyed carrier cannot service its queue, even when it never
        // moved. In particular, a non-first rider must not wait forever.
        if (this.target.isDestroyed ||
            (this.isCancelling() && this.state !== EnterTransportState.EnterTransport) ||
            this.state === EnterTransportState.ClearTransport ||
            unit.moveTrait.isDisabled()) {
            return true;
        }
        if (this.target.tile !== this.initialTargetTile ||
            this.target.moveTrait.moveState !== MoveState.Idle) {
            return true;
        }
        if (this.state === EnterTransportState.MoveToQueueingTile) {
            const moveHelper = new MovePositionHelper(this.game.map);
            const targetBridge = this.target.onBridge
                ? this.game.map.tileOccupation.getBridgeOnTile(this.target.tile)
                : undefined;
            let selectedBridge: any;
            const queueingTile = new RadialTileFinder(this.game.map.tiles, this.game.map.mapBounds, this.target.tile, this.target.getFoundation(), 1, 1, (tile: any) => {
                const bridges = [this.game.map.tileOccupation.getBridgeOnTile(tile)];
                if (bridges[0])
                    bridges.push(undefined);
                for (const bridge of bridges) {
                    if (this.game.map.terrain.getPassableSpeed(tile, unit.rules.speedType, unit.isInfantry(), !!bridge) > 0 &&
                        moveHelper.isEligibleTile(tile, bridge, targetBridge, this.target.tile)) {
                        selectedBridge = bridge;
                        return true;
                    }
                }
                return false;
            }).getNextTile();
            if (!queueingTile) {
                return true;
            }
            this.children.push(new MoveTask(this.game, queueingTile, !!selectedBridge, {
                closeEnoughTiles: 5
            }));
            this.children.push(new CallbackTask(() => {
                if (![MoveResult.Success, MoveResult.CloseEnough].includes(unit.moveTrait.lastMoveResult)) {
                    this.cancel();
                }
            }));
            this.queueingNode = { tile: queueingTile, onBridge: selectedBridge };
            this.state = EnterTransportState.WaitForTurn;
            return false;
        }
        if (this.state === EnterTransportState.WaitForTurn) {
            if (!this.target.transportTrait.unitIsFirstInLoadQueue(unit)) {
                return false;
            }
            this.queueingNode = undefined;
            this.state = EnterTransportState.MoveToTransport;
        }
        if (this.state === EnterTransportState.MoveToTransport) {
            if (!this.isAllowed(unit)) {
                return true;
            }
            // The passenger must be on the SAME layer as the transport to board.
            // isTileOccupiedBy is purely coordinate-based, so without this a unit on
            // a bridge deck would "board" a transport floating in the water directly
            // below it (same rx,ry, different layer) without ever leaving the bridge.
            const coLocated = this.game.map.tileOccupation.isTileOccupiedBy(unit.tile, this.target) &&
                !!unit.onBridge === !!this.target.onBridge;
            if (!coLocated) {
                if (this.movePerformed) {
                    return true;
                }
                this.children.push(new MoveInsideTask(this.game, this.target));
                this.movePerformed = true;
                this.preventOpportunityFire = true;
                return false;
            }
            this.state = EnterTransportState.EnterTransport;
        }
        if (this.state === EnterTransportState.EnterTransport) {
            if (!this.isAllowed(unit) || this.isCancelling()) {
                this.children.push(new MoveOutsideTask(this.game, this.target));
                this.state = EnterTransportState.ClearTransport;
                return false;
            }
            const board = () => this.game.limboObject(unit, {
                selected: false,
                controlGroup: this.game
                    .getUnitSelection()
                    .getOrCreateSelectionModel(unit)
                    .getControlGroupNumber(),
                inTransport: true
            });
            // #169 retains the actual acquired link while this infantry is
            // held. Suppress only the unspawn caused by this validated entry.
            if (unit.mindControllerTrait?.isActive() &&
                allowsNpatchControllerBoarding(this.game.rules?.npatchEdition, unit, this.target)) {
                unit.mindControllerTrait.withPreservedNpatchBoarding(board);
            } else board();
            this.game.events.dispatch(new EnterTransportEvent(this.target));
            this.game.events.dispatch(new EnterObjectEvent(this.target, unit));
            this.target.transportTrait.units.push(unit);
            return true;
        }
        return false;
    }
    getTargetLinesConfig(unit: any) {
        return {
            target: this.queueingNode ? undefined : this.target,
            pathNodes: this.queueingNode ? [this.queueingNode] : []
        };
    }
}

registerTaskStateFactory(PLAYER_BOARDING_TASK,EnterTransportTask.fromPlayerGroundBoarding);
