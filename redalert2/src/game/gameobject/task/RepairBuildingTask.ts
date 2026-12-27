import {isAresEngineerRepairable} from "@/extensions/ares/AresBuildingExtensions";
import { BuildingRepairFullEvent } from "@/game/event/BuildingRepairFullEvent";
import { BridgeRepairEvent } from "@/game/event/BridgeRepairEvent";
import { EnterBuildingTask } from "@/game/gameobject/task/EnterBuildingTask";
export class RepairBuildingTask extends EnterBuildingTask {
    isAllowed(e: any): boolean {
        if (this.target.aresAdvancedRubbleTrait?.canRepairWithEngineer?.(this.target)) {
            return !!e.rules.engineer && !this.target.isDestroyed;
        }
        return this.target.cabHutTrait
            ? this.target.cabHutTrait.canRepairBridge()
            : e.rules.engineer &&
                !this.target.isDestroyed &&
                isAresEngineerRepairable(this.target.rules) &&
                this.target.healthTrait.health < 100 &&
                ((!this.target.owner.isCombatant() &&
                    !!this.target.garrisonTrait) ||
                    this.game.areFriendly(e, this.target));
    }
    onEnter(e: any): false | void {
        // Recheck after EnterObjectEvent, before consuming the engineer.
        if (!this.isAllowed(e)) return false;
        if (this.target.aresAdvancedRubbleTrait?.canRepairWithEngineer?.(this.target)) {
            // Ares explicitly preserves the engineer after restoring advanced
            // rubble; do not unspawn/consume it like ordinary engineer repair.
            const restored = this.target.aresAdvancedRubbleTrait.repairWithEngineer(
                this.target,
                e,
                this.game,
            );
            if (restored) {
                this.game.events.dispatch(new BuildingRepairFullEvent(restored, e.owner));
            }
            return;
        }
        this.game.unspawnObject(e);
        if (this.target.cabHutTrait) {
            this.target.cabHutTrait.repairBridge(this.game, e.owner);
            this.game.events.dispatch(new BridgeRepairEvent(e.owner, this.target.centerTile));
        }
        else {
            this.target.healthTrait.healToFull(e, this.game);
            this.game.events.dispatch(new BuildingRepairFullEvent(this.target, e.owner));
        }
    }
}
