import type { NpatchEdition } from "./Edition";

interface BurstTechno {
    isTechno?(): boolean;
    rules?: { ini?: { getBool(key: string, fallback?: boolean): boolean } };
}

interface BurstWeapon {
    burst: number;
    rof: number;
    spawner?: boolean;
}

/** #169 F07b: use the selected weapon's authored ROF for each burst delay.
 * That is equivalent to explicitly setting its BurstDelay slots to that ROF,
 * not applying the independently modified normal end-of-burst recharge
 * again. The type flag is inert for Burst=1 or non-selected editions.
 */
export function getNpatchRofBurstDelay(
    edition: NpatchEdition | undefined, techno: BurstTechno, weapon: BurstWeapon,
): number | undefined {
    if (edition !== "extended-169" || !techno.isTechno?.() || weapon.spawner ||
        !techno.rules?.ini?.getBool("UseROFAsBurstDelays", false) ||
        !Number.isSafeInteger(weapon.burst) || weapon.burst <= 1 ||
        !Number.isFinite(weapon.rof) || weapon.rof < 0) {
        return undefined;
    }
    return Math.trunc(weapon.rof);
}


/** The other #169 F07b rule: add the five-slot art origin table only
 * for a genuine authored multishot burst, independently of ROF delays.
 * Aircraft-spawner launches have a different child-count lifecycle. */
export function usesNpatchAlternateBurstFlh(
    edition: NpatchEdition | undefined, techno: BurstTechno, weapon: BurstWeapon,
): boolean {
    return edition === "extended-169" && techno.isTechno?.() === true && !weapon.spawner &&
        techno.rules?.ini?.getBool("UseAlternateFLH", false) === true &&
        Number.isSafeInteger(weapon.burst) && weapon.burst > 1;
}
