import { selectedOwnGrinderAllows, usesSelectedGrinderEligibility, isConventionalGroundGrinderUnit } from "@/extensions/phobos/GrinderEligibility";
import { Building, BuildStatus } from "@/game/gameobject/Building";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { UnitRecycleEvent } from "@/game/event/UnitRecycleEvent";
import { AresReverseEngineeringEvent } from "@/game/event/AresReverseEngineeringEvent";
import { TriggerEvaEvent } from "@/game/event/TriggerEvaEvent";
import { EnterBuildingTask } from "@/game/gameobject/task/EnterBuildingTask";
export class EnterRecyclerTask extends EnterBuildingTask {
    private isReverseEngineering(e: any): boolean {
        return this.target.rules?.reverseEngineersVictims === true &&
            this.target.rules?.grinding === true &&
            (e.isInfantry() || e.isVehicle()) &&
            e.rules.canBeReversed === true;
    }
    isAllowed(e: any): boolean {
        return (selectedOwnGrinderAllows(this.target,e,this.game) &&
            e.rules.movementZone !== MovementZone.Fly &&
            e.rules.locomotor !== LocomotorType.Chrono &&
            !e.rules.engineer &&
            (this.game.sellTrait.computeRefundValue(e) > 0 || this.isReverseEngineering(e)) &&
            ((e.isInfantry() && this.target.rules.cloning) ||
                this.target.rules.grinding) &&
            !this.target.isDestroyed &&
            this.target.buildStatus === BuildStatus.Ready &&
            e.owner === this.target.owner);
    }
    onEnter(e: any): void | false {
        // EnterBuildingTask dispatches EnterObject before this callback; a
        // synchronous owner/entry change must not grant stale refund or plans.
        if(usesSelectedGrinderEligibility(this.target,this.game)&&isConventionalGroundGrinderUnit(e)&&!this.isAllowed(e))return false;
        if (this.isReverseEngineering(e)) {
            // The grinder's owner receives the technology, owns events 79/80,
            // and is the audience for the first-unlock EVA cue.
            const owner = this.target.owner;
            const planName = e.rules.reversedAs ?? e.rules.name;
            if (owner.production?.addReverseEngineeredPlan(planName)) {
                // Ares event 80 identifies the consumed source type and is
                // raised before event 79's generic successful-reverse event.
                this.game.events.dispatch(new AresReverseEngineeringEvent(
                    "type",
                    owner,
                    this.target,
                    e,
                ));
                this.game.events.dispatch(new AresReverseEngineeringEvent(
                    "anything",
                    owner,
                    this.target,
                    e,
                ));
                const reverseEngineeringEva = e.isVehicle()
                    ? "EVA_ReverseEngineeredVehicle"
                    : "EVA_ReverseEngineeredInfantry";
                this.game.events.dispatch(new TriggerEvaEvent([
                    reverseEngineeringEva,
                    "EVA_NewTechnologyAcquired",
                ], owner, true));
            }
        }
        e.aresVehicleHijackerTrait?.reimburseOnRecycle?.(this.target, this.game);
        this.game.sellTrait.sell(e);
        this.game.events.dispatch(new UnitRecycleEvent(e));
    }
}
