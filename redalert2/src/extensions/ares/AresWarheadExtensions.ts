/**
 * Antares 3.0p1 `[Warhead]` extension keys that the engine did not read yet.
 *
 * Every parser here returns `undefined` when the authored content omits the
 * key, so a vanilla Red Alert 2 or Yuri's Revenge warhead carries no Ares
 * payload at all and the runtime keeps behaving exactly as it does today.
 *
 * The reference is the Antares 3.0p1 `src/Ext/WarheadType/Body.cpp` and the
 * hooks in `src/Ext/WarheadType/Hooks.Damage.cpp` / `Hooks.CellSpread.cpp`.
 */

/** Rank-specific values, mirroring Antares' `Promotable<T>` template. */
export interface AresPromotableValue<T> {
    rookie: T;
    veteran: T;
    elite: T;
}

export interface AresCullingRules {
    /**
     * Health band the victim must be in for the cull to apply.
     *
     * A positive value is a health percentage; a non-positive value is the
     * negated damage state the victim may be in at most.
     */
    belowHealth: AresPromotableValue<number>;
    /**
     * Chance in percent that the cull kills the victim. A negative value
     * means the cull always kills.
     */
    chance: AresPromotableValue<number>;
}

export interface AresDeathWeaponSuppressionRules {
    /** Death weapons are suppressed against vehicles. */
    vehicles: boolean;
    /** Death weapons are suppressed against infantry. */
    infantry: boolean;
    /** TechnoType names whose death weapons are suppressed. */
    types: string[];
}

export interface AresWarheadExtensionRules {
    /** Ares `CellSpread.MaxAffect`: how many times a cell spread may hit one object. */
    cellSpreadMaxAffect?: number;
    /** Ares `Culling.%sBelowHealth` / `Culling.%sChance`. */
    culling?: AresCullingRules;
    /** Ares `DeathWeapon.Suppress*`. */
    deathWeaponSuppression?: AresDeathWeaponSuppressionRules;
    /** Ares `Temporal.HealthFactor`: the health fraction a temporal hit leaves behind. */
    temporalHealthFactor?: number;
    /** Ares `IronCurtain.Flash`: whether the iron curtain flash plays. */
    ironCurtainFlash?: boolean;
    /** Ares `UnitLost.Suppress`: the "unit lost" message is not shown. */
    unitLostSuppress: boolean;
    /** Ares `DieSound.Override`: the sound played instead of the victim's own. */
    dieSoundOverride?: string;
    /** Ares `VoiceDie.Override`: the voice played instead of the victim's own. */
    voiceDieOverride?: string;
    /** Ares `PreImpactAnim.Moves`: the projectile keeps moving during the pre-impact animation. */
    preImpactAnimMoves: boolean;
    /** Ares `IonCannon.Blast`: the blast animation played at the impact point. */
    ionCannonBlast?: string;
    /** Ares `IonCannon.Beam`: the beam animation played before the blast. */
    ionCannonBeam?: string;
}

interface IniSectionLike {
    entries: ReadonlyMap<string, string | string[]>;
    has?(key: string): boolean;
    getString?(key: string, defaultValue?: string): string;
    getNumber?(key: string, defaultValue?: number): number;
    getBool?(key: string, defaultValue?: boolean): boolean;
}

function normalizeKey(value: string): string {
    return value.trim().toLocaleLowerCase("en-US");
}

/** Read an INI key case-insensitively, because INI key spelling is not significant. */
export function findAresEntry(
    section: IniSectionLike,
    key: string,
): string | string[] | undefined {
    const wanted = normalizeKey(key);
    for (const [entryKey, value] of section.entries) {
        if (normalizeKey(entryKey) === wanted) return value;
    }
    return undefined;
}

function firstValue(value: string | string[] | undefined): string | undefined {
    if (Array.isArray(value)) return value[0];
    return value;
}

/** Reads a trimmed string value, or undefined when the key is absent or empty. */
function readString(section: IniSectionLike, key: string): string | undefined {
    const text = firstValue(findAresEntry(section, key))?.trim();
    return text ? text : undefined;
}

