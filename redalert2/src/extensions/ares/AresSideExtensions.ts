/**
 * Antares 3.0p1 `[Sides]`, `[Countries]` and `[General]` extension keys that
 * the engine did not read yet.
 *
 * The reference is the Antares 3.0p1 `src/Ext/Side/Body.cpp`,
 * `src/Ext/HouseType/Body.cpp` and `src/Ext/Rules/Body.cpp`.
 *
 * Every parser returns `undefined` when the authored content omits the key,
 * so a vanilla Red Alert 2 or Yuri's Revenge ruleset carries no Ares payload
 * at all and the runtime keeps behaving exactly as it does today.
 */

/** Antares' per-difficulty AI static-defense budget. */
export interface AresSideBaseDefenseRules {
    /** One count per difficulty index; index 0 is the easiest. */
    counts: number[];
}

export interface AresCampaignScoreRules {
    /** `CampaignScore.Background`: the campaign score screen background. */
    background?: string;
    /** `CampaignScore.Palette`: palette authored for campaign score art. */
    palette?: string;
    /** `CampaignScore.Transition`: the campaign score screen transition art. */
    transition?: string;
    /** `CampaignScore.UnderParTheme`: the theme used below par. */
    underParTheme?: string;
    /** `CampaignScore.OverParTheme`: the theme used above par. */
    overParTheme?: string;
}

export interface AresCountryFileRules {
    /** `File.ObserverFlag`: the flag shown in observer mode. */
    observerFlag?: string;
    /** `File.ObserverBackground`: the background shown in observer mode. */
    observerBackground?: string;
    /** `File.ObserverFlagAltPalette`: an alternative palette for the observer flag. */
    observerFlagAltPalette?: string;
    /** `File.Taunt`: the taunt sound file name pattern. */
    taunt?: string;
}

export interface AresStartInMultiplayerRules {
    /** `StartInMultiplayer.Types`: the units this country starts with. */
    types?: string[]; // undefined = stock list; [] = explicitly no extra forces
    /** `StartInMultiplayer.WithConst`: replace the base unit with a construction yard. */
    withConst: boolean;
}

interface IniSectionLike {
    entries: ReadonlyMap<string, string | string[]>;
    has?(key: string): boolean;
    getString?(key: string, defaultValue?: string): string;
    getNumber?(key: string, defaultValue?: number): number;
    getBool?(key: string, defaultValue?: boolean): boolean;
    getArray?(key: string): string[];
}

function normalizeKey(value: string): string {
    return value.trim().toLocaleLowerCase("en-US");
}

