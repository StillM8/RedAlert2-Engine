import { EventType } from "./EventType";

/** Emitted after an Ares Abductor successfully takes a unit into its hold. */
export class AresAbductionEvent {
    public readonly type = EventType.AresAbduction;

    constructor(
        /** The unit that was taken. */
        public readonly target: any,
        /** The techno that abducted the target. */
        public readonly source: any,
        /** The target's house before an optional ChangeOwner transfer. */
        public readonly targetOwner: any,
        /** The house that owned the abductor when the event occurred. */
        public readonly sourceOwner: any,
    ) {}
}
