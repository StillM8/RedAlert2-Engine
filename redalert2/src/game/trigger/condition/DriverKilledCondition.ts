import { TriggerEventType } from "@/data/map/trigger/TriggerEventType";
import { EventType } from "@/game/event/EventType";
import { TriggerCondition } from "@/game/trigger/TriggerCondition";

/** Ares trigger events 67–68: the attached vehicle or aircraft loses its driver. */
export class DriverKilledCondition extends TriggerCondition {
    private readonly houseReference?: unknown;

    constructor(event: any, trigger: any) {
        super(event, trigger);
        if (event.type === TriggerEventType.DriverKilledByHouse) {
            this.houseReference = event.params?.[1];
        }
    }

    check(context: any, events: any[]): any[] {
        return events
            .filter(event => {
                if (event.type !== EventType.AresDriverKilled || !this.targets.includes(event.target)) {
                    return false;
                }
                return this.houseReference === undefined ||
                    (!!event.sourcePlayer && this.matchesHouse(context, event.sourcePlayer, this.houseReference));
            })
            .map(event => event.target);
    }
}
