/**
 * Antares 3.0p1 per-TechnoType editing keys.
 *
 * These are the TechnoType-scoped counterparts of the `[General]` rules:
 * cursor overrides, build-time overrides, type conversion, harvester tuning,
 * deploy direction, decoys and radius overrides.
 *
 * The parser returns `undefined` when the type authors none of the keys, so
 * that vanilla Red Alert 2 and Yuri's Revenge — which never author them — keep
 * exactly the behaviour they have today.
 */

export interface AresTypeCursorRules {
    /** Cursor used for the move action. */
    readonly move?: string;
    /** Cursor used when the move action is not possible. */
    readonly noMove?: string;
    /** Cursor used for deploying actions. */
    readonly deploy?: string;
    /** Cursor used when a deploy is not possible. */
    readonly noDeploy?: string;
    /** Cursor other objects show when this type is hovered for entry. */
    readonly enter?: string;
    /** Cursor other objects show when this type cannot be entered. */
    readonly noEnter?: string;
}

export interface AresTypeBuildTimeRules {
    /**
     * Minutes to produce an object costing 1000 credits. Defaults to
     * `[General]` BuildSpeed.
     */
    readonly speed?: number;
    /** Credit cost the build time is computed from. Defaults to the type's Cost. */
    readonly cost?: number;
    /** Low-power build-time penalty multiplier. Defaults to
     * `[General]` LowPowerPenaltyModifier. */
    readonly lowPowerPenalty?: number;
    /** Minimum production speed while in low power. Defaults to
     * `[General]` MinLowPowerProductionSpeed. */
    readonly minLowPower?: number;
    /** Maximum production speed while in low power. Defaults to
     * `[General]` MaxLowPowerProductionSpeed. */
    readonly maxLowPower?: number;
    /** Build-time factor per additional factory of the same type. Defaults to
     * `[General]` MultipleFactory. */
    readonly multipleFactory?: number;
}

export interface AresTypeConvertRules {
    /** Type this one converts into when it deploys. */
    readonly deploy?: string;
    /** Type this one converts into while over water. */
    readonly water?: string;
    /** Type this one converts into while over land. */
    readonly land?: string;
    /** Type this one converts into on a team script type-conversion event. */
    readonly script?: string;
}

export interface AresTypeHarvesterRules {
    /** Long-scan distance, in cells. */
    readonly longScan?: number;
    /** Short-scan distance, in cells. */
    readonly shortScan?: number;
    /** Distance at which a refinery is considered too far to reserve, in cells. */
    readonly tooFarDistance?: number;
}

export interface AresTypeSmokeRules {
    /** Animation played as the unit's smoke. */
    readonly anim?: string;
    /** Chance, 0..1, that the smoke appears while the unit is damaged. */
    readonly chanceRed?: number;
    /** Chance, 0..1, that the smoke appears as the unit dies. */
    readonly chanceDead?: number;
}

export interface AresTypeRefineryRules {
    /**
     * Whether the refinery's tiberium goes into the house's storage rather
     * than straight to the bank.
     */
    readonly useStorage: boolean;
}

export interface AresTypeEditingRules {
    readonly cursor: AresTypeCursorRules;
    readonly buildTime: AresTypeBuildTimeRules;
    readonly convert: AresTypeConvertRules;
    readonly harvester: AresTypeHarvesterRules;
    readonly smoke: AresTypeSmokeRules;
    readonly refinery: AresTypeRefineryRules;
    /** Direction the type faces when deploying: 0 is north, 7 is north-west. */
    readonly deployDir?: number;
    /** Ares 3.0 ordinary simple deployer with no animation or landing request. */
    readonly skipUnanimatedSimpleDeployDir?: true;
    /** Type whose price the health/veterancy selection commands use. */
    readonly fakeOf?: string;
    /** Overrides the radial indicator radius, in cells. */
    readonly radialIndicatorRadius?: number;
    /** Overrides the gap generator radius, in cells. */
    readonly gapRadiusInCells?: number;
    /** Overrides the super gap generator radius, in cells. */
    readonly superGapRadiusInCells?: number;
}

/** The structural subset of an INI section this parser needs. */
export interface AresTypeEditingSectionLike {
    readonly entries: ReadonlyMap<string, string | string[]>;
    has?(key: string): boolean;
    getString?(key: string, defaultValue?: string): string;
    getNumber?(key: string, defaultValue?: number): number;
    getBool?(key: string, defaultValue?: boolean): boolean;
}

