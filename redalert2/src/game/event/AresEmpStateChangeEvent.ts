import { EventType } from "./EventType";

/** Emitted when an object is actually disabled by EMP or reactivated. */
export class AresEmpStateChangeEvent {
    public readonly type = EventType.AresEmpStateChange;

    constructor(
        public readonly target: any,
        public readonly underEMP: boolean,
        public readonly sourcePlayer?: any,
    ) {}
}
