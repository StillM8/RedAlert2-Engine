/**
 * Antares 3.0p1 `[General]` extension keys.
 *
 * The reference is the Antares 3.0p1 `src/Ext/Rules/Body.cpp` together with
 * the `[General]` authoring surface it exposes. Several of these keys are
 * documented Ares features that Antares itself only partially implements;
 * the semantics implemented here follow the documented Ares behaviour.
 *
 * Every value here is data only. Consumption happens in the traits and rules
 * that own each behaviour.
 */

export interface AresGeneralSectionLike {
    has(key: string): boolean;
    getNumber(key: string, defaultValue?: number): number;
    getBool(key: string, defaultValue?: boolean): boolean;
    getString(key: string): string;
    getArray(key: string): string[];
    entries?: Map<string, string | string[]>;
}

export interface AresSelfHealGlobalRules {
    /**
     * Buildings that grant self-healing to infantry standing in them.
     *
     * Ares authors this key on the BuildingType itself (a hospital lists
     * `InfantryGainSelfHeal=1`); the `[General]` list is the global form
     * that names every such building at once.
     */
    infantryGainSelfHeal: string[];
    /** Buildings that grant self-healing to vehicles standing in them. */
    unitsGainSelfHeal: string[];    /** Global self-heal rate applied to infantry; undefined means unset. */
    infantrySelfHealRate?: number;
    /** Global self-heal rate applied to vehicles; undefined means unset. */
    unitsSelfHealRate?: number;
    /** Whether the AI grants its infantry self-healing against a human. */
    aiVsHumanInfantrySelfHeal: boolean;
    /** Whether the AI grants its vehicles self-healing against a human. */
    aiVsHumanUnitsSelfHeal: boolean;
    /** Whether the AI's rocket units self-heal against a human. */
    aiVsHumanRocketSelfHeal: boolean;
    /**
     * Whether the per-type self-heal rate may exceed the global rate.
     * When false the effective rate is capped at the global rate.
     */
    allowSelfHealRate: boolean;
}

export interface AresRevealSpecialUnitsRules {
    /** Whether the AI reveals special units on the map. */
    reveal: boolean;
    /** Multiplier applied to the reveal radius. */
    multiplier: number;
}

export interface AresCivilianVehicleRules {
    /** Civilian vehicles are treated as enemies. */
    enemy: boolean;
    /** Civilian vehicles shoot at infantry. */
    antiInfantry: boolean;
    /** Civilian vehicles shoot at tanks. */
    antiTank: boolean;
    /** Civilian vehicles shoot at aircraft. */
    antiPlane: boolean;
    /** Civilian vehicles use artillery-style attacks. */
    artillery: boolean;
    /** Civilian vehicles fire while prone. */
    prone: boolean;
    /** Civilian vehicles are heavy. */
    heavy: boolean;
    /** Civilian vehicles are very heavy. */
    veryHeavy: boolean;
    /** Civilian vehicles are light. */
    light: boolean;
    /** Civilian vehicles are medium. */
    medium: boolean;
    /** Civilian vehicles carry infantry. */
    infantry: boolean;
}

export interface AresGeneralRules {
    selfHeal: AresSelfHealGlobalRules;
    revealSpecialUnits: AresRevealSpecialUnitsRules;
    civilianVehicle: AresCivilianVehicleRules;
    /** Global veterancy ratio; undefined means the [General] value is used. */
    globalVeteranRatio?: number;
}

const ARES_GENERAL_KEYS = [
    "infantrygainselfheal",
    "unitsgainselfheal",
    "infantryselfhealrate",
    "unitsselfhealrate",
    "aivshumaninfantryselfheal",
    "aivshumanunitsselfheal",
    "aivshumanrocketselfheal",
    "allowselfhealrate",
    "revealspecialunits",
    "revealspecialunitsmultiplier",
    "civilianvehicleenemy",
    "civilianvehicleantiinfantry",
    "civilianvehicleantitank",
    "civilianvehicleantiplane",
    "civilianvehicleartillery",
    "civilianvehicleprone",
    "civilianvehicleheavy",
    "civilianvehicleveryheavy",
    "civilianvehiclelight",
    "civilianvehiclmedium",
    "civilianvehicleinfantry",
    "globalveteranratio",
] as const;

function parseOptionalNumber(section: AresGeneralSectionLike, key: string): number | undefined {
    if (!section.has(key)) return undefined;
    const value = section.getNumber(key, 0);
    return Number.isFinite(value) ? value : undefined;
}

function parseBool(section: AresGeneralSectionLike, key: string, defaultValue = false): boolean {
    if (!section.has(key)) return defaultValue;
    return section.getBool(key, defaultValue);
}

function parseList(section: AresGeneralSectionLike, key: string): string[] {
    return section.getArray(key)
        .flatMap(item => item.split(","))
        .map(item => item.trim())
        .filter(Boolean);
}

export function hasAresGeneralFields(section: AresGeneralSectionLike): boolean {
    if (!section.entries) return false;
    for (const key of section.entries.keys()) {
        if ((ARES_GENERAL_KEYS as readonly string[]).includes(key.trim().toLocaleLowerCase("en-US"))) {
            return true;
        }
    }
    return false;
}

/**
 * Parse the Ares `[General]` extensions. Values keep the authored meaning:
 * a rate of 0 is a real value (healing disabled), so it is preserved rather
 * than collapsed into "unset".
 */
export function parseAresGeneralRules(section: AresGeneralSectionLike): AresGeneralRules {
    return {
        selfHeal: {
            infantryGainSelfHeal: parseList(section, "InfantryGainSelfHeal"),
            unitsGainSelfHeal: parseList(section, "UnitsGainSelfHeal"),
            infantrySelfHealRate: parseOptionalNumber(section, "InfantrySelfHealRate"),
            unitsSelfHealRate: parseOptionalNumber(section, "UnitsSelfHealRate"),
            aiVsHumanInfantrySelfHeal: parseBool(section, "AIVsHumanInfantrySelfHeal", false),
            aiVsHumanUnitsSelfHeal: parseBool(section, "AIVsHumanUnitsSelfHeal", false),
            aiVsHumanRocketSelfHeal: parseBool(section, "AIVsHumanRocketSelfHeal", false),
            allowSelfHealRate: parseBool(section, "AllowSelfHealRate", false),
        },
        revealSpecialUnits: {
            reveal: parseBool(section, "RevealSpecialUnits", false),
            multiplier: section.getNumber("RevealSpecialUnitsMultiplier", 1),
        },
        civilianVehicle: {
            enemy: parseBool(section, "CivilianVehicleEnemy", false),
            antiInfantry: parseBool(section, "CivilianVehicleAntiInfantry", false),
            antiTank: parseBool(section, "CivilianVehicleAntiTank", false),
            antiPlane: parseBool(section, "CivilianVehicleAntiPlane", false),
            artillery: parseBool(section, "CivilianVehicleArtillery", false),
            prone: parseBool(section, "CivilianVehicleProne", false),
            heavy: parseBool(section, "CivilianVehicleHeavy", false),
            veryHeavy: parseBool(section, "CivilianVehicleVeryHeavy", false),
            light: parseBool(section, "CivilianVehicleLight", false),
            medium: parseBool(section, "CivilianVehicleMedium", false),
            infantry: parseBool(section, "CivilianVehicleInfantry", false),
        },
        globalVeteranRatio: parseOptionalNumber(section, "GlobalVeteranRatio"),
    };
}
