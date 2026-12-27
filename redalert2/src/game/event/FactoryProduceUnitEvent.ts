import { EventType } from "./EventType";
export class FactoryProduceUnitEvent {
    public readonly type: EventType;
    // Only deliveries that consume a normal production ticket set this.
    // Free clones share the event but retain their existing presentation.
    constructor(public readonly target: any, public readonly paid: boolean = false) {
        this.type = EventType.FactoryProduceUnit;
    }
}
