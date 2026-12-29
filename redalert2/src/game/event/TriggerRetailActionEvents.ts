import { EventType } from "./EventType";

/**
 * Events for the retail Yuri's Revenge trigger actions that need to reach the
 * presentation layer.
 *
 * The trigger actions themselves run in the simulation, while sounds, camera
 * moves, and speech are presentation concerns. The established pattern in this
 * engine is for a trigger action to dispatch an event and for the GUI
 * handler to consume it, so the same mechanism is used here.
 */

/** Play a sound effect at a tile (retail action 98, random waypoint). */
export class TriggerSoundFxAtEvent {
    public readonly type: EventType;
    constructor(public readonly soundId: string, public readonly tile: any) {
        this.type = EventType.TriggerSoundFx;
    }
}

/** Move the camera to a tile (retail actions 48 and 112). */
export class TriggerCameraToEvent {
    public readonly type: EventType;
    constructor(public readonly tile: any, public readonly speed?: number) {
        this.type = EventType.TriggerCameraTo;
    }
}

/** Show a talk bubble over an object (retail action 105). */
export class TriggerTalkBubbleEvent {
    public readonly type: EventType;
    constructor(public readonly object: any, public readonly text: string) {
        this.type = EventType.TriggerTalkBubble;
    }
}

/** Play a particle animation at a tile (retail action 88). */
export class TriggerParticleAnimEvent {
    public readonly type: EventType;
    constructor(public readonly tile: any, public readonly animation: string, public readonly frameCount?: number) {
        this.type = EventType.TriggerParticleAnim;
    }
}

/** Flash the sidebar cameos of a set of objects (retail actions 104 and 131). */
export class TriggerFlashCameoEvent {
    public readonly type: EventType;
    constructor(public readonly objectType: string, public readonly frames?: number) {
        this.type = EventType.TriggerFlashCameo;
    }
}
