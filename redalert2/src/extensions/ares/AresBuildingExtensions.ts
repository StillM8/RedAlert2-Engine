/**
 * Antares 3.0p1 BuildingType extension rules.
 *
 * This module is data only. It normalizes the BuildingType keys Antares adds
 * on top of the vanilla ruleset so the runtime can consume them without
 * re-reading raw INI. Nothing here decides game outcomes: the consumed
 * behaviour lives with the trait that owns it.
 *
 * The authoritative reference is the Antares 3.0p1 `BuildingTypeExt::ExtData`
 * (`src/Ext/BuildingType/Body.cpp` and `Body.h`).
 */

import type { IniSection } from "@/data/IniSection";

export type AresIniValue = string | string[] | undefined;

/** The 32-step facing values Antares accepts for `DockUnloadFacing`. */
export const ARES_MAX_DOCK_UNLOAD_FACING = 31;

/** Antares' default `DockUnloadCell` (foundation cell 3,1). */
export const ARES_DEFAULT_DOCK_UNLOAD_CELL = { x: 3, y: 1 } as const;

/** Antares' default `DockUnloadFacing` (east). */
export const ARES_DEFAULT_DOCK_UNLOAD_FACING = 8;

/** Antares' default `SolidLevel`: one level of line-of-sight blocking. */
export const ARES_DEFAULT_SOLID_LEVEL = 1;

/** Antares' default `Cursor.Spy` is the ordinary enter cursor. */
export const ARES_DEFAULT_CURSOR_SPY = "enter";

export interface AresDockUnloadCell {
    /** Foundation-local cell where a harvester unloads at a refinery. */
    x: number;
    y: number;
}

export interface AresAcademyRules {
    /** Infantry types the academy trains. */
    types: string[];
    /** Types the academy refuses to train. */
    ignore: string[];
    /** Veterancy granted to infantry, in the 0..2 veteran-cap scale. */
    infantry: number;
    /** Veterancy granted to aircraft. */
    aircraft: number;
    /** Veterancy granted to vehicles. */
    vehicle: number;
    /** Veterancy granted to buildings. */
    building: number;
    /** True when any class grants a non-zero bonus. */
    isAcademy: boolean;
}

export interface AresDegradeRules {
    /** Absolute hit points removed when the building degrades. */
    amount?: number;
    /** Fraction of the building's maximum hit points removed. */
    percentage?: number;
}

export interface AresBuildingExtensions {
    /**
     * Foundation cell where a harvester unloads at a refinery.
     * Undefined when the content does not author `DockUnloadCell`, so the
     * vanilla docking cell stays in effect.
     */
    dockUnloadCell?: AresDockUnloadCell;
    /** Facing (below 32) for unloading at a refinery. */
    dockUnloadFacing: number;
    /** Line-of-sight levels this building blocks. */
    solidLevel: number;
    /** This building is a cloning facility (a cloning vat). */
    cloningFacility: boolean;
    /** This factory only builds the types that explicitly list it. */
    factoryExplicitOnly: boolean;
    /** Sound played when a gate closes (the up direction). */
    gateUpSound?: string;
    /** Sound played when a gate opens (the down direction). */
    gateDownSound?: string;
    /** The building does not block movement. */
    isPassable: boolean;
    /** Academy training rules. */
    academy: AresAcademyRules;
    /** EVA event played when the building is lost. */
    lostEvaEvent?: string;
    /** Message shown when the building is captured. */
    messageCapture?: string;
    /** Message shown when the building is lost. */
    messageLost?: string;
    /** Low-power degradation rules. */
    degrade: AresDegradeRules;
    /** The building cannot be sabotaged. */
    immuneToSaboteurs?: boolean;
    /** How many of each building type the AI should build. */
    aiBuildCounts: number[];
    /** Extra buildings the AI may build. */
    aiExtraCounts: number[];
    /** Per-building construction time override, in seconds. */
    buildupTime?: number;
    /** Per-building sell time override, in seconds. */
    sellTime?: number;
    /** The building is a decoy that vanishes when revealed. */
    fake: boolean;
    /** The building can be selected as part of a group. */
    massSelectable?: boolean;
    /** The cash payout shows as a flying string. */
    produceCashDisplay: boolean;
    /** Units inside the building are sold with it. */
    unitSell?: boolean;
    /** An engineer can repair the building. */
    engineerRepairable?: boolean;
    /** The AI treats this building as part of its inner base. */
    aiInnerBase?: boolean;
    /** The AI treats this building as part of its normal base. */
    aiBaseNormal?: boolean;
    /** Cursor shown when spying this building. */
    cursorSpy?: string;
    /** Tunnel type this building is. */
    tunnel?: string;
    /** Alternative prerequisite list that replaces the normal one. */
    prerequisiteOverride?: string[];
    /** A Desolator whose radiation depends on another setting. */
    isDesolatorRadDependant?: boolean;
}

