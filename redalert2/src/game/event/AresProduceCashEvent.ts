import { EventType } from "./EventType";

/**
 * Published when a building pays out cash that Antares wants shown as a
 * flying string over the building.
 *
 * Antares' `ProduceCashDisplay` queues the payout on the building's own
 * flying-string ticker. The engine has no flying-string renderer, so the
 * shared HUD message channel is this engine's equivalent presentation path.
 */
export class AresProduceCashEvent {
    public readonly type: EventType;
    constructor(
        public readonly building: any,
        public readonly amount: number,
    ) {
        this.type = EventType.AresProduceCash;
    }
}
