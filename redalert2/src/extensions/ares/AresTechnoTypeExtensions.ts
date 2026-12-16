/**
 * Antares 3.0p1 `[TechnoType]` extension keys that the engine did not read
 * yet.
 *
 * The reference is the Antares 3.0p1 `src/Ext/TechnoType/Body.cpp` and the
 * hooks in `src/Ext/Techno/Hooks.Veterancy.cpp`.
 *
 * Every parser returns `undefined` when the authored content omits the key,
 * so a vanilla Red Alert 2 or Yuri's Revenge ruleset carries no Ares payload
 * at all and the runtime keeps behaving exactly as it does today.
 */

/** Rank-specific values, mirroring Antares' `Promotable<T>` template. */
export interface AresPromotableValue<T> {
    rookie: T;
    veteran: T;
    elite: T;
}

export interface AresPromotionTypeRules {
    /**
     * `Promote.VeteranType`: the TechnoType the unit turns into when it
     * reaches veteran rank.
     */
    veteranType?: string;
    /**
     * `Promote.EliteType`: the TechnoType the unit turns into when it
     * reaches elite rank.
     */
    eliteType?: string;
    /**
     * `Promote.VeteranExperience`: the experience the unit is given after it
     * is converted to the veteran type.
     */
    veteranExperience?: number;
    /**
     * `Promote.EliteExperience`: the experience the unit is given after it
     * is converted to the elite type.
     */
    eliteExperience?: number;
}

export interface AresInsigniaRankRules {
    /** `Insignia.%s`: the SHP file for the rank. */
    file?: string;
    /** `InsigniaFrame.%s`: the frame inside that file for the rank. */
    frame: number;
}

export interface AresInsigniaExtensionRules {
    rookie: AresInsigniaRankRules;
    veteran: AresInsigniaRankRules;
    elite: AresInsigniaRankRules;
}

export interface AresHarvesterExtensionRules {
    /**
     * `Harvester.KickDelay`: how long the slave miner waits before it looks
     * for ore again. A negative delay never wakes the slave miner up.
     */
    kickDelay?: number;
    /**
     * `Harvester.ScanCorrection`: the correction applied to the ore scan
     * distance, in leptons.
     */
    scanCorrection?: number;
}

export interface AresDrainRules {
    /**
     * `Drain.Amount`: how much power this type drains from its house. A
     * negative value creates power instead.
     */
    amount: number;
    /**
     * `Drain.Local`: the drain affects only the power plant that is drained
     * rather than the house's whole output.
     */
    local: boolean;
}

export interface AresParaDropRules {
    /** `ParaDrop.%s`: the paradrop squad delivered by this country. */
    types: string[];
    /** `ParaDrop.Num`: how many of each type are delivered. */
    num: number;
    /** `ParaDrop.Aircraft`: the aircraft that delivers the squad. */
    aircraft?: string;
}