function normalizedKey(value: string): string {
    return value.trim().toLocaleLowerCase("en-US");
}

function firstValue(value: AresIniValue): string | undefined {
    if (Array.isArray(value)) return value[0];
    return value;
}

/** Read keys case-insensitively because INI key spelling is not significant. */
function getValue(section: IniSection, key: string): AresIniValue {
    const wanted = normalizedKey(key);
    for (const [entryKey, value] of section.entries) {
        if (normalizedKey(entryKey) === wanted) return value;
    }
    return undefined;
}

function hasValue(section: IniSection, key: string): boolean {
    return getValue(section, key) !== undefined;
}

function parseBoolean(value: AresIniValue, defaultValue: boolean): boolean {
    const text = firstValue(value)?.trim().toLocaleLowerCase("en-US");
    if (!text) return defaultValue;
    if (["yes", "true", "1", "on"].includes(text)) return true;
    if (["no", "false", "0", "off"].includes(text)) return false;
    return defaultValue;
}

function parseNumber(value: AresIniValue, defaultValue: number): number {
    const text = firstValue(value)?.trim();
    if (!text) return defaultValue;
    const isPercent = text.endsWith("%");
    const parsed = Number(isPercent ? text.slice(0, -1).trim() : text);
    if (!Number.isFinite(parsed)) return defaultValue;
    return isPercent ? parsed / 100 : parsed;
}

function parseInteger(value: AresIniValue, defaultValue: number): number {
    const parsed = parseNumber(value, Number.NaN);
    return Number.isFinite(parsed) && Number.isInteger(parsed) ? parsed : defaultValue;
}

function parseString(value: AresIniValue): string | undefined {
    const text = firstValue(value)?.trim();
    return text ? text : undefined;
}

/**
 * Parses a comma-separated Ares list, also accepting repeated `key[]` values
 * produced by the INI loader. Empty members are ignored and duplicates are
 * removed case-insensitively while preserving the first spelling.
 */
function parseStringList(value: AresIniValue): string[] {
    const values = Array.isArray(value) ? value : value === undefined ? [] : [value];
    const result: string[] = [];
    const seen = new Set<string>();
    for (const item of values) {
        for (const part of item.split(",")) {
            const trimmed = part.trim();
            const identity = normalizedKey(trimmed);
            if (!identity || seen.has(identity)) continue;
            seen.add(identity);
            result.push(trimmed);
        }
    }
    return result;
}

/** Parses a comma-separated integer list; invalid members are skipped. */
function parseIntegerList(value: AresIniValue): number[] {
    const values = Array.isArray(value) ? value : value === undefined ? [] : [value];
    const result: number[] = [];
    for (const item of values) {
        for (const part of item.split(",")) {
            const trimmed = part.trim();
            if (!trimmed) continue;
            const parsed = Number(trimmed);
            if (Number.isFinite(parsed) && Number.isInteger(parsed)) {
                result.push(parsed);
            }
        }
    }
    return result;
}

/**
 * `DockUnloadCell` is a foundation-local `x,y` pair. Antares rejects an
 * unparsable pair and keeps its default.
 */
export function parseDockUnloadCell(value: AresIniValue): AresDockUnloadCell | undefined {
    const text = firstValue(value)?.trim();
    if (!text) {
        return undefined;
    }
    const parts = text.split(",");
    if (parts.length < 2 || !parts[0].trim() || !parts[1].trim()) {
        return { ...ARES_DEFAULT_DOCK_UNLOAD_CELL };
    }
    const x = Number(parts[0].trim());
    const y = Number(parts[1].trim());
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) {
        return { ...ARES_DEFAULT_DOCK_UNLOAD_CELL };
    }
    return { x, y };
}

