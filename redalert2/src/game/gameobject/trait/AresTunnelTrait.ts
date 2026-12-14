import { NotifyDestroy } from "@/game/gameobject/trait/interface/NotifyDestroy";
import { NotifySpawn } from "@/game/gameobject/trait/interface/NotifySpawn";
import { NotifyUnspawn } from "@/game/gameobject/trait/interface/NotifyUnspawn";

/**
 * Antares `Tunnel`: a building that is an entrance to a tunnel network.
 *
 * Antares groups tunnel buildings by the tunnel type they name. Friendly
 * infantry that enters one tunnel building is carried through the network
 * and comes out at another tunnel building of the same type.
 *
 * The engine's tunnel support is the Tunnel *locomotor* for mobile units,
 * which is a different mechanic. This trait implements the building side:
 * the network membership, the passenger list and the transfer between two
 * tunnel buildings of the same type.
 */

/** The tunnel type a building belongs to, or undefined when it is not a tunnel. */
export function getAresTunnelType(building: any): string | undefined {
    const tunnel = building?.rules?.aresBuilding?.tunnel;
    if (!tunnel) {
        return undefined;
    }
    return tunnel.trim().toLocaleLowerCase("en-US");
}

/** True when the building is a tunnel entrance. */
export function isAresTunnelBuilding(building: any): boolean {
    return getAresTunnelType(building) !== undefined;
}

/**
 * Find the tunnel buildings of the same house that share a tunnel type.
 *
 * The result is sorted by the building's name so the choice of exit is
 * deterministic in a lockstep multiplayer game.
 */
export function findAresTunnelNetwork(building: any): any[] {
    const tunnelType = getAresTunnelType(building);
    if (!tunnelType) {
        return [];
    }
    const owner = building?.owner;
    if (!owner?.buildings) {
        return [];
    }
    return [...owner.buildings as Iterable<any>]
        .filter((candidate: any) =>
            candidate !== building &&
            !candidate.isDestroyed &&
            candidate.isSpawned &&
            getAresTunnelType(candidate) === tunnelType)
        .sort((left: any, right: any) => {
            const leftName = String(left?.name ?? "").trim().toLocaleLowerCase("en-US");
            const rightName = String(right?.name ?? "").trim().toLocaleLowerCase("en-US");
            if (leftName !== rightName) {
                return leftName < rightName ? -1 : 1;
            }
            return (left?.id ?? 0) - (right?.id ?? 0);
        });
}

/**
 * The trait that owns a tunnel building's network membership and its
 * passengers.
 */
export class AresTunnelTrait implements NotifySpawn, NotifyUnspawn, NotifyDestroy {
    private building: any;
    private passengers: any[] = [];
    constructor(building: any) {
        this.building = building;
    }
    /** The passengers currently inside the tunnel. */
    getPassengers(): any[] {
        return [...this.passengers];
    }
    [NotifySpawn.onSpawn](): void {
        this.passengers = [];
    }
    [NotifyUnspawn.onUnspawn](): void {
        this.passengers = [];
    }
    /**
     * Antares kills the passengers when the last tunnel of a network is lost.
     * A tunnel that is still part of a network hands its passengers over to
     * the remaining tunnels instead.
     */
    [NotifyDestroy.onDestroy](target: any, context: any): void {
        const network = findAresTunnelNetwork(target);
        if (network.length === 0) {
            for (const passenger of this.passengers) {
                context?.destroyObject?.(passenger);
            }
            this.passengers = [];
            return;
        }
        // Hand the passengers to the next tunnel of the network so they are
        // not lost when this entrance dies.
        const next = network[0];
        const nextTrait = next?.tunnelTrait;
        if (nextTrait) {
            nextTrait.passengers.push(...this.passengers);
        }
        this.passengers = [];
    }
    /**
     * Move a passenger into the tunnel network.
     */
    enterTunnel(passenger: any, world: any): boolean {
        if (!passenger || passenger.isDestroyed) {
            return false;
        }
        this.passengers.push(passenger);
        world?.unspawnObject?.(passenger);
        return true;
    }
    /**
     * Release a passenger at the given exit tunnel.
     */
    exitTunnel(passenger: any, exit: any, world: any): boolean {
        const index = this.passengers.indexOf(passenger);
        if (index === -1) {
            return false;
        }
        this.passengers.splice(index, 1);
        if (!exit?.isSpawned) {
            return false;
        }
        world?.spawnObject?.(passenger, exit.tile);
        return true;
    }
    dispose(): void {
        this.passengers = [];
        this.building = undefined;
    }
}
