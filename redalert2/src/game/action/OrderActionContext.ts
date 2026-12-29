import { UnitSelectionLite } from '../gameobject/selection/UnitSelectionLite';
export class OrderActionContext {
    // Runtime callers use the canonical Player object, not a display name.
    private unitSelectionByPlayer: Map<any, UnitSelectionLite>;
    constructor() {
        this.unitSelectionByPlayer = new Map();
    }
    getOrCreateSelection(player: any): UnitSelectionLite {
        let selection = this.unitSelectionByPlayer.get(player);
        if (!selection) {
            selection = new UnitSelectionLite(player);
            this.unitSelectionByPlayer.set(player, selection);
        }
        return selection;
    }
    /** Canonical snapshot-for-hash only. No empty selection is created, and
     * selected IDs cannot be sorted: order validation/formation uses that
     * precise insertion order. Reject foreign player keys instead of silently
     * dropping an unregistered context from an authoritative hash. */
    getCanonicalSelectionState(players: readonly any[]): [number, number[]][] {
        const registered = new Set(players);
        for (const player of this.unitSelectionByPlayer.keys()) {
            if (!registered.has(player)) throw new Error("Unregistered player in LAN order selection context");
        }
        return players.map((player, index) => {
            if (player?.playerListIndex !== index) throw new Error("Invalid canonical LAN player index");
            const ids = this.unitSelectionByPlayer.get(player)?.getOrderedUnitIds() ?? [];
            if (!ids.every(id => Number.isSafeInteger(id) && id >= 0 && id <= 0xffffffff)) {
                throw new Error("Invalid canonical LAN selected object ID");
            }
            return [index, ids];
        });
    }
}
