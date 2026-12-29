/**
 * The Ares warhead's relative damage.
 *
 * Ares lets a warhead name `RelativeDamage` and a variant for each category
 * of victim. The damage is then a percentage of the victim's own strength
 * rather than a fixed amount, so a heavy vehicle takes more than a light
 * one and a building takes more than a conscript.
 *
 * A positive value is a percentage of the victim's strength. A negative one
 * is a percentage of the victim's remaining health instead, which is how a
 * warhead finishes off a wounded unit.
 *
 * The variant for the victim's category wins over the plain key.
 */

/** The Ares rules that name the relative damage. */
export interface AresRelativeDamageRules {
    /** `RelativeDamage`: the fallback for every category. */
    relativeDamage?: number;
    /** `RelativeDamage.Buildings`. */
    relativeDamageBuildings?: number;
    /** `RelativeDamage.Aircraft`. */
    relativeDamageAircraft?: number;
    /** `RelativeDamage.Infantry`. */
    relativeDamageInfantry?: number;
    /** `RelativeDamage.Vehicles`. */
    relativeDamageVehicles?: number;
    /** `RelativeDamage.Terrain`. */
    relativeDamageTerrain?: number;
}

/** The categories a victim falls into. */
export type AresRelativeDamageCategory =
    | "building"
    | "aircraft"
    | "infantry"
    | "vehicles"
    | "terrain";

/**
 * The relative damage for a victim of the given category.
 *
 * The variant for the category wins when it names a value, and the plain
 * key is the fallback. Zero means the warhead carries no relative damage,
 * which is the case for every warhead that does not name the key.
 */
export function resolveAresRelativeDamage(
    rules: AresRelativeDamageRules | undefined | null,
    category: AresRelativeDamageCategory,
): number {
    if (!rules) {
        return 0;
    }
    const variant = {
        building: rules.relativeDamageBuildings,
        aircraft: rules.relativeDamageAircraft,
        infantry: rules.relativeDamageInfantry,
        vehicles: rules.relativeDamageVehicles,
        terrain: rules.relativeDamageTerrain,
    }[category];
    if (typeof variant === "number" && variant !== 0) {
        return variant;
    }
    return rules.relativeDamage ?? 0;
}

/**
 * The damage the relative damage deals to a victim.
 *
 * A positive value is a percentage of the victim's strength, and a negative
 * one is a percentage of the victim's remaining health.
 *
 * @returns the damage, or zero when the warhead carries no relative damage.
 */
export function calculateAresRelativeDamage(
    rules: AresRelativeDamageRules | undefined | null,
    victim: {
        category: AresRelativeDamageCategory;
        /** The victim's strength, in hit points. */
        strength?: number;
        /** The victim's remaining health, in hit points. */
        health?: number;
    },
): number {
    const relative = resolveAresRelativeDamage(rules, victim.category);
    if (!relative) {
        return 0;
    }
    if (relative < 0) {
        const health = victim.health ?? 0;
        return Math.floor((relative * health) / -100);
    }
    const strength = victim.strength ?? 0;
    return Math.floor((relative * strength) / 100);
}
