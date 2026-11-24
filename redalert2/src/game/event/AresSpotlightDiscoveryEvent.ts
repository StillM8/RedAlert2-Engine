import { EventType } from "./EventType";

/** A discrete occurrence of a spotlight finding an enemy for its attached techno. */
export class AresSpotlightDiscoveryEvent {
    public readonly type = EventType.AresSpotlightDiscovery;

    constructor(
        /** The techno whose spotlight found an enemy; trigger events 35/66 attach here. */
        public readonly target: any,
        /** The enemy discovered during this occurrence. */
        public readonly enemy: any,
    ) {}
}
