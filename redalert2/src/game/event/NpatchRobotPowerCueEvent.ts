import { EventType } from "./EventType";

/** Presentation only; the actual checked robot-control state has changed
 * after its initial observation. No simulation input/action fields. */
export class NpatchRobotPowerCueEvent {
    public readonly type = EventType.NpatchRobotPowerCue;
    constructor(public readonly target: any, public readonly offline: boolean) {}
}
