import { EventType } from "@/game/event/EventType";
import { TriggerCondition } from "@/game/trigger/TriggerCondition";

/** Ares event 80: the attached facility first reversed this source type. */
export class ReverseEngineersTypeCondition extends TriggerCondition {
    private readonly objectIndex: number;

    constructor(event: any, trigger: any) {
        super(event, trigger);
        this.objectIndex = Number(event.params[2]);
    }

    check(context: any, events: any[]): boolean {
        const rules = context.rules ?? context.game?.rules;
        if (!Number.isSafeInteger(this.objectIndex) || !rules?.getTechnoByIndex) {
            return false;
        }
        let expectedType: any;
        try {
            expectedType = rules.getTechnoByIndex(this.objectIndex);
        }
        catch {
            return false;
        }
        return events.some((event) =>
            event.type === EventType.AresReverseEngineering &&
            event.kind === "type" &&
            this.targets.includes(event.target) &&
            event.source?.rules === expectedType);
    }
}
