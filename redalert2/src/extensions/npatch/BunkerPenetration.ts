import type { NpatchEdition } from "./Edition";

export type BunkerPenetrationMode = "none" | "last" | "all";

/** #169 F23: compare a warhead's signed penetration with the building's
 * signed protection. Strictly stronger positive penetration targets the
 * last entrant, negative penetration's magnitude clears the occupants.
 * Negative protection permits even a zero/default penetration (one
 * occupant). Energy-battery garrisons are excluded by their role, not ID.
 */
export function npatchBunkerPenetrationMode(
    edition: NpatchEdition | undefined, protection: number, penetration: number,
    occupantsPowerBonus: number,
): BunkerPenetrationMode {
    if (edition !== "extended-169" || occupantsPowerBonus > 0 ||
        !Number.isSafeInteger(protection) || !Number.isSafeInteger(penetration) ||
        Math.abs(penetration) <= protection) {
        return "none";
    }
    return penetration < 0 ? "all" : "last";
}
