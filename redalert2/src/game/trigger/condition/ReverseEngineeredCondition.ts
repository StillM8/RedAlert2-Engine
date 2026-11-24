import { resolveTriggerHousePlayer } from "@/game/trigger/HouseReference";
import { TriggerCondition } from "@/game/trigger/TriggerCondition";

/** Ares event 78: the trigger house currently has this reversed output plan. */
export class ReverseEngineeredCondition extends TriggerCondition {
    private readonly objectIndex: number;

    constructor(event: any, trigger: any) {
        super(event, trigger);
        this.objectIndex = Number(event.params[2]);
    }

    check(context: any): boolean {
        const owner = this.player ?? resolveTriggerHousePlayer(context, this.trigger);
        const production = owner?.production;
        const rules = context.rules ?? context.game?.rules;
        if (!Number.isSafeInteger(this.objectIndex) || !production || !rules?.getTechnoByIndex) {
            return false;
        }
        try {
            const output = rules.getTechnoByIndex(this.objectIndex);
            return production.hasReverseEngineeredPlan(output);
        }
        catch {
            // A malformed or unresolved map ID must not match another type.
            return false;
        }
    }
}
