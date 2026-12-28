/**
 * Antares 3.0p1 degradation rules.
 *
 * A building degrades when its house runs low on power: it loses hit points
 * on the house's damage-delay tick. The global switches live in `[General]`
 * and the per-building amounts live on the BuildingType.
 *
 * Antares' `[General]` keys:
 *
 *   Degrade.Enabled=yes|no
 *   Degrade.Percentage=<percent>
 *   Degrade.AmountNormal=<hit points>
 *   Degrade.AmountConsumer=<hit points>
 *
 * Antares' per-building keys:
 *
 *   Degrade.Amount=<hit points>
 *   Degrade.Percentage=<percent>
 *
 * The per-building percentage and amount override the global ones; a building
 * that authors neither uses the global percentage and the global amount for
 * its class (a building that draws power uses `Degrade.AmountConsumer`,
 * everything else uses `Degrade.AmountNormal`).
 *
 * The percentage is a *health threshold*, not a damage fraction: a building
 * stops degrading once its health percentage has fallen to that value.
 */

import type { IniSection } from "@/data/IniSection";

export interface AresDegradeGeneralRules {
    /** Whether degradation is enabled at all. Defaults to false. */
    enabled: boolean;
    /** Fraction at or below which a building stops degrading. Absent uses
     * ConditionYellow; authored zero deliberately allows complete loss. */
    percentage?: number;
    /** Authored supported DamageDelay (minutes), converted to simulation ticks. */
    damageDelayTicks?: number;
    /** Hit points lost per tick for a building that does not draw power. */
    amountNormal: number;
    /** Hit points lost per tick for a building that draws power. */
    amountConsumer: number;
}

export const ARES_DEGRADE_GENERAL_RULES_VERSION = 1 as const;

function normalizedKey(value: string): string {
    return value.trim().toLocaleLowerCase("en-US");
}

function getValue(section: IniSection, key: string): string | string[] | undefined {
    const wanted = normalizedKey(key);
    for (const [entryKey, value] of section.entries) {
        if (normalizedKey(entryKey) === wanted) return value;
    }
    return undefined;
}

function firstValue(value: string | string[] | undefined): string | undefined {
    if (Array.isArray(value)) return value[0];
    return value;
}

function parseBoolean(value: string | string[] | undefined, defaultValue: boolean): boolean {
    const text = firstValue(value)?.trim().toLocaleLowerCase("en-US");
    if (!text) return defaultValue;
    if (["yes", "true", "1", "on"].includes(text)) return true;
    if (["no", "false", "0", "off"].includes(text)) return false;
    return defaultValue;
}

function parseNumber(value: string | string[] | undefined, defaultValue: number): number {
    const text = firstValue(value)?.trim();
    if (!text) return defaultValue;
    const isPercent = text.endsWith("%");
    const parsed = Number(isPercent ? text.slice(0, -1).trim() : text);
    if (!Number.isFinite(parsed)) return defaultValue;
    return isPercent ? parsed / 100 : parsed;
}

/** Antares stores DamageDelay as a double, then casts minutes * 900 to
 * a signed int. Unsupported values retain the existing standalone cadence. */
function damageDelayTicks(raw: string | string[] | undefined): number | undefined {
    if (typeof raw !== "string") return undefined;
    const value = raw.trim();
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)) return undefined;
    const ticks = Math.trunc(Number(value) * 900);
    return ticks >= 1 && ticks <= 0x7fffffff ? ticks : undefined;
}

/** Parse the `[General]` degradation switches with Antares' defaults. */
export function parseAresDegradeGeneralRules(section: IniSection): AresDegradeGeneralRules {
    const percentage = parseNumber(getValue(section, "Degrade.Percentage"), Number.NaN);
    return {
        damageDelayTicks: damageDelayTicks(getValue(section, "DamageDelay")),
        enabled: parseBoolean(getValue(section, "Degrade.Enabled"), false),
        percentage: Number.isFinite(percentage) ? percentage : undefined,
        amountNormal: Math.max(0, Math.trunc(parseNumber(getValue(section, "Degrade.AmountNormal"), 0))),
        amountConsumer: Math.max(0, Math.trunc(parseNumber(getValue(section, "Degrade.AmountConsumer"), 1))),
    };
}

/**
 * Resolve the damage a single building takes on one degradation tick.
 *
 * Returns 0 when the building must not degrade. The caller still has to
 * apply the health-threshold check, because Antares compares the building's
 * *current* health percentage against the threshold before dealing damage.
 */
export function resolveAresDegradeDamage(
    buildingRules: {
        aresDegrade?: { amount?: number; percentage?: number };
        power?: number;
    } | undefined,
    general: AresDegradeGeneralRules | undefined,
): number {
    if (!general?.enabled) {
        return 0;
    }
    const authored = buildingRules?.aresDegrade;
    // A building that draws power is a consumer; everything else is normal.
    const defaultAmount = (buildingRules?.power ?? 0) < 0
        ? general.amountConsumer
        : general.amountNormal;
    const amount = authored?.amount !== undefined ? authored.amount : defaultAmount;
    return amount > 0 ? amount : 0;
}

/**
 * Resolve the health percentage at or below which a building stops degrading.
 *
 * Antares reads the global percentage with `DegradePercentage.Get(ConditionYellow)`
 * and the per-building one with `DegradePercentage.Get(defaultPercentage)`, so
 * an authored value always wins and the caller's default is the last resort.
 */
export function resolveAresDegradePercentage(
    buildingRules: { aresDegrade?: { percentage?: number } } | undefined,
    general: AresDegradeGeneralRules | undefined,
    defaultPercentage: number,
): number {
    const authored = buildingRules?.aresDegrade?.percentage;
    if (authored !== undefined) {
        return authored;
    }
    return general?.percentage ?? defaultPercentage;
}