type IniValue = string | string[] | undefined;

/**
 * Every TechnoType key this module consumes.
 *
 * Two Antares harvester keys are deliberately absent, because the engine has
 * no mechanic they could drive: `Harvester.ScanCorrection` and
 * `Harvester.KickDelay` both belong to the slave manager's own wake-up
 * cycle, and the engine has no slave manager — slaves gather on their own.
 */
export const ARES_TYPE_EDITING_KEYS = [
    "Smoke.Anim",
    "Smoke.ChanceRed",
    "Smoke.ChanceDead",
    "Refinery.UseStorage",
    "Cursor.Deploy",
    "Cursor.NoDeploy",
    "Cursor.Enter",
    "Cursor.NoEnter",
    "Cursor.Move",
    "Cursor.NoMove",
    "BuildTime.Speed",
    "BuildTime.Cost",
    "BuildTime.LowPowerPenalty",
    "BuildTime.MinLowPower",
    "BuildTime.MaxLowPower",
    "BuildTime.MultipleFactory",
    "Convert.Deploy",
    "Convert.Water",
    "Convert.Land",
    "Convert.Script",
    "Harvester.LongScan",
    "Harvester.ShortScan",
    "Harvester.TooFarDistance",
    "DeployDir",
    "FakeOf",
    "RadialIndicatorRadius",
    "GapRadiusInCells",
    "SuperGapRadiusInCells",
] as const;

function normalizeKey(value: string): string {
    return value.trim().toLocaleLowerCase("en-US");
}

function firstValue(value: IniValue): string | undefined {
    if (Array.isArray(value)) return value[0];
    return value;
}

/** Read an INI key case-insensitively, because INI key spelling is not significant. */
function getValue(section: AresTypeEditingSectionLike, key: string): IniValue {
    const wanted = normalizeKey(key);
    let result: IniValue;
    for (const [entryKey, value] of section.entries) {
        if (normalizeKey(entryKey) === wanted) {
            result = value;
        }
    }
    return result;
}

function hasValue(section: AresTypeEditingSectionLike, key: string): boolean {
    return getValue(section, key) !== undefined;
}

/** Reads a trimmed string value, or undefined when the key is absent or empty. */
function readString(section: AresTypeEditingSectionLike, key: string): string | undefined {
    const text = firstValue(getValue(section, key))?.trim();
    return text ? text : undefined;
}

/** Reads a numeric value; undefined when the key is absent or unparsable. */
function readNumber(section: AresTypeEditingSectionLike, key: string): number | undefined {
    const text = firstValue(getValue(section, key))?.trim();
    if (!text) return undefined;
    const isPercent = text.endsWith("%");
    const body = isPercent ? text.slice(0, -1).trim() : text;
    const parsed = Number(body);
    if (!Number.isFinite(parsed)) return undefined;
    return isPercent ? parsed / 100 : parsed;
}

/** Reads an integer value; undefined when the key is absent or unparsable. */
function readInteger(section: AresTypeEditingSectionLike, key: string): number | undefined {
    const parsed = readNumber(section, key);
    if (parsed === undefined) return undefined;
    return Math.round(parsed);
}

/**
 * Read a boolean key.
 *
 * Ares accepts the usual yes/no/true/false spellings, and also a numeric
 * value where a non-zero number means true.
 */
function readBool(
    section: AresTypeEditingSectionLike,
    key: string,
    defaultValue: boolean,
): boolean {
    const raw = readString(section, key);
    if (raw === undefined) return defaultValue;
    const text = raw.trim().toLocaleLowerCase("en-US");
    if (text === "yes" || text === "true" || text === "on") return true;
    if (text === "no" || text === "false" || text === "off") return false;
    const numeric = Number(text);
    if (Number.isFinite(numeric)) return numeric !== 0;
    return defaultValue;
}

/**
 * Parse the Antares per-TechnoType editing keys.
 *
 * Returns `undefined` when the type authors none of them, so vanilla content
 * keeps a rules object with no Ares payload at all.
 */
