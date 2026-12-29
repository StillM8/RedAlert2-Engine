import type { Building } from "../gameobject/Building";
import { EventType } from "./EventType";
export class FactoryProduceUnitEvent {
    public readonly type: EventType;
    // Only deliveries that consume a normal production ticket set this.
    // Only successful free-clone delivery supplies its actual source. Paid
    // deliveries keep their existing flag and need no cloning provenance.
    constructor(public readonly target: any, public readonly paid: boolean = false,
        public readonly cloningSource?: Building) {
        this.type = EventType.FactoryProduceUnit;
    }
}
