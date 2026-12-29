import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { AresAcademyRules } from "@/extensions/ares/AresBuildingExtensions";

/**
 * Antares academy rules resolved against one house.
 *
 * Antares keeps the list of academies a house owns and, whenever a unit is
 * created for that house, applies the best bonus every owned academy grants
 * to that unit's class. A whitelist restricts which types an academy trains
 * and a blacklist removes types from it.
 */
export interface AresAcademyResolution {
    /** The veteran bonus granted to the new unit, in the 0..cap scale. */
    bonus: number;
    /** The academy that granted the bonus, for diagnostics. */
    academyName?: string;
}

/**
 * Resolve the academy bonus a house grants to one freshly created techno.
 *
 * `considerAs` selects the class whose bonus applies. The rules mirror the
 * Antares `HouseExt::ApplyAcademy` implementation:
 *
 * - the bonus is the *maximum* over all owned academies, not their sum;
 * - an academy with a non-empty `Academy.Types` whitelist only applies to the
 *   listed types;
 * - an academy with an `Academy.Ignore` blacklist never applies to the listed
 *   types;
 * - a type that is not trainable is never given any bonus.
 */
export function resolveAresAcademyBonus(
    academies: readonly { name: string; rules: AresAcademyRules }[],
    typeName: string,
    considerAs: "infantry" | "aircraft" | "vehicle" | "building",
    trainable: boolean,
): AresAcademyResolution {
    if (!trainable || academies.length === 0) {
        return { bonus: 0 };
    }
    const normalizedType = typeName.trim().toLocaleLowerCase("en-US");
    let bonus = 0;
    let academyName: string | undefined;
    for (const academy of academies) {
        const rules = academy.rules;
        const whitelist = rules.types;
        const isWhitelisted = whitelist.length === 0 ||
            whitelist.some(name => name.trim().toLocaleLowerCase("en-US") === normalizedType);
        const isBlacklisted = rules.ignore.some(name =>
            name.trim().toLocaleLowerCase("en-US") === normalizedType);
        if (!isWhitelisted || isBlacklisted) {
            continue;
        }
        const value = rules[considerAs];
        if (value > bonus) {
            bonus = value;
            academyName = academy.name;
        }
    }
    return bonus === 0 ? { bonus: 0 } : { bonus, academyName };
}

/**
 * Converts an Antares academy bonus into a veteran rank.
 *
 * Antares stores veterancy as a float where 0 is rookie, 1 is veteran and 2
 * is elite, and caps the result with `[General]VeteranCap`. This helper
 * returns only the visible whole rank; VeteranTrait keeps partial progress
 * as XP at creation, so callers must not use this to initialize a unit.
 */
export function resolveAresAcademyVeteranLevel(bonus: number, veteranCap: number): VeteranLevel {
    if (!Number.isFinite(bonus) || bonus <= 0) {
        return VeteranLevel.None;
    }
    const cap = Number.isFinite(veteranCap) ? veteranCap : VeteranLevel.Elite;
    const capped = Math.min(bonus, cap);
    if (capped >= VeteranLevel.Elite) {
        return VeteranLevel.Elite;
    }
    if (capped >= VeteranLevel.Veteran) {
        return VeteranLevel.Veteran;
    }
    return VeteranLevel.None;
}
