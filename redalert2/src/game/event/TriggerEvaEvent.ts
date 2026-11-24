import { EventType } from "./EventType";
export class TriggerEvaEvent {
    public readonly type: EventType;
    public readonly soundId: string;
    public readonly soundIds: readonly string[];
    constructor(
        sound: string | readonly string[],
        public readonly owner?: any,
        public readonly queue = false,
    ) {
        this.type = EventType.TriggerEva;
        this.soundIds = typeof sound === "string" ? [sound] : [...sound];
        this.soundId = this.soundIds[0] ?? "";
    }
}
