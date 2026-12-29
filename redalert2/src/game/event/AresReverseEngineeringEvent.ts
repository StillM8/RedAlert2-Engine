import { EventType } from "./EventType";

export type AresReverseEngineeringKind = "type" | "anything";

/** A successful first-time reverse-engineering transition for map triggers. */
export class AresReverseEngineeringEvent {
    public readonly type: EventType;

    constructor(
        public readonly kind: AresReverseEngineeringKind,
        public readonly owner: any,
        public readonly target: any,
        public readonly source: any,
    ) {
        this.type = EventType.AresReverseEngineering;
    }
}
