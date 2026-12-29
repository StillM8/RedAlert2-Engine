import type { IniSection } from "@/data/IniSection";
import { ArmorType } from "@/game/type/ArmorType";

export type ArmorId = ArmorType;

export interface ArmorDefinition {
    id: ArmorId;
    name: string;
    inheritedFrom?: ArmorId;
    defaultVerses: number;
}

export interface ArmorVersusBehavior {
    forceFire: boolean;
    retaliate: boolean;
    passiveAcquire: boolean;
}

export interface ArmorTargetingMode {
    forceFire?: boolean;
    retaliate?: boolean;
    passiveAcquire?: boolean;
}

export interface ParsedWarheadVerses {
    verses: Map<ArmorId, number>;
    behavior: Map<ArmorId, ArmorVersusBehavior>;
}

interface IniSectionLike {
    entries: Map<string, string | string[]>;
}

const VANILLA_ARMOR_NAMES: ReadonlyArray<[string, ArmorType]> = [
    ["none", ArmorType.None],
    ["flak", ArmorType.Flak],
    ["plate", ArmorType.Plate],
    ["light", ArmorType.Light],
    ["medium", ArmorType.Medium],
    ["heavy", ArmorType.Heavy],
    ["wood", ArmorType.Wood],
    ["steel", ArmorType.Steel],
    ["concrete", ArmorType.Concrete],
    ["special_1", ArmorType.Special_1],
    ["special_2", ArmorType.Special_2],
];

function key(name: string): string {
    return name.trim().toLocaleLowerCase("en-US");
}

function parseScalar(value: string | string[] | undefined, defaultValue: number): number {
    const text = Array.isArray(value) ? value[0] : value;
    if (text === undefined) return defaultValue;
    const trimmed = text.trim();
    if (!trimmed) return defaultValue;
    const isPercent = trimmed.endsWith("%");
    const number = Number(isPercent ? trimmed.slice(0, -1) : trimmed);
    return Number.isFinite(number) ? (isPercent ? number / 100 : number) : defaultValue;
}

function parseBool(value: string | string[] | undefined, defaultValue: boolean): boolean {
    const text = (Array.isArray(value) ? value[0] : value)?.trim().toLocaleLowerCase("en-US");
    if (!text) return defaultValue;
    if (["yes", "true", "1", "on"].includes(text)) return true;
    if (["no", "false", "0", "off"].includes(text)) return false;
    return defaultValue;
}

/** Data-driven armor IDs, retaining vanilla numeric IDs for old callers. */
export class ArmorRegistry {
    private readonly ids = new Map<string, ArmorId>();
    private readonly definitions = new Map<ArmorId, ArmorDefinition>();
    private nextCustomId = 100;

    constructor() {
        for (const [name, id] of VANILLA_ARMOR_NAMES) {
            this.ids.set(name, id);
            this.definitions.set(id, { id, name, defaultVerses: 1 });
        }
    }

    static fromIni(ini: { getSection(name: string): IniSectionLike | undefined }): ArmorRegistry {
        const registry = new ArmorRegistry();
        const section = ini.getSection("ArmorTypes");
        if (!section) return registry;
        for (const [name, rawValue] of section.entries) {
            const armorName = name.trim();
            if (!armorName) continue;
            const text = (Array.isArray(rawValue) ? rawValue[0] : rawValue).trim();
            const percentage = text.endsWith("%") ? Number(text.slice(0, -1)) / 100 : Number.NaN;
            if (Number.isFinite(percentage)) {
                registry.register(armorName, undefined, percentage);
            }
            else {
                registry.register(armorName, registry.resolve(text), 1);
            }
        }
        return registry;
    }

    register(name: string, inheritedFrom?: ArmorId, defaultVerses = 1): ArmorId {
        const normalized = key(name);
        const existing = this.ids.get(normalized);
        if (existing !== undefined) return existing;
        const id = this.nextCustomId++ as ArmorId;
        this.ids.set(normalized, id);
        this.definitions.set(id, {
            id,
            name: name.trim(),
            inheritedFrom,
            defaultVerses,
        });
        return id;
    }

    resolve(name: string | undefined, fallback: ArmorId = ArmorType.None): ArmorId {
        if (!name) return fallback;
        return this.ids.get(key(name)) ?? fallback;
    }

    has(name: string): boolean {
        return this.ids.has(key(name));
    }

    get(id: ArmorId): ArmorDefinition | undefined {
        return this.definitions.get(id);
    }

    list(): ArmorDefinition[] {
        return [...this.definitions.values()].map((definition) => ({ ...definition }));
    }

