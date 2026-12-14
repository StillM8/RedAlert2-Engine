import { ObjectDiscoveredEvent } from "@/game/event/ObjectDiscoveredEvent";
import { EventType } from "@/game/event/EventType";
import { NotifySpawn } from "@/game/gameobject/trait/interface/NotifySpawn";
import { NotifyUnspawn } from "@/game/gameobject/trait/interface/NotifyUnspawn";

/**
 * Antares `Fake`: a building that is a decoy and disappears once an enemy
 * sees it.
 *
 * Antares marks the building so the player is told the building is fake when
 * it is revealed. This trait removes the decoy from the map as soon as an
 * enemy house discovers it, which is the same observable outcome.
 *
 * The trait is only attached to a building whose type authors `Fake=yes`, so
 * an ordinary building never sees it.
 */
export class AresFakeBuildingTrait implements NotifySpawn, NotifyUnspawn {
    private building: any;
    private game: any;
    private unsubscribe?: () => void;
    constructor(building: any, game: any) {
        this.building = building;
        this.game = game;
    }
    [NotifySpawn.onSpawn](_building: any, world: any): void {
        const events = world?.events ?? this.game?.events;
        if (!events?.subscribe) {
            return;
        }
        this.unsubscribe = events.subscribe(EventType.ObjectDiscovered, (event: any) => {
            this.handleDiscovery(event as ObjectDiscoveredEvent);
        });
    }
    [NotifyUnspawn.onUnspawn](): void {
        this.unsubscribe?.();
        this.unsubscribe = undefined;
    }
    private handleDiscovery(event: ObjectDiscoveredEvent): void {
        const building = this.building;
        if (!building || building.isDestroyed || building.isDisposed || !building.isSpawned) {
            return;
        }
        if (event.target !== building) {
            return;
        }
        // Only a house that is not the owner (and not an ally) reveals the
        // decoy. A friendly house looking at its own base does not.
        const owner = building.owner;
        const viewer = event.player;
        if (!owner || !viewer || owner === viewer) {
            return;
        }
        if (this.game?.areFriendly?.(building, viewer)) {
            return;
        }
        this.removeDecoy();
    }
    private removeDecoy(): void {
        const building = this.building;
        if (!building) {
            return;
        }
        // The decoy leaves the map without a destruction event: it was never
        // really there.
        this.game?.unspawnObject?.(building);
        building.dispose?.();
    }
    dispose(): void {
        this.unsubscribe?.();
        this.unsubscribe = undefined;
        this.building = undefined;
    }
}
