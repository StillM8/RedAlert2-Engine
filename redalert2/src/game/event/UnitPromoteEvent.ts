import { EventType } from "./EventType";
import type { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";

export class UnitPromoteEvent {
    public readonly type: EventType;
    /**
     * The rank the unit was just promoted TO. Ares presentation settings
     * (Promote.VeteranSound/EliteSound, EVA.VeteranPromoted/ElitePromoted,
     * Promote.VeteranFlash/EliteFlash) select on the achieved rank, not the
     * whole object state.
     */
    constructor(
        public readonly target: any,
        public readonly level: VeteranLevel,
        /**
         * Ares promotes the passengers of a transport with
         * `HandlePromotion(passenger, true, false)`: they change rank, but
         * they stay silent and they do not flash. The owner of the transport
         * is the one who earned the promotion, so the passengers get no
         * announcement and no flourish.
         */
        public readonly silent: boolean = false,
        /**
         * Whether the promoted unit flashes at all. Antares passes `false`
         * for the passengers of a transport, so they change rank without the
         * promotion flourish.
         */
        public readonly flash: boolean = true,
    ) {
        this.type = EventType.UnitPromote;
    }
}
