import { EventType } from "./EventType";

/** The shield was intact at the beginning of this received hit and broke in it. */
export class PhobosShieldBrokenEvent {
    readonly type=EventType.PhobosShieldBroken;
    constructor(readonly target: unknown) {}
}
