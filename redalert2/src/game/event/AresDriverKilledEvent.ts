import { EventType } from "./EventType";

/** Emitted after KillDriver removes a techno's driver. */
export class AresDriverKilledEvent {
    public readonly type = EventType.AresDriverKilled;

    constructor(
        public readonly target: any,
        public readonly sourcePlayer?: any,
    ) {}
}
