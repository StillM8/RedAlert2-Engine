import {EventType} from "./EventType";

/** Presentation only, emitted after a successful temporary mind release.
 * The exact house references are captured before the link is removed. */
export class NpatchMindClearedEvent {
    readonly type=EventType.NpatchMindCleared;
    constructor(public readonly controllerOwner:any, public readonly subjectOwner:any) {}
}
