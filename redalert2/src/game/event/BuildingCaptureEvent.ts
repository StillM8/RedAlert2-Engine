import { EventType } from "./EventType";
export class BuildingCaptureEvent {
    public readonly type: EventType;
    constructor(
        public readonly target: any,
        /** The house that owned the building before the capture. */
        public readonly oldOwner?: any,
    ) {
        this.type = EventType.BuildingCapture;
    }
}
