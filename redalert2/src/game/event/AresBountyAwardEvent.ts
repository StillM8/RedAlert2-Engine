import { EventType } from "./EventType";

/**
 * Published after the deterministic Ares bounty transaction succeeds and
 * before the victim is removed from the world. `amount` is the authored
 * signed bounty value used by Ares presentation; the clamped ledger delta is
 * intentionally kept on the transaction returned by AresBounty instead of
 * being mislabeled as the display amount. The position is a snapshot so
 * presentation consumers do not depend on the victim's later lifecycle.
 */
export class AresBountyAwardEvent {
    public readonly type: EventType;
    constructor(
        public readonly player: any,
        public readonly source: any,
        public readonly target: any,
        public readonly amount: number,
        public readonly position: any,
        /**
         * The object the amount is shown over.
         *
         * Ares shows the amount on the killer, unless the killer is a
         * missile: a missile is not around long enough to show anything, so
         * its carrier shows the amount instead.
         */
        public readonly displayRecipient: any = undefined,
        /**
         * The victim's building height, in Antares' height units. It is only
         * meaningful for a building; everything else anchors at the unit's
         * own height.
         */
        public readonly buildingHeight: number = 0,
        /**
         * Whether the victim is a building, which anchors the string above
         * the roof rather than above the unit.
         */
        public readonly isBuilding: boolean = false,
        /**
         * Whether the victim is under shroud from the local player's point of
         * view. Antares does not show a bounty the player could not see.
         */
        public readonly shrouded: boolean = false,
    ) {
        this.type = EventType.AresBountyAward;
    }
}