/** Reads a numeric value; undefined when the key is absent or unparsable. */
function readNumber(section: IniSectionLike, key: string): number | undefined {
    const text = firstValue(findAresEntry(section, key))?.trim();
    if (!text) return undefined;
    const isPercent = text.endsWith("%");
    const body = isPercent ? text.slice(0, -1).trim() : text;
    const parsed = Number(body);
    if (!Number.isFinite(parsed)) return undefined;
    return isPercent ? parsed / 100 : parsed;
}

/** Reads a boolean key with the usual Ares yes/no/true/false spellings. */
function readBool(section: IniSectionLike, key: string): boolean | undefined {
    const text = readString(section, key)?.toLocaleLowerCase("en-US");
    if (text === undefined) return undefined;
    if (["yes", "true", "on", "1"].includes(text)) return true;
    if (["no", "false", "off", "0"].includes(text)) return false;
    const numeric = Number(text);
    return Number.isFinite(numeric) ? numeric !== 0 : undefined;
}

/** Reads a comma-separated list of names. */
function readNameList(section: IniSectionLike, key: string): string[] {
    const raw = firstValue(findAresEntry(section, key));
    if (raw === undefined) return [];
    const values = Array.isArray(raw) ? raw : raw.split(",");
    return values
        .flatMap(value => value.split(","))
        .map(value => value.trim())
        .filter(value => value.length > 0 && value.toLocaleLowerCase("en-US") !== "none");
}

/**
 * Read a rank-specific value family.
 *
 * Antares' `Promotable<T>` reads a base key with the trailing dot removed
 * (`Culling.BelowHealth`) plus the three explicit rank keys
 * (`Culling.RookieBelowHealth`, ...). A rank key overrides the base value.
 */
function readPromotable(
    section: IniSectionLike,
    baseKey: string,
    rankSuffix: string,
    fallback: number,
): AresPromotableValue<number> {
    const base = readNumber(section, baseKey) ?? fallback;
    // The base key is `Culling.BelowHealth`; the rank keys keep the same
    // prefix and insert the rank before the suffix.
    const prefix = baseKey.slice(0, baseKey.length - rankSuffix.length);
    const read = (rank: string): number =>
        readNumber(section, `${prefix}${rank}${rankSuffix}`) ?? base;
    return {
        rookie: read("Rookie"),
        veteran: read("Veteran"),
        elite: read("Elite"),
    };
}

const WARHEAD_EXTENSION_KEYS = [
    "CellSpread.MaxAffect",
    "Culling.BelowHealth",
    "Culling.RookieBelowHealth",
    "Culling.VeteranBelowHealth",
    "Culling.EliteBelowHealth",
    "Culling.Chance",
    "Culling.RookieChance",
    "Culling.VeteranChance",
    "Culling.EliteChance",
    "DeathWeapon.Suppress",
    "DeathWeapon.SuppressInfantry",
    "DeathWeapon.SuppressVehicles",
    "Temporal.HealthFactor",
    "IronCurtain.Flash",
    "UnitLost.Suppress",
    "DieSound.Override",
    "VoiceDie.Override",
    "PreImpactAnim.Moves",
    "IonCannon.Blast",
    "IonCannon.Beam",
] as const;

/**
 * Parse the Antares `[Warhead]` extension keys.
 *
 * Returns `undefined` when the warhead authors none of them so vanilla
 * content keeps a rules object without any Ares payload.
 */
