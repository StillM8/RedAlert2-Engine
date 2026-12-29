import { getEngineerBuildingAction } from "@/extensions/ares/AresMultiEngineer";
import { Order } from "./Order";
import { OrderType } from "./OrderType";
import { PointerType } from "@/engine/type/PointerType";
import { RangeHelper } from "@/game/gameobject/unit/RangeHelper";
import { CaptureBuildingTask } from "@/game/gameobject/task/CaptureBuildingTask";
import { OrderFeedbackType } from "./OrderFeedbackType";
import { HijackVehicleTask } from "@/game/gameobject/task/HijackVehicleTask";
import { getAresVehicleHijackAction } from "@/extensions/ares/AresVehicleThief";
export class CaptureOrder extends Order {
    private game: any;
    constructor(game: any) {
        super(OrderType.Capture);
        this.game = game;
        this.targetOptional = false;
        this.terminal = true;
        this.feedbackType = OrderFeedbackType.Capture;
    }
    getPointerType(isMini: boolean): PointerType {
        if (!this.isValid()) return isMini ? PointerType.NoActionMini : PointerType.NoOccupy;
        if (this.isVehicleHijack()) return isMini ? PointerType.OccupyMini : PointerType.Occupy;
        const action = getEngineerBuildingAction(this.game, this.target.obj);
        if (action.kind === "none") return isMini ? PointerType.NoActionMini : PointerType.NoOccupy;
        if (isMini) return PointerType.OccupyMini;
        return action.kind === "damage" ? PointerType.EngineerDamage : PointerType.Occupy;
    }
    isValid(): boolean {
        if (this.isVehicleHijack()) {
            return true;
        }
        return (!(this.target?.obj?.isDestroyed ||
            !this.target?.obj?.isBuilding() ||
            !this.sourceObject.isInfantry()) &&
            this.target.obj.rules.capturable &&
            this.sourceObject.rules.engineer &&
            !this.game.areFriendly(this.sourceObject, this.target.obj));
    }
    isAllowed(): boolean {
        return this.isValid() && (this.isVehicleHijack() || getEngineerBuildingAction(this.game, this.target.obj).kind !== "none");
    }
    process(): (CaptureBuildingTask | HijackVehicleTask)[] {
        return this.isVehicleHijack()
            ? [new HijackVehicleTask(this.game, this.target.obj)]
            : [CaptureBuildingTask.forPlayerOrder(this.game,this.target.obj)];
    }
    onAdd(tasks: any[], isQueued: boolean): boolean {
        if (!isQueued) {
            const existingCaptureTask = tasks.find((task) => task instanceof CaptureBuildingTask);
            if (this.isValid() &&
                this.isAllowed() &&
                existingCaptureTask &&
                !existingCaptureTask.isCancelling() &&
                existingCaptureTask.target === this.target.obj) {
                if (new RangeHelper(this.game.map.tileOccupation).isInTileRange(this.sourceObject, this.target.obj, 0, Math.SQRT2)) {
                    return false;
                }
            }
        }
        return true;
    }

    private isVehicleHijack(): boolean {
        return !!this.sourceObject?.isInfantry?.() &&
            !!(this.target?.obj?.isVehicle?.() || this.target?.obj?.isAircraft?.()) &&
            getAresVehicleHijackAction(this.sourceObject, this.target.obj, this.game) !== "none";
    }
}