    custom(): ArmorDefinition[] {
        return this.list().filter((definition) => definition.id >= 100);
    }
}

function defaultBehavior(multiplier: number): ArmorVersusBehavior {
    // Ares preserves the original special Verses values: 0% disables force
    // fire, retaliation and passive acquire; 1% additionally disables
    // retaliation; 2% additionally disables passive acquire.
    return {
        forceFire: multiplier > 0,
        retaliate: multiplier > 0.01,
        passiveAcquire: multiplier > 0.02,
    };
}

/**
 * Applies Ares' separate target-acquisition gates without making callers
 * understand the encoded 0%/1%/2% Verses values. A zero-damage matchup is
 * still targetable when the content explicitly enables the relevant flag;
 * this is how a warhead can be used for an area effect against an immune
 * object while preserving the targetability controls.
 */
export function canUseArmorVersus(
    verses: ReadonlyMap<ArmorId, number>,
    behavior: ReadonlyMap<ArmorId, ArmorVersusBehavior>,
    armor: ArmorId,
    mode: ArmorTargetingMode = {},
): boolean {
    const multiplier = verses.get(armor);
    if (multiplier === undefined) {
        return false;
    }
    const armorBehavior = behavior.get(armor) ?? defaultBehavior(multiplier);
    if (mode.forceFire && !armorBehavior.forceFire) {
        return false;
    }
    if (mode.retaliate && !armorBehavior.retaliate) {
        return false;
    }
    if (mode.passiveAcquire && !armorBehavior.passiveAcquire) {
        return false;
    }
    // A named armor may explicitly allow one autonomous mode at zero
    // efficiency even when force-fire is forbidden. The requested flags
    // were all checked above; do not additionally demand ForceFire for it.
    // Keep the ordinary/no-mode and negative multiplier behavior unchanged.
    return multiplier > 0 || armorBehavior.forceFire ||
        (multiplier === 0 && (mode.retaliate === true || mode.passiveAcquire === true));
}

export function parseAresWarheadVerses(section: IniSection, registry: ArmorRegistry): ParsedWarheadVerses {
    const verses = new Map<ArmorId, number>();
    const behavior = new Map<ArmorId, ArmorVersusBehavior>();
    // Verses percentages are gameplay multipliers. Preserve authored values
    // such as 1% and 2% exactly instead of applying the legacy fixed-point
    // conversion, which would make 1% of 100 damage round down to zero.
    section.getNumberArray("Verses").forEach((value, index) => {
        verses.set(index as ArmorId, value);
        behavior.set(index as ArmorId, defaultBehavior(value));
    });

    for (const definition of registry.custom()) {
        if (!verses.has(definition.id)) {
            const inherited = definition.inheritedFrom !== undefined
                ? verses.get(definition.inheritedFrom)
                : undefined;
            const value = inherited ?? definition.defaultVerses;
            verses.set(definition.id, value);
            behavior.set(definition.id, defaultBehavior(value));
        }
    }

    // Explicit targeting flags are independent of the multiplier. Read the
    // named multipliers in their existing order, then apply only authored
    // flag overrides; otherwise a later Versus.name value resets them.
    const authoredFlags: {armorId:ArmorId;property:keyof ArmorVersusBehavior;value:boolean}[] = [];
    for (const [entryKey, rawValue] of section.entries) {
        const match = entryKey.match(/^Versus\.([^.]+)(?:\.(ForceFire|Retaliate|PassiveAcquire))?$/i);
        if (!match) continue;
        // A Versus entry that names an armour the content never declared must
        // not be applied to some other armour. Resolving it to ArmorType.None
        // would overwrite the real "none" verse with the unrelated value.
        if (!registry.has(match[1])) {
            console.warn(
                `[AresArmor] Warhead "${section.name}" names an unknown armour "${match[1]}" in "${entryKey}"; ignoring it.`,
            );
            continue;
        }
        const armorId = registry.resolve(match[1]);
        if (match[2]) {
            const property = match[2].toLowerCase() === "passiveacquire"
                ? "passiveAcquire"
                : match[2].toLowerCase() === "forcefire"
                    ? "forceFire"
                    : "retaliate";
            authoredFlags.push({armorId,property,value:parseBool(rawValue,true)});
        }
        else {
            const value = parseScalar(rawValue, verses.get(armorId) ?? 0);
            verses.set(armorId, value);
            behavior.set(armorId, defaultBehavior(value));
        }
    }
    for (const {armorId,property,value} of authoredFlags) {
        const current = behavior.get(armorId) ?? defaultBehavior(verses.get(armorId) ?? 0);
        behavior.set(armorId, {...current,[property]:value});
    }
    return { verses, behavior };
}
