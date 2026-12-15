/**
 * The Ares superweapon provider state the AI reads.
 *
 * Ares lets a building provide a superweapon: the weapon is only usable
 * while the house owns the provider building. The availability layer already
 * decides whether the weapon is usable; what the AI needs on top of that is
 * the provider's own state, so it can reason about a weapon whose provider is
 * about to fall.
 *
 * The state is a pure read of live game state plus the authored provider
 * list: no wall clock, no unseeded randomness, no iteration-order
 * dependence.
 */
import { buildingProvidesAresSuperWeapon } from "@/extensions/ares/AresSuperWeaponProviders";

/**
 * A provider building as the AI sees it.
 *
 * The interface is deliberately narrow so the AI can read a provider without
 * knowing the engine's building class.
 */
export interface AresSuperWeaponProviderBuildingLike {
    /** The building type's authored name. */
    name?: string;
    /** The building's own rules. */
    rules?: { name?: string; superWeapon?: string; superWeapon2?: string; superWeapons?: string[] };
    /** True while the building is alive and deployed. */
    alive?: boolean;
    /** True while the building is operational (ready, not under EMP, powered). */
    operational?: boolean;
}

/** The provider state of one superweapon. */
export interface AresSuperWeaponProviderState {
    /** The number of provider buildings the house owns. */
    readonly buildingCount: number;
    /** The number of provider buildings that are alive and deployed. */
    readonly aliveCount: number;
    /** The number of provider buildings that are operational. */
    readonly operationalCount: number;
    /** True when at least one provider building is operational. */
    readonly online: boolean;
}

/**
 * Read the provider state of one superweapon.
 *
 * The provider list comes from the authored `SuperWeapon`/`SuperWeapon2`/
 * `SuperWeapons` keys on the building's rules, exactly as the runtime's
 * availability layer reads them, so the AI and the runtime cannot disagree
 * about which building provides which weapon.
 */
export function readAresSuperWeaponProviderState(
    superWeaponName: string,
    buildings: readonly AresSuperWeaponProviderBuildingLike[],
): AresSuperWeaponProviderState {
    let buildingCount = 0;
    let aliveCount = 0;
    let operationalCount = 0;
    for (const building of buildings) {
        if (!buildingProvidesAresSuperWeapon(building, superWeaponName)) {
            continue;
        }
        buildingCount++;
        if (building.alive !== false) {
            aliveCount++;
        }
        if (building.operational !== false) {
            operationalCount++;
        }
    }
    return {
        buildingCount,
        aliveCount,
        operationalCount,
        online: operationalCount > 0,
    };
}

/**
 * Whether the AI should hold a superweapon back.
 *
 * A weapon whose provider building is gone cannot be fired, so the AI must
 * not waste a shot on it. The check reads the live provider state, so a
 * provider that falls (or is sold) immediately stops the weapon.
 *
 * Returns false when the content authors no provider list at all, which
 * keeps the vanilla firing behaviour untouched.
 */
export function aresSuperWeaponProviderBlocksFire(
    superWeaponName: string,
    buildings: readonly AresSuperWeaponProviderBuildingLike[],
): boolean {
    const state = readAresSuperWeaponProviderState(superWeaponName, buildings);
    // No provider building at all means the content authors no provider
    // relationship for this weapon: the vanilla path.
    if (state.buildingCount === 0) {
        return false;
    }
    return !state.online;
}

/**
 * How much a superweapon's provider matters to the AI.
 *
 * A weapon with exactly ONE provider building is fragile: losing that
 * building costs the AI the weapon. A weapon with several providers is
 * robust. The score only reorders the AI's choices among weapons it would
 * fire anyway.
 */
export function aresSuperWeaponProviderScore(
    superWeaponName: string,
    buildings: readonly AresSuperWeaponProviderBuildingLike[],
): number {
    const state = readAresSuperWeaponProviderState(superWeaponName, buildings);
    if (state.buildingCount === 0) {
        return 0;
    }
    // A single provider is worth protecting, so the AI prefers to fire it
    // while it still has the building.
    return state.buildingCount === 1 ? 2 : 0;
}
