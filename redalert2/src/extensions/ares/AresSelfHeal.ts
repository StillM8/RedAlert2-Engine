/**
 * Ares self-heal grants.
 *
 * Ares authors `InfantryGainSelfHeal` and `UnitsGainSelfHeal` on a
 * BuildingType (a hospital lists `InfantryGainSelfHeal=1`), and the
 * `[General]` section carries the global list of every building that grants
 * each kind of self-heal. A unit garrisoned in such a building heals there
 * without needing the unit's own `SelfHealing=yes` flag.
 *
 * `InfantrySelfHealRate` and `UnitsSelfHealRate` set the healing rate of
 * the granted self-heal, in the same "minutes per step" unit as the retail
 * `RepairRate`. `AllowSelfHealRate` decides whether a type's own
 * `SelfHealing.Rate` may exceed the global rate.
 */

export interface AresSelfHealGrantRules {
    /** Infantry garrisoned in the building heal there. */
    infantry: boolean;
    /** Vehicles garrisoned in the building heal there. */
    units: boolean;
    /** Healing rate in minutes per step; undefined uses the global rate. */
    infantryRate?: number;
    /** Healing rate in minutes per step; undefined uses the global rate. */
    unitsRate?: number;
    /** Hit points restored per step, per veterancy rank. */
    amount: { rookie: number; veteran: number; elite: number };
    /** Fraction of maximum health the unit may recover to, per rank. */
    max: { rookie: number; veteran: number; elite: number };
}

export interface AresSelfHealGlobalGrantRules {
    /** Building IDs that grant self-heal to infantry. */
    infantryBuildings: string[];
    /** Building IDs that grant self-heal to vehicles. */
    unitsBuildings: string[];
    /** Global healing rate for infantry; undefined means unset. */
    infantryRate?: number;
    /** Global healing rate for vehicles; undefined means unset. */
    unitsRate?: number;
    /** Whether a type's own `SelfHealing.Rate` may exceed the global rate. */
    allowSelfHealRate: boolean;
}

function parseOptionalNumber(value: string | undefined): number | undefined {
    if (value === undefined) return undefined;
    const trimmed = value.trim();
    if (trimmed === "") return undefined;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : undefined;
}

function parseBool(value: string | undefined, defaultValue = false): boolean {
    if (value === undefined) return defaultValue;
    const normalized = value.trim().toLocaleLowerCase("en-US");
    if (["yes", "true", "1", "on"].includes(normalized)) return true;
    if (["no", "false", "0", "off"].includes(normalized)) return false;
    return defaultValue;
}

function findValue(section: { entries: ReadonlyMap<string, unknown> }, key: string): string | undefined {
    const expected = key.trim().toLocaleLowerCase("en-US");
    for (const [entryKey, value] of section.entries) {
        if (entryKey.trim().toLocaleLowerCase("en-US") !== expected) continue;
        const scalar = Array.isArray(value) ? value[0] : value;
        if (typeof scalar !== "string") return undefined;
        const trimmed = scalar.trim();
        return trimmed || undefined;
    }
    return undefined;
}

/**
 * Parse the self-heal grant keys of a BuildingType section. The keys are
 * read from the building itself; the `[General]` list is applied on top by
 * `resolveAresSelfHealGrant`.
 */
export function parseAresSelfHealGrantRules(section: {
    entries: ReadonlyMap<string, unknown>;
}): AresSelfHealGrantRules | undefined {
    const infantry = parseBool(findValue(section, "InfantryGainSelfHeal"), false);
    const units = parseBool(findValue(section, "UnitsGainSelfHeal"), false);
    const infantryRate = parseOptionalNumber(findValue(section, "InfantrySelfHealRate"));
    const unitsRate = parseOptionalNumber(findValue(section, "UnitsSelfHealRate"));
    if (!infantry && !units && infantryRate === undefined && unitsRate === undefined) {
        return undefined;
    }
    return {
        infantry,
        units,
        infantryRate,
        unitsRate,
        amount: { rookie: 1, veteran: 1, elite: 1 },
        max: { rookie: 1, veteran: 1, elite: 1 },
    };
}

/**
 * Resolve the effective grant of a building, combining the building's own
 * keys with the `[General]` list and the global rates.
 */
export function resolveAresSelfHealGrant(
    buildingRules: {
        name?: string;
        aresSelfHealGrant?: AresSelfHealGrantRules;
    } | undefined,
    global: AresSelfHealGlobalGrantRules | undefined,
): AresSelfHealGrantRules | undefined {
    const own = buildingRules?.aresSelfHealGrant;
    const buildingName = (buildingRules?.name ?? "").trim().toLocaleLowerCase("en-US");
    const listedInfantry = !!global && buildingName !== "" &&
        global.infantryBuildings.some(name => name.trim().toLocaleLowerCase("en-US") === buildingName);
    const listedUnits = !!global && buildingName !== "" &&
        global.unitsBuildings.some(name => name.trim().toLocaleLowerCase("en-US") === buildingName);
    const infantry = (own?.infantry ?? false) || listedInfantry;
    const units = (own?.units ?? false) || listedUnits;
    if (!infantry && !units) {
        return undefined;
    }
    return {
        infantry,
        units,
        infantryRate: own?.infantryRate ?? global?.infantryRate,
        unitsRate: own?.unitsRate ?? global?.unitsRate,
        amount: own?.amount ?? { rookie: 1, veteran: 1, elite: 1 },
        max: own?.max ?? { rookie: 1, veteran: 1, elite: 1 },
    };
}
