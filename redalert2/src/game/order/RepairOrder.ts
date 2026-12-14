import { Order } from "./Order";
import { OrderType } from "./OrderType";
import { PointerType } from "@/engine/type/PointerType";
import { RangeHelper } from "../gameobject/unit/RangeHelper";
import { RepairBuildingTask } from "../gameobject/task/RepairBuildingTask";
import { OrderFeedbackType } from "./OrderFeedbackType";
export class RepairOrder extends Order {
    private game: any;
    public targetOptional: boolean = false;
    public terminal: boolean = true;
    public feedbackType: OrderFeedbackType = OrderFeedbackType.Repair;
    constructor(game: any) {
        super(OrderType.Repair);
        this.game = game;
    }
    getPointerType(isMini: boolean): PointerType {
        if (isMini) {
            return this.isAllowed()
                ? PointerType.OccupyMini
                : PointerType.NoActionMini;
        }
        return this.isAllowed()
            ? PointerType.RepairMove
            : PointerType.NoRepair;
    }
    isValid(): boolean {
        const target = this.target.obj;
        if (!(target?.isBuilding() &&
            !target.isDestroyed &&
            this.sourceObject.isInfantry() &&
            this.sourceObject.rules.engineer)) {
            return false;
        }
        // Ares Advanced Rubble is repaired by an engineer entering it and is
        // intentionally independent from normal Repairable/ownership rules.
        if (target.aresAdvancedRubbleTrait?.canRepairWithEngineer?.(target)) {
            return true;
        }
        return ((!target.owner.isCombatant() &&
            (!!target.garrisonTrait || !!target.cabHutTrait)) ||
            this.game.areFriendly(target, this.sourceObject));
    }
    isAllowed(): boolean {
        const target = this.target.obj;
        if (target.aresAdvancedRubbleTrait?.canRepairWithEngineer?.(target)) {
            return true;
        }
        if (target.cabHutTrait) {
            return target.cabHutTrait.canRepairBridge();
        }
        // Antares `EngineerRepairable` overrides the building's `Repairable`
        // flag for engineers: an explicit no keeps an engineer away even from
        // a building that would otherwise be repairable.
        const engineerRepairable = target.rules.aresBuilding?.engineerRepairable;
        const repairable = engineerRepairable !== undefined
            ? engineerRepairable
            : target.rules.repairable;
        return !!(repairable && target.healthTrait.health < 100);
    }
    process() {
        const target = this.target.obj;
        return [new RepairBuildingTask(this.game, target)];
    }
    onAdd(tasks: any[], isQueued: boolean): boolean {
        if (!isQueued) {
            const repairTask = tasks.find(task => task instanceof RepairBuildingTask);
            if (this.isValid() &&
                this.isAllowed() &&
                repairTask &&
                !repairTask.isCancelling() &&
                repairTask.target === this.target.obj) {
                if (new RangeHelper(this.game.map.tileOccupation).isInTileRange(this.sourceObject, this.target.obj, 0, Math.SQRT2)) {
                    return false;
                }
            }
        }
        return true;
    }
}
