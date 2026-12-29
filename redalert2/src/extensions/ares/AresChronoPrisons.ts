/**
 * Normalized Ares Chrono Prison / Abductor data.
 *
 * The normalized model is shared by WeaponRules, TechnoRules, and the live
 * integration seam. Defaults keep ordinary RA2/YR data on its existing path
 * while authored Ares fields opt into the generic behavior.
 */

export interface AresChronoPrisonSection {
    entries: Map<string, string | string[]>;
}

export interface AresChronoPrisonWeaponRules {
    /** Weapon.Abductor; defaults to no. */
    abductor: boolean;
    /** Weapon.Abductor.Temporal; defaults to no. */
    temporal: boolean;
    /** Weapon.Abductor.Anim; absent means no animation. */
    animation?: string;
    /** Weapon.Abductor.ChangeOwner; defaults to no. */
    changeOwner: boolean;
    /** Weapon.Abductor.AbductBelowPercent, normalized to 0..1; defaults to 1. */
    abductBelowPercent: number;
    /** Weapon.Abductor.MaxHealth; 0 disables the health ceiling. */
    maxHealth: number;
}

export interface AresChronoPrisonTechnoRules {
    /** TechnoType.PassengerTurret; defaults to no. */
    passengerTurret: boolean;
    /** TechnoType.ImmuneToAbduction; defaults to no. */
    immuneToAbduction: boolean;
}

const DEFAULT_WEAPON_RULES: AresChronoPrisonWeaponRules = {
    abductor: false,
    temporal: false,
    changeOwner: false,
    abductBelowPercent: 1,
    maxHealth: 0,
};

const DEFAULT_TECHNO_RULES: AresChronoPrisonTechnoRules = {
    passengerTurret: false,
    immuneToAbduction: false,
};

function normalizeKey(value: string): string {
    return value.trim().toLocaleLowerCase("en-US");
}

function getEntry(section: AresChronoPrisonSection, key: string): string | string[] | undefined {
    const expected = normalizeKey(key);
    for (const [actualKey, value] of section.entries) {
        if (normalizeKey(actualKey) === expected) return value;
    }
    return undefined;
}

function getScalar(section: AresChronoPrisonSection, key: string): string | undefined {
    const value = getEntry(section, key);
    if (Array.isArray(value)) return value.length === 1 ? value[0]?.trim() || undefined : undefined;
    return value?.trim() || undefined;
}

function parseBoolean(section: AresChronoPrisonSection, key: string, defaultValue: boolean): boolean {
    const value = getScalar(section, key)?.toLocaleLowerCase("en-US");
    if (value === undefined) return defaultValue;
    if (["yes", "true", "1", "on"].includes(value)) return true;
    if (["no", "false", "0", "off"].includes(value)) return false;
    return defaultValue;
}

function parseAnimation(section: AresChronoPrisonSection): string | undefined {
    const value = getScalar(section, "Abductor.Anim");
    return value && value.length > 0 ? value : undefined;
}

/**
 * Parse an Ares percentage without allowing an out-of-range value to become
 * an unsafe runtime rule. A suffixed value such as 75% is converted to 0.75;
 * an unsuffixed value must already be a fraction in the inclusive 0..1 range.
 */
function parseFraction(
    section: AresChronoPrisonSection,
    key: string,
    defaultValue: number,
): number {
    const raw = getScalar(section, key);
    if (raw === undefined) return defaultValue;

    const hasPercentSuffix = raw.endsWith("%");
    const numericText = hasPercentSuffix ? raw.slice(0, -1).trim() : raw;
    const value = Number(numericText);
    const normalized = hasPercentSuffix ? value / 100 : value;
    return Number.isFinite(normalized) && normalized >= 0 && normalized <= 1
        ? normalized
        : defaultValue;
}

function parseNonNegativeInteger(
    section: AresChronoPrisonSection,
    key: string,
    defaultValue: number,
): number {
    const raw = getScalar(section, key);
    if (raw === undefined || !/^[+]?\d+$/.test(raw)) return defaultValue;
    const value = Number(raw);
    return Number.isSafeInteger(value) && value >= 0 ? value : defaultValue;
}

/**
 * Parse the documented [Weapon] Abductor settings. No abduction effect is
 * performed here; this returns data for a future effect/runtime integration.
 */
export function parseAresChronoPrisonWeapon(
    section: AresChronoPrisonSection,
): AresChronoPrisonWeaponRules | undefined {
    // A weapon that authors none of the Chrono Prison keys carries no
    // Chrono Prison payload, so vanilla weapons stay distinguishable from
    // Ares content that merely left the flags at their defaults.
    const authored = [
        "Abductor",
        "Abductor.Temporal",
        "Abductor.Anim",
        "Abductor.ChangeOwner",
        "Abductor.AbductBelowPercent",
        "Abductor.MaxHealth",
    ].some((key) => getEntry(section, key) !== undefined);
    if (!authored) {
        return undefined;
    }
    return {
        abductor: parseBoolean(section, "Abductor", DEFAULT_WEAPON_RULES.abductor),
        temporal: parseBoolean(section, "Abductor.Temporal", DEFAULT_WEAPON_RULES.temporal),
        animation: parseAnimation(section),
        changeOwner: parseBoolean(section, "Abductor.ChangeOwner", DEFAULT_WEAPON_RULES.changeOwner),
        abductBelowPercent: parseFraction(
            section,
            "Abductor.AbductBelowPercent",
            DEFAULT_WEAPON_RULES.abductBelowPercent,
        ),
        maxHealth: parseNonNegativeInteger(section, "Abductor.MaxHealth", DEFAULT_WEAPON_RULES.maxHealth),
    };
}

/**
 * Parse the documented [TechnoType] settings which participate in the
 * Chrono Prison data contract. Both flags default to no.
 *
 * Returns undefined when the section authors neither Chrono Prison flag, so
 * that content without the Ares feature carries no Ares payload at all.
 * Vanilla Red Alert 2 and Yuri's Revenge rules must not be indistinguishable
 * from Ares content that merely left the flags at their defaults.
 */
export function parseAresChronoPrisonTechno(
    section: AresChronoPrisonSection,
): AresChronoPrisonTechnoRules | undefined {
    const hasPassengerTurret = getEntry(section, "PassengerTurret") !== undefined;
    const hasImmuneToAbduction = getEntry(section, "ImmuneToAbduction") !== undefined;
    if (!hasPassengerTurret && !hasImmuneToAbduction) {
        return undefined;
    }
    return {
        passengerTurret: parseBoolean(section, "PassengerTurret", DEFAULT_TECHNO_RULES.passengerTurret),
        immuneToAbduction: parseBoolean(section, "ImmuneToAbduction", DEFAULT_TECHNO_RULES.immuneToAbduction),
    };
}
