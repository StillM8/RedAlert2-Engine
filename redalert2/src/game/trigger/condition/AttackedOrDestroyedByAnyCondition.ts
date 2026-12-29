import { EventType } from "@/game/event/EventType";
import { TriggerCondition } from "@/game/trigger/TriggerCondition";

/** Ares event 83 includes any attack source and fatal hits. */
export class AttackedOrDestroyedByAnyCondition extends TriggerCondition {
    check(context: any, events: any[]): any[] {
        return events
            .filter((event) => {
                const target = event.target;
                return (event.type === EventType.ObjectAttacked || event.type === EventType.ObjectDestroy) &&
                    !!target &&
                    (typeof target.isTechno !== "function" || target.isTechno()) &&
                    this.targets.includes(target);
            })
            .map((event) => event.target);
    }
}
