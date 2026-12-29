import { EventType } from "@/game/event/EventType";
import { TriggerCondition } from "@/game/trigger/TriggerCondition";

/** Ares event 79: the attached reversing building gained a new plan. */
export class ReverseEngineersAnythingCondition extends TriggerCondition {
    check(_context: any, events: any[]): boolean {
        return events.some((event) =>
            event.type === EventType.AresReverseEngineering &&
            event.kind === "anything" &&
            this.targets.includes(event.target));
    }
}
