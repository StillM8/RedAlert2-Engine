import {allowsNpatchControllerBoarding} from "@/extensions/npatch/ControllerBoarding";
import {isNpatchTrappedTransport} from "@/extensions/npatch/TrappedTransport";
import { Order } from "./Order";
import { OrderType } from "./OrderType";
import { PointerType } from "@/engine/type/PointerType";
import { resolveAresCursorPointerTypeOr } from "@/extensions/ares/AresCursors";
import { RangeHelper } from "@/game/gameobject/unit/RangeHelper";
import { OrderFeedbackType } from "./OrderFeedbackType";
import { EnterTransportTask } from "@/game/gameobject/task/EnterTransportTask";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { MoveState } from "@/game/gameobject/trait/MoveTrait";
import { CallbackTask } from "@/game/gameobject/task/system/CallbackTask";
import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
export class EnterTransportOrder extends Order {
    private game: any;
    constructor(game: any) {
        super(OrderType.EnterTransport);
        this.game = game;
        this.targetOptional = false;
        this.terminal = true;
        this.feedbackType = OrderFeedbackType.Enter;
    }
    getPointerType(isMini: boolean): PointerType {
        if (isMini) {
            return this.isAllowed() ? PointerType.OccupyMini : PointerType.NoActionMini;
        }
        // Ares' Cursor.Enter / Cursor.NoEnter are the cursor of the object
        // the mouse hovers over, so they come from the TARGET type here.
        // Without them the vanilla enter cursors are used.
        const cursor = this.target?.obj?.rules?.aresAntaresType?.cursor;
        const enterType = resolveAresCursorPointerTypeOr(cursor?.enter, PointerType.Occupy);
        const noEnterType = resolveAresCursorPointerTypeOr(cursor?.noEnter, PointerType.NoOccupy);
        return this.isAllowed() ? enterType : noEnterType;
    }
    isValid(): boolean {
        return !(!this.target.obj?.isVehicle() ||
            !this.target.obj.transportTrait ||
            !this.target.obj.transportTrait.allowsManualEntry?.() ||
            this.target.obj.isDestroyed ||
            this.target.obj === this.sourceObject ||
            !this.game.areFriendly(this.target.obj, this.sourceObject) ||
            (!this.sourceObject.isVehicle() && !this.sourceObject.isInfantry()));
    }
    rejectsNpatchTrappedTransport(): boolean {
        return isNpatchTrappedTransport(this.game.rules?.npatchEdition, this.target?.obj);
    }
    isAllowed(): boolean {
        if (this.rejectsNpatchTrappedTransport()) return false;
        const target = this.target.obj;
        const source = this.sourceObject;
        // A unit stacked on a different layer than the transport (e.g. on a bridge
        // deck while the transport floats in the water directly below) cannot board
        // it — show NoOccupy instead of letting it teleport-board across layers.
        if (this.game.map.tileOccupation.isTileOccupiedBy(source.tile, target) &&
            !!source.onBridge !== !!target.onBridge) {
            return false;
        }
        return (target.transportTrait.allowsManualEntry?.() !== false &&
            source.zone !== ZoneType.Air &&
            target.zone !== ZoneType.Air &&
            target.transportTrait.unitFitsInside(source) &&
            target.moveTrait.moveState === MoveState.Idle &&
            !target.warpedOutTrait.isActive() &&
            !source.mindControllableTrait?.isActive() &&
            (!source.mindControllerTrait?.isActive() ||
                allowsNpatchControllerBoarding(this.game.rules?.npatchEdition, source, target)));
    }
    process(): (EnterTransportTask | CallbackTask)[] {
        if (this.rejectsNpatchTrappedTransport()) return [];
        const source = this.sourceObject;
        const target = this.target.obj;
        if (this.game.map.terrain.getPassableSpeed(target.tile, source.rules.speedType, source.isInfantry(), source.onBridge)) {
            return [EnterTransportTask.forPlayerOrder(this.game, target)];
        }
        return [
            new CallbackTask(() => {
                if (isNpatchTrappedTransport(this.game.rules?.npatchEdition,target)) return;
                target.unitOrderTrait.addTask(new MoveTask(this.game, source.tile, source.onBridge));
                target.unitOrderTrait.addTask(new CallbackTask(() => {
                    if (this.game.map.terrain.getPassableSpeed(target.tile, source.rules.speedType, source.isInfantry(), source.onBridge)) {
                        source.unitOrderTrait.addTask(new EnterTransportTask(this.game, target));
                    }
                }));
            })
        ];
    }
    onAdd(tasks: any[], isQueued: boolean): boolean {
        if (!isQueued) {
            const existingEnterTask = tasks.find((task) => task instanceof EnterTransportTask);
            if (this.isValid() &&
                this.isAllowed() &&
                existingEnterTask &&
                !existingEnterTask.isCancelling() &&
                existingEnterTask.target === this.target.obj) {
                if (new RangeHelper(this.game.map.tileOccupation).isInTileRange(this.sourceObject, this.target.obj, 0, Math.SQRT2)) {
                    return false;
                }
            }
        }
        return true;
    }
}