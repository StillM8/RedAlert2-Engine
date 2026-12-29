import type { NpatchEdition } from "./Edition";

interface EmpTarget {
    isInfantry?(): boolean;
    isVehicle?(): boolean;
    isAircraft?(): boolean;
    isBuilding?(): boolean;
    rules?: {
        organic?: boolean;
        powered?: boolean;
        ini?: { getBool(key: string, fallback?: boolean): boolean };
    };
}

/** #169 legacy EMP susceptibility, separate from Ares ImmuneToEMP defaults.
 * Infantry's authored Organic=no must be read from the type's source INI:
 * the shared TechnoRules organic flag is true for infantry by convention.
 */
export function canApplyNpatchLegacyEmp(edition: NpatchEdition | undefined, target: EmpTarget): boolean {
    if (edition !== "extended-169" || !target.rules) return false;
    const { ini } = target.rules;
    if (ini?.getBool("EMPHardened", false)) return false;
    if (target.isInfantry?.()) {
        return ini?.getBool("Organic", true) === false ||
            ini?.getBool("Cyborg", false) === true ||
            ini?.getBool("JumpJet", false) === true ||
            ini?.getBool("BalloonHover", false) === true;
    }
    if (target.isBuilding?.()) return !target.rules.powered;
    if (target.isVehicle?.() || target.isAircraft?.()) return !target.rules.organic;
    return false;
}

/** The legacy pulse's Damage is a duration, scaled by target armor Verses
 * and distance/PercentAtMax, not conventional hit-point damage. Use a
 * single nearest affected cell for each techno instead of stacking its
 * footprint's cells. Counter durations are nonnegative integral ticks.
 */
export function npatchLegacyEmpDuration(
    damage: number, verses: number, cellSpread: number, distance: number, percentAtMax: number,
): number {
    if (!(damage > 0) || !(verses > 0)) return 0;
    const factor = cellSpread > 0
        ? 1 + (percentAtMax - 1) * Math.min(1, Math.max(0, distance / cellSpread))
        : 1;
    const result = damage * verses * factor;
    return Number.isFinite(result) ? Math.max(0, Math.trunc(result)) : 0;
}