export function parseAresWarheadExtensionRules(
    section: IniSectionLike | undefined,
): AresWarheadExtensionRules | undefined {
    if (!section) return undefined;
    const authored = WARHEAD_EXTENSION_KEYS.some((key) => findAresEntry(section, key) !== undefined);
    if (!authored) return undefined;

    const belowHealth = readPromotable(section, "Culling.BelowHealth", "BelowHealth", 0);
    const chance = readPromotable(section, "Culling.Chance", "Chance", -1);
    const hasCulling = ["Culling.BelowHealth", "Culling.RookieBelowHealth", "Culling.VeteranBelowHealth",
        "Culling.EliteBelowHealth", "Culling.Chance", "Culling.RookieChance", "Culling.VeteranChance",
        "Culling.EliteChance"].some((key) => findAresEntry(section, key) !== undefined);

    const suppressionTypes = readNameList(section, "DeathWeapon.Suppress");
    const suppressVehicles = readBool(section, "DeathWeapon.SuppressVehicles");
    const suppressInfantry = readBool(section, "DeathWeapon.SuppressInfantry");
    const hasSuppression = suppressionTypes.length > 0 ||
        suppressVehicles !== undefined ||
        suppressInfantry !== undefined;

    return {
        cellSpreadMaxAffect: readNumber(section, "CellSpread.MaxAffect"),
        culling: hasCulling ? { belowHealth, chance } : undefined,
        deathWeaponSuppression: hasSuppression
            ? {
                vehicles: suppressVehicles ?? false,
                infantry: suppressInfantry ?? false,
                types: suppressionTypes,
            }
            : undefined,
        temporalHealthFactor: readNumber(section, "Temporal.HealthFactor"),
        ironCurtainFlash: readBool(section, "IronCurtain.Flash"),
        unitLostSuppress: readBool(section, "UnitLost.Suppress") ?? false,
        dieSoundOverride: readString(section, "DieSound.Override"),
        voiceDieOverride: readString(section, "VoiceDie.Override"),
        preImpactAnimMoves: readBool(section, "PreImpactAnim.Moves") ?? false,
        ionCannonBlast: readString(section, "IonCannon.Blast"),
        ionCannonBeam: readString(section, "IonCannon.Beam"),
    };
}

/**
 * Select the rank-specific culling values for an attacker.
 *
 * `veteranLevel` uses the engine's 0 = rookie, 1 = veteran, 2 = elite scale.
 */
export function selectAresCullingValues(
    culling: AresCullingRules | undefined,
    veteranLevel: number,
): { belowHealth: number; chance: number } | undefined {
    if (!culling) return undefined;
    const belowHealth = veteranLevel >= 2
        ? culling.belowHealth.elite
        : veteranLevel >= 1
            ? culling.belowHealth.veteran
            : culling.belowHealth.rookie;
    const chance = veteranLevel >= 2
        ? culling.chance.elite
        : veteranLevel >= 1
            ? culling.chance.veteran
            : culling.chance.rookie;
    return { belowHealth, chance };
}

/**
 * Decide whether a culling warhead kills the victim outright.
 *
 * Antares limits culling to the health band `Culling.BelowHealth` allows for
 * the attacker's rank: a positive value is a health percentage, a non-positive
 * one the negated damage state the victim may be in at most. `Culling.Chance`
 * then rolls for the kill; a negative chance always kills.
 *
 * `healthPercent` is the victim's remaining health in percent (0..100) and
 * `damageState` is the retail damage state, where larger values mean a
 * healthier object.
 */
export function shouldApplyAresCulling(
    culling: AresCullingRules | undefined,
    veteranLevel: number,
    healthPercent: number,
    damageState: number,
    randomPercent: number,
): boolean {
    const values = selectAresCullingValues(culling, veteranLevel);
    if (!values) return false;
    const { belowHealth, chance } = values;
    if (belowHealth > 0) {
        if (healthPercent > belowHealth) return false;
    }
    else if (damageState > -belowHealth) {
        return false;
    }
    if (chance < 0) return true;
    return randomPercent < chance;
}

/**
 * Whether a warhead suppresses the death weapon of a destroyed object.
 */
export function shouldSuppressAresDeathWeapon(
    suppression: AresDeathWeaponSuppressionRules | undefined,
    target: { isVehicle?(): boolean; isInfantry?(): boolean; name?: string; rules?: { name?: string } },
): boolean {
    if (!suppression) return false;
    if (target.isVehicle?.() && suppression.vehicles) return true;
    if (target.isInfantry?.() && suppression.infantry) return true;
    const name = (target.rules?.name ?? target.name ?? "").trim().toLocaleLowerCase("en-US");
    if (!name) return false;
    return suppression.types.some(entry => entry.toLocaleLowerCase("en-US") === name);
}
