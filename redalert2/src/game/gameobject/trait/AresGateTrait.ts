import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { TriggerSoundFxEvent } from "@/game/event/TriggerSoundFxEvent";

/**
 * Antares gate support.
 *
 * A gate is a building that opens while a friendly unit walks through it and
 * slams shut again afterwards. Antares plays `GateUpSound` when the gate
 * opens and `GateDownSound` when it closes.
 *
 * The engine models a gate building as one that never blocks movement (see
 * `Terrain.isBlockerObject`), so the trait only owns the open/closed state
 * and the two sounds.
 */
export interface AresGateState {
    /** True while the gate is open. */
    open: boolean;
    /** The sound to play when the gate opens, if any. */
    upSound?: string;
    /** The sound to play when the gate closes, if any. */
    downSound?: string;
}

/**
 * Resolve the gate's next state.
 *
 * Antares opens the gate while a friendly unit stands on it and closes it
 * again once that unit has left. The rule is expressed as a pure function so
 * it can be tested without a world.
 */
export function resolveAresGateState(friendlyOccupants: number): boolean {
    // A friendly unit on the gate opens it; an empty gate closes it again.
    return friendlyOccupants > 0;
}

/**
 * The trait that owns a gate building's open/closed state.
 */
export class AresGateTrait implements NotifyTick {
    private building: any;
    private open: boolean = false;
    constructor(building: any) {
        this.building = building;
    }
    isOpen(): boolean {
        return this.open;
    }
    getState(): AresGateState {
        const rules = this.building?.rules?.aresBuilding;
        return {
            open: this.open,
            upSound: rules?.gateUpSound,
            downSound: rules?.gateDownSound,
        };
    }
    [NotifyTick.onTick](gameObject: any, world: any): void {
        const building = this.building;
        if (!building?.isSpawned || building.isDestroyed) {
            return;
        }
        const nextOpen = resolveAresGateState(this.countFriendlyOccupants(building, world));
        if (nextOpen === this.open) {
            return;
        }
        this.open = nextOpen;
        this.playGateSound(building, world, nextOpen);
    }
    /**
     * Play the sound for the gate's new state.
     *
     * Antares plays the gate-up sound when the gate opens and the gate-down
     * sound when it closes.
     */
    private playGateSound(building: any, world: any, open: boolean): void {
        const rules = building.rules?.aresBuilding;
        const sound = open ? rules?.gateUpSound : rules?.gateDownSound;
        if (!sound) {
            return;
        }
        world?.events?.dispatch?.(new TriggerSoundFxEvent(sound, building.tile));
    }
    /**
     * The number of friendly units standing on the gate's tile.
     */
    private countFriendlyOccupants(building: any, world: any): number {
        const occupancy = world?.map?.tileOccupation;
        if (!occupancy) {
            return 0;
        }
        let count = 0;
        for (const object of occupancy.getObjectsOnTile(building.tile) ?? []) {
            if (!object?.isTechno?.() || object.isBuilding?.()) {
                continue;
            }
            if (world.areFriendly?.(building, object)) {
                count++;
            }
        }
        return count;
    }
    dispose(): void {
        this.building = undefined;
    }
}
