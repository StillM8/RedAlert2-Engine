import { EventType } from "./EventType";
export class TriggerTextEvent {
    public readonly type: EventType;
    constructor(public readonly label: any, public readonly integerValue?: number) {
        this.type = EventType.TriggerText;
    }
}