/** Read an INI key case-insensitively, because INI key spelling is not significant. */
export function findAresSectionEntry(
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
export function readAresString(section: IniSectionLike, key: string): string | undefined {
    const text = firstValue(findAresSectionEntry(section, key))?.trim();
    return text ? text : undefined;
}

/** Reads a numeric value; undefined when the key is absent or unparsable. */
export function readAresNumber(section: IniSectionLike, key: string): number | undefined {
    const text = firstValue(findAresSectionEntry(section, key))?.trim();
    if (!text) return undefined;
    const isPercent = text.endsWith("%");
    const body = isPercent ? text.slice(0, -1).trim() : text;
    const parsed = Number(body);
    if (!Number.isFinite(parsed)) return undefined;
    return isPercent ? parsed / 100 : parsed;
}

/** Reads a boolean key with the usual Ares yes/no/true/false spellings. */
export function readAresBool(
    section: IniSectionLike,
    key: string,
    defaultValue?: boolean,
): boolean | undefined {
    const text = readAresString(section, key)?.toLocaleLowerCase("en-US");
    if (text === undefined) return defaultValue;
    if (["yes", "true", "on", "1"].includes(text)) return true;
    if (["no", "false", "off", "0"].includes(text)) return false;
    const numeric = Number(text);
    return Number.isFinite(numeric) ? numeric !== 0 : defaultValue;
}

/** Reads a comma-separated list of names. */
export function readAresNameList(section: IniSectionLike, key: string): string[] {
    const raw = findAresSectionEntry(section, key);
    if (raw === undefined) return [];
    const values = Array.isArray(raw) ? raw : raw.split(",");
    return values
        .flatMap(value => value.split(","))
        .map(value => value.trim())
        .filter(value => value.length > 0 && value.toLocaleLowerCase("en-US") !== "none");
}

const SIDE_BASE_DEFENSE_KEY = "AI.BaseDefenseCounts";

/**
 * Parse the Antares `[Sides]` extension keys.
 *
 * `AI.BaseDefenseCounts` is a per-difficulty list of static-defense budgets
 * for the AI that plays this side. Antares falls back to the retail
 * Allied/Soviet/Third lists when the key is absent.
 */
export function parseAresSideBaseDefenseRules(
    section: IniSectionLike | undefined,
): AresSideBaseDefenseRules | undefined {
    if (!section) return undefined;
    if (findAresSectionEntry(section, SIDE_BASE_DEFENSE_KEY) === undefined) {
        return undefined;
    }
    const values = findAresSectionEntry(section, SIDE_BASE_DEFENSE_KEY);
    const raw = Array.isArray(values) ? values : (values ?? "").split(",");
    const counts = raw
        .map(value => Number(String(value).trim()))
        .filter(value => Number.isFinite(value))
        .map(value => Math.max(0, Math.trunc(value)));
    if (!counts.length) return undefined;
    return { counts };
}

/**
 * Parse the Antares `[Sides]` campaign score screen keys.
 */
export function parseAresCampaignScoreRules(
    section: IniSectionLike | undefined,
): AresCampaignScoreRules | undefined {
    if (!section) return undefined;
    const background = readAresString(section, "CampaignScore.Background");
    const palette = readAresString(section, "CampaignScore.Palette");
    const transition = readAresString(section, "CampaignScore.Transition");
    const underParTheme = readAresString(section, "CampaignScore.UnderParTheme");
    const overParTheme = readAresString(section, "CampaignScore.OverParTheme");
    if (!background && !palette && !transition && !underParTheme && !overParTheme) {
        return undefined;
    }
    return { background, palette, transition, underParTheme, overParTheme };
}

const COUNTRY_FILE_KEYS = [
    "File.ObserverFlag",
    "File.ObserverBackground",
    "File.ObserverFlagAltPalette",
    "File.Taunt",
] as const;

/**
 * Parse the Antares `[Countries]` observer/taunt file keys.
 */
export function parseAresCountryFileRules(
    section: IniSectionLike | undefined,
): AresCountryFileRules | undefined {
    if (!section) return undefined;
    if (!COUNTRY_FILE_KEYS.some(key => findAresSectionEntry(section, key) !== undefined)) {
        return undefined;
    }
    return {
        observerFlag: readAresString(section, "File.ObserverFlag"),
        observerBackground: readAresString(section, "File.ObserverBackground"),
        observerFlagAltPalette: readAresString(section, "File.ObserverFlagAltPalette"),
        taunt: readAresString(section, "File.Taunt"),
    };
}

/**
 * Parse the Antares `[Countries]` starting-unit keys.
 *
 * `StartInMultiplayer.Types` names the units the country starts a
 * multiplayer match with. `StartInMultiplayer.WithConst` requests the
 * country's first eligible BuildConst building instead of its BaseUnit.
 */
export function parseAresStartInMultiplayerRules(
    section: IniSectionLike | undefined,
): AresStartInMultiplayerRules | undefined {
    if (!section) return undefined;
    const hasTypes = findAresSectionEntry(section, "StartInMultiplayer.Types") !== undefined;
    const withConst = readAresBool(section, "StartInMultiplayer.WithConst");
    if (!hasTypes && withConst === undefined) {
        return undefined;
    }
    return {
        types: hasTypes ? readAresNameList(section, "StartInMultiplayer.Types").filter(v => normalizeKey(v) !== "<none>") : undefined,
        withConst: withConst ?? false,
    };
}

/**
 * Resolve the effective per-difficulty static-defense budget for a side.
 *
 * `authored` wins when the side defines the counts; otherwise the retail
 * per-side defaults apply. The returned array is indexed by difficulty.
 */
export function resolveAresBaseDefenseCounts(
    authored: AresSideBaseDefenseRules | undefined,
    defaults: readonly number[],
    difficultyIndex: number,
): number {
    const counts = authored?.counts?.length ? authored.counts : defaults;
    if (!counts.length) return 0;
    const index = Number.isInteger(difficultyIndex) && difficultyIndex >= 0
        ? Math.min(difficultyIndex, counts.length - 1)
        : 0;
    return counts[index] ?? 0;
}
