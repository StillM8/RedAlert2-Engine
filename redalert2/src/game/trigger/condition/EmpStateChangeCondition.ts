import { TriggerEventType } from "@/data/map/trigger/TriggerEventType";
import { EventType } from "@/game/event/EventType";
import { TriggerCondition } from "@/game/trigger/TriggerCondition";

/** Ares trigger events 62–65: an object enters or leaves EMP. */
export class EmpStateChangeCondition extends TriggerCondition {
    private readonly expectedUnderEMP: boolean;
    private readonly houseReference?: unknown;

    constructor(event: any, trigger: any) {
        super(event, trigger);
        this.expectedUnderEMP = event.type === TriggerEventType.UnderEMP ||
            event.type === TriggerEventType.UnderEMPByHouse;
        if (event.type === TriggerEventType.UnderEMPByHouse ||
            event.type === TriggerEventType.RemovedEMPByHouse) {
            this.houseReference = event.params?.[1];
        }
    }

    check(context: any, events: any[]): any[] {
        return events
            .filter(event => {
                if (event.type !== EventType.AresEmpStateChange ||
                    event.underEMP !== this.expectedUnderEMP ||
                    !this.targets.includes(event.target)) {
                    return false;
                }
                return this.houseReference === undefined ||
                    (!!event.sourcePlayer && this.matchesHouse(context, event.sourcePlayer, this.houseReference));
            })
            .map(event => event.target);
    }
}
