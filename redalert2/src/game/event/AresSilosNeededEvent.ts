import { EventType } from "./EventType";

/**
 * Antares `Message.SilosNeeded`.
 *
 * A house that stores tiberium but owns no Silo to convert it is told about
 * the missing Silo. The message text comes from `[General]
 * Message.SilosNeeded`.
 */
export class AresSilosNeededEvent {
    public readonly type: EventType;
    constructor(
        /** The house that is missing a Silo. */
        public readonly owner: any,
        /** The authored message text. */
        public readonly message: string,
    ) {
        this.type = EventType.AresSilosNeeded;
    }
}
