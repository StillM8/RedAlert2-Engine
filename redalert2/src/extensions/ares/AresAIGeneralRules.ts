/**
 * Antares/Antares 3.0p1 `[General]` AI behaviour flags.
 *
 * These keys tune the built-in AI's behaviour. Every one of them defaults to
 * the behaviour the engine already ships, so a rules file that authors none of
 * them leaves the AI untouched.
 *
 * The parser returns `undefined` when no AI key is authored at all. That
 * matters for the vanilla guard: an all-defaults payload must never be
 * mistaken for authored content.
 */

export interface AresAIGeneralRules {
    /** True when at least one AI key was authored in `[General]`. */
    readonly revealed: boolean;
    /** The AI always uses a Force Shield when one is available. */
    readonly alwaysUsesShield: boolean;
    /** The AI holds its ground instead of retreating. */
    readonly holdGround: boolean;
    /** The AI builds up before attacking. */
    readonly treatyForWar: boolean;
    /** Ticks the AI waits before its first attack; 0 means "no delay". */
    readonly attackDelay: number;
    /** The AI repairs its own buildings. */
    readonly canRepair: boolean;
    /** The AI builds extra power plants for its own base. */
    readonly buildPower: boolean;
    /** The AI may build more than the usual amount of power. */
    readonly canBuildExtraPower: boolean;
    /** The AI uses the normal (non-inner) base layout. */
    readonly baseNormal: boolean;
    /** The AI performs its first-time setup. */
    readonly firstTimeInit: boolean;
    /** Factor by which the AI ignores tiberium; 1 means "no change". */
    readonly noTibFactor: number;
    /** The AI may build walls. */
    readonly canMakeWall: boolean;
    /** The AI may place walls outside its base. */
    readonly canWallCheat: boolean;
}

/**
 * The structural subset of an INI section this parser needs. Kept structural
 * so the same parser works from the engine's `IniSection` and from a plain
 * test double.
 */
export interface AresAIGeneralSectionLike {
    readonly entries: ReadonlyMap<string, string | string[]>;
    has?(key: string): boolean;
    getString?(key: string, defaultValue?: string): string;
    getNumber?(key: string, defaultValue?: number): number;
    getBool?(key: string, defaultValue?: boolean): boolean;
}

type IniValue = string | string[] | undefined;

/**
 * Every `[General]` key this module consumes.
 *
 * Four Antares AI keys are deliberately absent, because the engine has no
 * mechanic they could drive: `AICanDisabletime` (there is no disable-time
 * superweapon), `AICanDigIn` (there is no dig-in order), `AIPickupHacker`
 * (there is no hacker unit) and `AIVeech` (there is no Veech unit). Reading
 * them would only produce dead fields.
 */
export const ARES_AI_GENERAL_KEYS = [
    "AIAlwaysUsesShield",
    "AIHoldGround",
    "AIPreatyForWar",
    "AIAttackDelay",
    "AICanRepair",
    "AIBuildPower",
    "AICanBuildExtraPower",
    "AIBaseNormal",
    "AIFirstTimeInit",
    "AINoTibFactor",
    "AICanMakeWall",
    "CanWallCheat",
] as const;

function normalizeKey(value: string): string {
    return value.trim().toLocaleLowerCase("en-US");
}

function firstValue(value: IniValue): string | undefined {
    if (Array.isArray(value)) return value[0];
    return value;
}

/** Read an INI key case-insensitively, because INI key spelling is not significant. */
function getValue(section: AresAIGeneralSectionLike, key: string): IniValue {
    const wanted = normalizeKey(key);
    let result: IniValue;
    for (const [entryKey, value] of section.entries) {
        if (normalizeKey(entryKey) === wanted) {
            result = value;
        }
    }
    return result;
}

function hasValue(section: AresAIGeneralSectionLike, key: string): boolean {
    return getValue(section, key) !== undefined;
}

/**
 * Parses Ares' boolean syntax. Content occasionally spells a boolean as a
 * percentage (`100%`/`0%`), so a non-zero numeric value counts as true.
 */
function parseBoolean(value: IniValue, defaultValue: boolean): boolean {
    const text = firstValue(value)?.trim().toLocaleLowerCase("en-US");
    if (!text) return defaultValue;
    if (["yes", "true", "1", "on"].includes(text)) return true;
    if (["no", "false", "0", "off"].includes(text)) return false;
    const numeric = parseNumeric(text);
    return numeric === undefined ? defaultValue : numeric !== 0;
}

/** Parses a number, accepting Ares' percentage spelling as a fraction. */
function parseNumeric(text: string | undefined): number | undefined {
    if (text === undefined) return undefined;
    const trimmed = text.trim();
    if (!trimmed) return undefined;
    const isPercent = trimmed.endsWith("%");
    const body = isPercent ? trimmed.slice(0, -1).trim() : trimmed;
    const parsed = Number(body);
    if (!Number.isFinite(parsed)) return undefined;
    return isPercent ? parsed / 100 : parsed;
}

function parseNumber(value: IniValue, defaultValue: number): number {
    const parsed = parseNumeric(firstValue(value));
    return parsed === undefined ? defaultValue : parsed;
}

/**
 * Parse the Antares `[General]` AI behaviour flags.
 *
 * Returns `undefined` when the section authors none of the AI keys, so that
 * vanilla Red Alert 2 and Yuri's Revenge — which never author them — keep
 * exactly the behaviour they have today.
 */
export function parseAresAIGeneralRules(
    section: AresAIGeneralSectionLike | undefined,
): AresAIGeneralRules | undefined {
    if (!section) {
        return undefined;
    }
    const authored = ARES_AI_GENERAL_KEYS.some((key) => hasValue(section, key));
    if (!authored) {
        return undefined;
    }
    return {
        revealed: true,
        // Ares' own defaults: every flag is off, i.e. the AI keeps the
        // behaviour it already has.
        alwaysUsesShield: parseBoolean(getValue(section, "AIAlwaysUsesShield"), false),
        holdGround: parseBoolean(getValue(section, "AIHoldGround"), false),
        treatyForWar: parseBoolean(getValue(section, "AIPreatyForWar"), false),
        attackDelay: Math.max(0, Math.round(parseNumber(getValue(section, "AIAttackDelay"), 0))),
        canRepair: parseBoolean(getValue(section, "AICanRepair"), false),
        buildPower: parseBoolean(getValue(section, "AIBuildPower"), false),
        canBuildExtraPower: parseBoolean(getValue(section, "AICanBuildExtraPower"), false),
        baseNormal: parseBoolean(getValue(section, "AIBaseNormal"), false),
        firstTimeInit: parseBoolean(getValue(section, "AIFirstTimeInit"), false),
        noTibFactor: parseNumber(getValue(section, "AINoTibFactor"), 1),
        canMakeWall: parseBoolean(getValue(section, "AICanMakeWall"), false),
        canWallCheat: parseBoolean(getValue(section, "CanWallCheat"), false),
    };
}