export function parseAresTypeEditingRules(
    section: AresTypeEditingSectionLike | undefined,
): AresTypeEditingRules | undefined {
    if (!section) {
        return undefined;
    }
    if (!ARES_TYPE_EDITING_KEYS.some((key) => hasValue(section, key))) {
        return undefined;
    }
    const deployDir = readInteger(section, "DeployDir");
    const rawDir = getValue(section, "DeployDir");
    const rawSimple = getValue(section, "IsSimpleDeployer");
    const rawAnim = getValue(section, "DeployingAnim");
    const rawLand = getValue(section, "DeployToLand");
    const authoredDeployDir = typeof rawDir === "string" ? rawDir.trim() : undefined;
    const simpleDeployer = typeof rawSimple === "string" ? rawSimple.trim().toLowerCase() : undefined;
    const deployToLand = typeof rawLand === "string" ? rawLand.trim().toLowerCase() : undefined;
    // Ares 3.0 turns a simple deployer for DeployingAnim (or DeployToLand).
    // Restrict this correction to an explicitly directed simple deployer
    // without an animation and an absent or explicitly false landing flag;
    // keep the existing behavior for other/malformed combinations.
    const skipUnanimatedSimpleDeployDir = deployDir !== undefined &&
        authoredDeployDir !== undefined && /^[0-7]$/.test(authoredDeployDir) &&
        simpleDeployer !== undefined && ["yes", "true", "on", "1"].includes(simpleDeployer) &&
        (rawAnim === undefined || (typeof rawAnim === "string" && rawAnim.trim() === "")) &&
        (rawLand === undefined || (deployToLand !== undefined && ["", "no", "false", "off", "0"].includes(deployToLand)));
    return {
        cursor: {
            move: readString(section, "Cursor.Move"),
            noMove: readString(section, "Cursor.NoMove"),
            deploy: readString(section, "Cursor.Deploy"),
            noDeploy: readString(section, "Cursor.NoDeploy"),
            enter: readString(section, "Cursor.Enter"),
            noEnter: readString(section, "Cursor.NoEnter"),
        },
        buildTime: {
            speed: readNumber(section, "BuildTime.Speed"),
            cost: readInteger(section, "BuildTime.Cost"),
            lowPowerPenalty: readNumber(section, "BuildTime.LowPowerPenalty"),
            minLowPower: readNumber(section, "BuildTime.MinLowPower"),
            maxLowPower: readNumber(section, "BuildTime.MaxLowPower"),
            multipleFactory: readNumber(section, "BuildTime.MultipleFactory"),
        },
        convert: {
            deploy: readString(section, "Convert.Deploy"),
            water: readString(section, "Convert.Water"),
            land: readString(section, "Convert.Land"),
            script: readString(section, "Convert.Script"),
        },
        harvester: {
            longScan: readNumber(section, "Harvester.LongScan"),
            shortScan: readNumber(section, "Harvester.ShortScan"),
            tooFarDistance: readNumber(section, "Harvester.TooFarDistance"),
        },
        smoke: {
            anim: readString(section, "Smoke.Anim"),
            chanceRed: readNumber(section, "Smoke.ChanceRed"),
            chanceDead: readNumber(section, "Smoke.ChanceDead"),
        },
        refinery: {
            useStorage: readBool(section, "Refinery.UseStorage", false),
        },
        deployDir: deployDir === undefined ? undefined : clampFacing(deployDir),
        ...(skipUnanimatedSimpleDeployDir ? { skipUnanimatedSimpleDeployDir: true as const } : {}),
        fakeOf: readString(section, "FakeOf"),
        radialIndicatorRadius: readNumber(section, "RadialIndicatorRadius"),
        gapRadiusInCells: readNumber(section, "GapRadiusInCells"),
        superGapRadiusInCells: readNumber(section, "SuperGapRadiusInCells"),
    };
}

/**
 * Ares restricts the deploy facing to the eight compass directions, 0 for
 * north through 7 for north-west.
 */
function clampFacing(facing: number): number {
    if (!Number.isFinite(facing)) {
        return 0;
    }
    const wrapped = Math.round(facing) % 8;
    return wrapped < 0 ? wrapped + 8 : wrapped;
}

/**
 * The effective price of a type.
 *
 * Ares' `FakeOf` names another type whose price stands in for this one, so
 * that a decoy does not reveal itself through the price-driven selection
 * commands. A type without the key keeps its own price.
 */
export function getAresEffectiveCost(rules: any, lookupCost?: (name: string) => number | undefined): number {
    const own = rules?.cost;
    const fakeOf = rules?.aresAntaresType?.fakeOf;
    if (typeof fakeOf === "string" && fakeOf.length > 0) {
        const fakeCost = lookupCost?.(fakeOf);
        if (typeof fakeCost === "number" && Number.isFinite(fakeCost)) {
            return fakeCost;
        }
    }
    return typeof own === "number" ? own : 0;
}