/**
 * `DockUnloadFacing` is only accepted below 32; anything else keeps the
 * Antares default, exactly like the Antares parse error path.
 */
export function parseDockUnloadFacing(value: AresIniValue): number {
    const parsed = parseInteger(value, ARES_DEFAULT_DOCK_UNLOAD_FACING);
    if (parsed < 0 || parsed >= 32) {
        return ARES_DEFAULT_DOCK_UNLOAD_FACING;
    }
    return parsed;
}

/**
 * `SolidLevel` is the number of line-of-sight levels the building blocks.
 * Antares defaults it to 1 and only accepts non-negative integers.
 */
function parseSolidLevel(value: AresIniValue): number {
    const parsed = parseInteger(value, ARES_DEFAULT_SOLID_LEVEL);
    return parsed < 0 ? ARES_DEFAULT_SOLID_LEVEL : parsed;
}

function parseAcademy(section: IniSection): AresAcademyRules {
    const infantry = parseNumber(getValue(section, "Academy.InfantryVeterancy"), 0);
    const aircraft = parseNumber(getValue(section, "Academy.AircraftVeterancy"), 0);
    const vehicle = parseNumber(getValue(section, "Academy.VehicleVeterancy"), 0);
    const building = parseNumber(getValue(section, "Academy.BuildingVeterancy"), 0);
    return {
        types: parseStringList(getValue(section, "Academy.Types")),
        ignore: parseStringList(getValue(section, "Academy.Ignore")),
        infantry,
        aircraft,
        vehicle,
        building,
        isAcademy: infantry > 0 || aircraft > 0 || vehicle > 0 || building > 0,
    };
}

function parseDegrade(section: IniSection): AresDegradeRules {
    const degrade: AresDegradeRules = {};
    const amount = getValue(section, "Degrade.Amount");
    if (amount !== undefined) {
        degrade.amount = parseInteger(amount, 0);
    }
    const percentage = getValue(section, "Degrade.Percentage");
    if (percentage !== undefined) {
        degrade.percentage = parseNumber(percentage, 0);
    }
    return degrade;
}

/**
 * Parse the Antares BuildingType extension keys.
 *
 * The result is always fully populated with Antares' documented defaults, so
 * a vanilla ruleset produces exactly the same values Antares would produce
 * for an un-authored building.
 */
export function parseAresBuildingExtensions(section: IniSection): AresBuildingExtensions {
    const academy = parseAcademy(section);
    return {
        dockUnloadCell: parseDockUnloadCell(getValue(section, "DockUnloadCell")),
        dockUnloadFacing: parseDockUnloadFacing(getValue(section, "DockUnloadFacing")),
        solidLevel: parseSolidLevel(getValue(section, "SolidLevel")),
        cloningFacility: parseBoolean(getValue(section, "CloningFacility"), false),
        factoryExplicitOnly: parseBoolean(getValue(section, "Factory.ExplicitOnly"), false),
        gateUpSound: parseString(getValue(section, "GateUpSound")),
        gateDownSound: parseString(getValue(section, "GateDownSound")),
        isPassable: parseBoolean(getValue(section, "IsPassable"), false),
        academy,
        lostEvaEvent: parseString(getValue(section, "LostEvaEvent")),
        messageCapture: parseString(getValue(section, "Message.Capture")),
        messageLost: parseString(getValue(section, "Message.Lost")),
        degrade: parseDegrade(section),
        immuneToSaboteurs: hasValue(section, "ImmuneToSaboteurs")
            ? parseBoolean(getValue(section, "ImmuneToSaboteurs"), false)
            : undefined,
        aiBuildCounts: parseIntegerList(getValue(section, "AIBuildCounts")),
        aiExtraCounts: parseIntegerList(getValue(section, "AIExtraCounts")),
        buildupTime: hasValue(section, "BuildupTime")
            ? parseNumber(getValue(section, "BuildupTime"), 0)
            : undefined,
        sellTime: hasValue(section, "SellTime")
            ? parseNumber(getValue(section, "SellTime"), 0)
            : undefined,
        fake: parseBoolean(getValue(section, "Fake"), false),
        massSelectable: hasValue(section, "MassSelectable")
            ? parseBoolean(getValue(section, "MassSelectable"), false)
            : undefined,
        produceCashDisplay: parseBoolean(getValue(section, "ProduceCashDisplay"), false),
        unitSell: hasValue(section, "UnitSell")
            ? parseBoolean(getValue(section, "UnitSell"), false)
            : undefined,
        engineerRepairable: hasValue(section, "EngineerRepairable")
            ? parseBoolean(getValue(section, "EngineerRepairable"), false)
            : undefined,
        aiInnerBase: hasValue(section, "AIInnerBase")
            ? parseBoolean(getValue(section, "AIInnerBase"), false)
            : undefined,
        aiBaseNormal: hasValue(section, "AIBaseNormal")
            ? parseBoolean(getValue(section, "AIBaseNormal"), false)
            : undefined,
        cursorSpy: parseString(getValue(section, "Cursor.Spy")),
        tunnel: parseString(getValue(section, "Tunnel")),
        prerequisiteOverride: hasValue(section, "PrerequisiteOverride")
            ? parseStringList(getValue(section, "PrerequisiteOverride"))
            : undefined,
        isDesolatorRadDependant: hasValue(section, "IsDesolator.RadDependant")
            ? parseBoolean(getValue(section, "IsDesolator.RadDependant"), false)
            : undefined,
    };
}

