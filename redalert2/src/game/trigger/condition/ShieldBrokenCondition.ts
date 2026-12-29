import { EventType } from "@/game/event/EventType";
import { TriggerCondition } from "@/game/trigger/TriggerCondition";

/** 600 is a transient, object-attached event, not a polling condition. */
export class ShieldBrokenCondition extends TriggerCondition {
    check(_context:unknown,events:{type:EventType;target?:unknown}[]):unknown[] {
        return events.filter(e=>e.type===EventType.PhobosShieldBroken && this.targets.includes(e.target))
            .map(e=>e.target);
    }
}
