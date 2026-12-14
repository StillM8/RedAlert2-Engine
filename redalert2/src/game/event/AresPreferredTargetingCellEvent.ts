import { EventType } from "./EventType";

/**
 * Published when the Ares AI preferred targeting cell changes.
 *
 * Ares lets a map set the cell the built-in AI aims its superweapons at.
 * The cell belongs to one house, so the consumer draws the marker only for
 * the local player's own house.
 *
 * The cell is a snapshot: it does not change when the world is rebuilt.
 */
export class AresPreferredTargetingCellEvent {
    public readonly type: EventType;

    constructor(
        /** The house the preference belongs to. */
        public readonly player: any,
        /** The kind of preference. */
        public readonly kind: "offensive" | "defensive",
        /**
         * The cell the AI will strike, or undefined when the preference was
         * cleared.
         */
        public readonly cell?: { rx: number; ry: number },
    ) {
        this.type = EventType.AresPreferredTargetingCell;
    }
}
