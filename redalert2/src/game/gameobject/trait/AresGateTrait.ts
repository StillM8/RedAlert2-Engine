import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { TriggerSoundFxEvent } from "@/game/event/TriggerSoundFxEvent";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";

/**
 * Antares gate support.
 *
 * A gate is a building that opens while a friendly unit walks through it and
 * closes afterwards. The Ares/Tiberian Sun convention is DOWN = opening
 * and UP = closing.
 *
 * Passage is resolved by Terrain using the actual moving unit and its current
 * relation to the owner. This trait owns the derived occupancy state and sounds.
 */
export interface AresGateState {
    /** True while the gate is open. */
    open: boolean;
    /** The sound to play when the gate closes, if any. */
    upSound?: string;
    /** The sound to play when the gate opens, if any. */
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
    constructor(building: any, private readonly audioVisual?: {gateUp?: string; gateDown?: string}) {
        this.building = building;
    }
    isOpen(): boolean {
        return this.open;
    }
    getState(): AresGateState {
        const rules = this.building?.rules?.aresBuilding;
        return {
            open: this.open,
            upSound: rules?.gateUpSound ?? this.audioVisual?.gateUp,
            downSound: rules?.gateDownSound ?? this.audioVisual?.gateDown,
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
     * Use the documented down/open, up/close direction, with each individual
     * per-building entry falling back to its AudioVisual default.
     */
    private playGateSound(building: any, world: any, open: boolean): void {
        const state = this.getState();
        const sound = open ? state.downSound : state.upSound;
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
            // Path reservations also appear in tile occupation. Only a
            // live friendly ground unit actually on this cell opens the gate.
            if (!(object?.isVehicle?.() || object?.isInfantry?.()) || object.tile !== building.tile ||
                object.zone !== ZoneType.Ground || !object.isSpawned || object.isDestroyed || object.isDisposed) {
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
