import { resolveTriggerHousePlayer } from "@/game/trigger/HouseReference";
import { TechTypeExistsCondition } from "@/game/trigger/condition/TechTypeExistsCondition";

/** Ares event 81: the trigger house owns at least the requested count. */
export class HouseOwnsTechnoTypeCondition extends TechTypeExistsCondition {
    check(context: any): boolean {
        const owner = this.player ?? resolveTriggerHousePlayer(context, this.trigger);
        const count = owner ? this.count(context, owner) : undefined;
        return count !== undefined && count >= this.minimum;
    }
}