/**
 * Antares' `IsDesolator.RadDependant` defaults to the value of `IsDesolator`
 * for the built-in DESO type, so the authored key only overrides it.
 */
export function parseAresDesolatorRadDependant(
    section: IniSection,
    isDesolatorDefault: boolean,
): boolean {
    if (!hasValue(section, "IsDesolator.RadDependant")) {
        return isDesolatorDefault;
    }
    return parseBoolean(getValue(section, "IsDesolator.RadDependant"), isDesolatorDefault);
}

/**
 * Convert an Antares dock-unload facing into the engine's degree-based
 * facing.
 *
 * Antares stores the facing as a 32-step value and turns it into a raw
 * direction with `DirStruct(facing * 2048)`, i.e. 2048/65536 of a turn per
 * step (11.25 degrees). Its zero point is the retail `DirType` order
 * (North, North-East, East, ...) which counts clockwise, while this engine's
 * `direction` counts counter-clockwise from North (0 = North, 90 = West,
 * 180 = South, 270 = East).
 *
 * Antares' default `DockUnloadFacing` of 8 therefore resolves to East, which
 * is exactly the facing this engine already uses for a refinery unload, so an
 * un-authored building keeps the vanilla behaviour.
 */
export function convertAresDockUnloadFacingToDegrees(facing: number): number {
    if (!Number.isFinite(facing)) {
        return ARES_DEFAULT_DOCK_UNLOAD_FACING * (360 / 32);
    }
    const degrees = (facing * (360 / 32)) % 360;
    return ((-degrees) % 360 + 360) % 360;
}

/**
 * Resolve the effective build-up duration of a building, in minutes.
 *
 * Antares' per-building `BuildupTime` overrides `[General]BuildupTime`. The
 * value is expressed in the same unit as the global one (minutes).
 */
export function resolveAresBuildingBuildupTime(
    rules: { aresBuilding?: AresBuildingExtensions } | undefined,
    generalBuildupTime: number,
): number {
    const authored = rules?.aresBuilding?.buildupTime;
    if (authored === undefined || !Number.isFinite(authored) || authored < 0) {
        return generalBuildupTime;
    }
    return authored;
}

/**
 * Resolve the effective sell duration of a building, in minutes.
 *
 * Antares' `SellTime` falls back to the building's own `BuildupTime` (which
 * itself falls back to the global one) when it is not authored.
 */
export function resolveAresBuildingSellTime(
    rules: { aresBuilding?: AresBuildingExtensions } | undefined,
    generalBuildupTime: number,
): number {
    const authored = rules?.aresBuilding?.sellTime;
    if (authored === undefined || !Number.isFinite(authored) || authored < 0) {
        return resolveAresBuildingBuildupTime(rules, generalBuildupTime);
    }
    return authored;
}

/** Shared engineer-specific gate. ClickRepairable remains a separate wrench
 * permission; rubble/bridge entry is handled by those own mechanics. */
export function isAresEngineerRepairable(rules:any):boolean {
    return !!(rules?.aresBuilding?.engineerRepairable ?? rules?.repairable);
}