export interface AresSurvivorRules {
    /** `Survivor.Pilots`: the number of pilots that may survive. */
    pilots?: number;
    /** `Survivor.%sPilotChance`: the rank-specific pilot survival chance. */
    pilotChance: AresPromotableValue<number>;
    /** `Survivor.%sPassengerChance`: the rank-specific passenger survival chance. */
    passengerChance: AresPromotableValue<number>;
    /** `Survivor.Side%u`: the per-side survivor infantry type. */
    bySide: Record<number, string>;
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
export function findAresTypeEntry(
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
export function readAresTypeString(section: IniSectionLike, key: string): string | undefined {
    const text = firstValue(findAresTypeEntry(section, key))?.trim();
    return text ? text : undefined;
}

/** Reads a numeric value; undefined when the key is absent or unparsable. */
export function readAresTypeNumber(section: IniSectionLike, key: string): number | undefined {
    const text = firstValue(findAresTypeEntry(section, key))?.trim();
    if (!text) return undefined;
    const isPercent = text.endsWith("%");
    const body = isPercent ? text.slice(0, -1).trim() : text;
    const parsed = Number(body);
    if (!Number.isFinite(parsed)) return undefined;
    return isPercent ? parsed / 100 : parsed;
}

/** Reads a boolean key with the usual Ares yes/no/true/false spellings. */
export function readAresTypeBool(
    section: IniSectionLike,
    key: string,
    defaultValue?: boolean,
): boolean | undefined {
    const text = readAresTypeString(section, key)?.toLocaleLowerCase("en-US");
    if (text === undefined) return defaultValue;
    if (["yes", "true", "on", "1"].includes(text)) return true;
    if (["no", "false", "off", "0"].includes(text)) return false;
    const numeric = Number(text);
    return Number.isFinite(numeric) ? numeric !== 0 : defaultValue;
}

/** Reads a comma-separated list of names. */
export function readAresTypeNameList(section: IniSectionLike, key: string): string[] {
    const raw = findAresTypeEntry(section, key);
    if (raw === undefined) return [];
    const values = Array.isArray(raw) ? raw : raw.split(",");
    return values
        .flatMap(value => value.split(","))
        .map(value => value.trim())
        .filter(value => value.length > 0 && value.toLocaleLowerCase("en-US") !== "none");
}

const PROMOTION_KEYS = [
    "Promote.VeteranType",
    "Promote.EliteType",
    "Promote.VeteranExperience",
    "Promote.EliteExperience",
] as const;

/**
 * Parse the Antares `Promote.*` type and experience keys.
 *
 * Antares converts the unit into the named type when it reaches the rank and
 * then adds the authored experience on top of the experience it already had.
 */
export function parseAresPromotionTypeRules(
    section: IniSectionLike | undefined,
): AresPromotionTypeRules | undefined {
    if (!section) return undefined;
    if (!PROMOTION_KEYS.some(key => findAresTypeEntry(section, key) !== undefined)) {
        return undefined;
    }
    return {
        veteranType: readAresTypeString(section, "Promote.VeteranType"),
        eliteType: readAresTypeString(section, "Promote.EliteType"),
        veteranExperience: readAresTypeNumber(section, "Promote.VeteranExperience"),
        eliteExperience: readAresTypeNumber(section, "Promote.EliteExperience"),
    };
}

const INSIGNIA_RANKS = ["Rookie", "Veteran", "Elite"] as const;

/**
 * Parse the Antares `Insignia.%s` / `InsigniaFrame.%s` keys.
 *
 * Antares reads these with its `Promotable<T>` template: the base key
 * `Insignia` names the default file for every rank, while `Insignia.Rookie`,
 * `Insignia.Veteran` and `Insignia.Elite` override one rank each. The frame
 * family behaves the same way.
 */
export function parseAresInsigniaExtensionRules(
    section: IniSectionLike | undefined,
): AresInsigniaExtensionRules | undefined {
    if (!section) return undefined;
    const baseFile = readAresTypeString(section, "Insignia");
    const baseFrame = readAresTypeNumber(section, "InsigniaFrame");
    const hasAny = INSIGNIA_RANKS.some(rank =>
        findAresTypeEntry(section, `Insignia.${rank}`) !== undefined ||
        findAresTypeEntry(section, `InsigniaFrame.${rank}`) !== undefined);
    if (!hasAny && baseFile === undefined && baseFrame === undefined) {
        return undefined;
    }
    const rank = (name: string): AresInsigniaRankRules => ({
        file: readAresTypeString(section, `Insignia.${name}`) ?? baseFile,
        frame: readAresTypeNumber(section, `InsigniaFrame.${name}`) ?? baseFrame ?? -1,
    });
    return {
        rookie: rank("Rookie"),
        veteran: rank("Veteran"),
        elite: rank("Elite"),
    };
}

/**
 * Parse the Antares `Harvester.*` keys that the engine can honour.
 *
 * `Harvester.ScanCorrection` and `Harvester.KickDelay` belong to the slave
 * manager's own wake-up cycle in Antares; the engine has no slave manager,
 * so both are read and exposed but only drive the engine where an equivalent
 * mechanic exists.
 */
export function parseAresHarvesterExtensionRules(
    section: IniSectionLike | undefined,
): AresHarvesterExtensionRules | undefined {
    if (!section) return undefined;
    const kickDelay = readAresTypeNumber(section, "Harvester.KickDelay");
    const scanCorrection = readAresTypeNumber(section, "Harvester.ScanCorrection");
    if (kickDelay === undefined && scanCorrection === undefined) {
        return undefined;
    }
    return { kickDelay, scanCorrection };
}

/**
 * Parse the Antares `Drain.Amount` key.
 */
export function parseAresDrainRules(
    section: IniSectionLike | undefined,
): AresDrainRules | undefined {
    if (!section) return undefined;
    const amount = readAresTypeNumber(section, "Drain.Amount");
    const local = readAresTypeBool(section, "Drain.Local");
    if (amount === undefined && local === undefined) return undefined;
    return { amount: amount ?? 0, local: local === true };
}

/**
 * Parse the Antares `ParaDrop.*` keys of a country.
 *
 * Antares authors `ParaDrop.Types` with the delivered infantry types and
 * `ParaDrop.Num` with the number of each type. `ParaDrop.Aircraft` names
 * the aircraft that delivers them.
 */
export function parseAresParaDropRules(
    section: IniSectionLike | undefined,
): AresParaDropRules | undefined {
    if (!section) return undefined;
    const types = readAresTypeNameList(section, "ParaDrop.Types");
    const num = readAresTypeNumber(section, "ParaDrop.Num");
    const aircraft = readAresTypeString(section, "ParaDrop.Aircraft");
    if (!types.length && num === undefined && !aircraft) {
        return undefined;
    }
    return {
        types,
        num: num === undefined ? 1 : Math.max(0, Math.trunc(num)),
        aircraft,
    };
}

const SURVIVOR_BASE_KEYS = [
    "Survivor.Pilots",
    // The older name is accepted as well, so content written against it
    // still works.
    "Survivor.PilotCount",
    "Survivor.RookiePilotChance",
    "Survivor.VeteranPilotChance",
    "Survivor.ElitePilotChance",
    "Survivor.RookiePassengerChance",
    "Survivor.VeteranPassengerChance",
    "Survivor.ElitePassengerChance",
] as const;

/**
 * Parse the Antares `Survivor.*` keys of a country or TechnoType.
 *
 * `Survivor.Pilots` caps the number of surviving pilots. The rank-specific
 * chances are percentages in the 0..100 range; a negative value keeps the
 * original-game behaviour. `Survivor.Side%u` names the survivor infantry
 * type for one side index.
 */
export function parseAresSurvivorRules(
    section: IniSectionLike | undefined,
): AresSurvivorRules | undefined {
    if (!section) return undefined;
    let hasKey = SURVIVOR_BASE_KEYS.some(key => findAresTypeEntry(section, key) !== undefined);
    const bySide: Record<number, string> = {};
    for (const [entryKey, value] of section.entries) {
        const match = /^Survivor\.Side(\d+)$/i.exec(entryKey.trim());
        if (!match) continue;
        const name = firstValue(value)?.trim();
        if (!name) continue;
        bySide[Number(match[1])] = name;
        hasKey = true;
    }
    if (!hasKey) return undefined;
    const readChance = (base: string, rank: string): number => {
        const value = readAresTypeNumber(section, `Survivor.${rank}${base}`);
        return value === undefined ? -1 : value;
    };
    return {
        // Antares reads `Survivor.Pilots`. The older name is accepted as
        // well, so content written against it still works.
        pilots: readAresTypeNumber(section, "Survivor.Pilots") ??
            readAresTypeNumber(section, "Survivor.PilotCount"),
        pilotChance: {
            rookie: readChance("PilotChance", "Rookie"),
            veteran: readChance("PilotChance", "Veteran"),
            elite: readChance("PilotChance", "Elite"),
        },
        passengerChance: {
            rookie: readChance("PassengerChance", "Rookie"),
            veteran: readChance("PassengerChance", "Veteran"),
            elite: readChance("PassengerChance", "Elite"),
        },
        bySide,
    };
}
