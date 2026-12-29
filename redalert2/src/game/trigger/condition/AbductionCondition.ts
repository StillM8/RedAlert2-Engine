import { TriggerEventType } from "@/data/map/trigger/TriggerEventType";
import { EventType } from "@/game/event/EventType";
import { TriggerCondition } from "@/game/trigger/TriggerCondition";

/** Ares trigger events 71–74 for objects entering or creating abductions. */
export class AbductionCondition extends TriggerCondition {
    private readonly houseReference?: unknown;

    constructor(event: any, trigger: any) {
        super(event, trigger);
        if (event.type === TriggerEventType.AbductedByHouse ||
            event.type === TriggerEventType.AbductsSomethingOfHouse) {
            this.houseReference = event.params?.[1];
        }
    }

    check(context: any, events: any[]): any[] {
        return events
            .filter(event => {
                if (event.type !== EventType.AresAbduction) return false;
                const abducted = this.event.type === TriggerEventType.Abducted ||
                    this.event.type === TriggerEventType.AbductedByHouse;
                const attachedObject = abducted ? event.target : event.source;
                if (!this.targets.includes(attachedObject)) return false;

                if (this.houseReference === undefined) return true;
                const house = abducted ? event.sourceOwner : event.targetOwner;
                return !!house && this.matchesHouse(context, house, this.houseReference);
            })
            .map(event => this.event.type === TriggerEventType.Abducted ||
                this.event.type === TriggerEventType.AbductedByHouse
                ? event.target
                : event.source);
    }
}
