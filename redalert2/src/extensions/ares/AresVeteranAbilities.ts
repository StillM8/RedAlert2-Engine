import { VeteranAbility } from "@/game/gameobject/unit/VeteranAbility";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";

/**
 * The Ares veteran abilities that are a *state* rather than a statistic.
 *
 * Three of the retail abilities are neither multipliers nor one-shot flags:
 *
 *  - `CLOAK` gives the unit a cloak it can use. The retail game adds the
 *    ability to the unit's ability set when it is promoted, and the unit
 *    then cloaks and decloaks on the ordinary cloak timer like any
 *    cloaking unit.
 *  - `GUARD_AREA` makes the unit hold its ground. The retail game puts the
 *    unit into the guard-area posture when it is promoted, and the unit
 *    stays there until it is given another order.
 *  - `CRUSHER` lets the unit crush what it drives over. The retail game
 *    sets the unit's crusher flag, which the movement and the pathing code
 *    then honour.
 *
 * The engine's `VeteranTrait` grants the first by bolting a
 * `CloakableTrait` onto the unit, and the last two by writing plain
 * boolean fields onto the unit. That is not enough for two reasons:
 *
 *  - the booleans are not part of the unit's canonical state, so a restored
 *    game and a lockstep peer cannot see them, and
 *  - the guard-area posture was never applied at all, because `guardMode`
 *    had already been decided when the unit spawned.
 *
 * This module is the authoritative model. It parses the authored ability
 * lists into a payload, and it derives the unit's ability state from the
 * unit's rank. The derivation is the important half: because the state is
 * derived from the rank and the authored lists, and the rank is already
 * part of the unit's fingerprint, two lockstep peers derive the same state
 * without exchanging it.
 */

/** The Ares abilities this module models. */
export const ARES_VETERAN_STATE_ABILITIES: readonly VeteranAbility[] = [
    VeteranAbility.CLOAK,
    VeteranAbility.GUARD_AREA,
    VeteranAbility.CRUSHER,
];

/**
 * The normalized ability payload of one TechnoType.
 *
 * The payload lists the ability names the content authored, keyed by the
 * rank that grants them. The names are the retail spellings, so a
 * verification report can show what the content wrote.
 */
export interface AresVeteranAbilityRules {
    /** The abilities the veteran rank grants. */
    readonly veteranAbilities: readonly string[];
    /** The abilities the elite rank grants. */
    readonly eliteAbilities: readonly string[];
    /** The Ares state abilities the type grants, by name. */
    readonly stateAbilities: readonly string[];
}

/** The retail spelling of an Ares ability, as the content writes it. */
const ABILITY_NAMES: ReadonlyMap<number, string> = new Map([
    [VeteranAbility.CLOAK, "CLOAK"],
    [VeteranAbility.GUARD_AREA, "GUARD_AREA"],
    [VeteranAbility.CRUSHER, "CRUSHER"],
]);

/** The reverse of `ABILITY_NAMES`. */
const ABILITY_VALUES: ReadonlyMap<string, VeteranAbility> = new Map(
    [...ABILITY_NAMES].map(([value, name]) => [name, value]),
);

interface IniSectionLike {
    entries?: Map<string, string | string[]>;
    has(key: string): boolean;
    getString?(key: string, defaultValue?: string): string;
    getArray?(key: string): string[];
}

/** The retail spellings the content may use for the three abilities. */
const SPELLINGS: ReadonlyMap<string, VeteranAbility> = new Map([
    ["CLOAK", VeteranAbility.CLOAK],
    ["GUARD_AREA", VeteranAbility.GUARD_AREA],
    ["GUARDAREA", VeteranAbility.GUARD_AREA],
    ["CRUSHER", VeteranAbility.CRUSHER],
]);

function readAbilityList(section: IniSectionLike, key: string): string[] {
    const raw = section.getArray?.(key);
    if (raw) {
        return raw.map(entry => entry.trim()).filter(Boolean);
    }
    const value = section.entries?.get(key);
    const text = Array.isArray(value) ? value.join(",") : String(value ?? "");
    return text.split(",").map(entry => entry.trim()).filter(Boolean);
}

/**
 * Parse the authored veteran and elite ability lists into the payload this
 * module models.
 *
 * The parser reads the ability names the content wrote, so the payload
 * reports the content's own spelling. Content that authors neither list
 * carries no Ares veterancy payload at all, which keeps a vanilla ruleset
 * free of it.
 */
export function parseAresVeteranAbilityRules(
    section: IniSectionLike | undefined,
): AresVeteranAbilityRules | undefined {
    if (!section) {
        return undefined;
    }
    const veteran = readAbilityList(section, "VeteranAbilities");
    const elite = readAbilityList(section, "EliteAbilities");
    if (veteran.length === 0 && elite.length === 0) {
        return undefined;
    }
    const stateAbilities = new Set<string>();
    for (const name of [...veteran, ...elite]) {
        const upper = name.toLocaleUpperCase("en-US");
        if (SPELLINGS.has(upper)) {
            stateAbilities.add(ABILITY_NAMES.get(SPELLINGS.get(upper)!)!);
        }
    }
    return {
        veteranAbilities: veteran,
        eliteAbilities: elite,
        stateAbilities: [...stateAbilities],
    };
}

/**
 * The state the abilities give a unit.
 *
 * `guardArea` is the unit's posture and `crusher` is what it may crush.
 * Both are simulation state: they change what the unit can do, so they
 * have to be part of the unit's canonical fingerprint.
 */
export interface AresVeteranAbilityState {
    /** Whether the unit holds its ground. */
    readonly guardArea: boolean;
    /** Whether the unit may crush what it drives over. */
    readonly crusher: boolean;
    /** Whether the unit has been granted a cloak it can use. */
    readonly cloak: boolean;
}

interface UnitLike {
    rules?: {
        veteranAbilities?: Set<VeteranAbility>;
        eliteAbilities?: Set<VeteranAbility>;
    };
    veteranLevel?: VeteranLevel;
    veteranTrait?: { hasVeteranAbility?(ability: VeteranAbility): boolean };
}

/**
 * Whether the unit's type grants the given ability at its current rank.
 *
 * Antares' `TechnoTypeExt::ExtData::HasAbility` keeps the veteran abilities
 * once the unit is elite: an elite unit has both the veteran set and the
 * elite set. The engine's `VeteranTrait.hasVeteranAbility` already models
 * that, so this asks the trait when there is one and otherwise falls back
 * to the type's own sets.
 */
export function hasAresVeteranAbility(
    unit: UnitLike | undefined,
    ability: VeteranAbility,
): boolean {
    if (!unit) {
        return false;
    }
    const trait = unit.veteranTrait;
    if (trait?.hasVeteranAbility) {
        return trait.hasVeteranAbility(ability) === true;
    }
    const level = unit.veteranLevel ?? VeteranLevel.None;
    const veteran = unit.rules?.veteranAbilities?.has(ability) === true;
    const elite = unit.rules?.eliteAbilities?.has(ability) === true;
    if (level >= VeteranLevel.Elite) {
        return veteran || elite;
    }
    return level === VeteranLevel.Veteran && veteran;
}

/**
 * Derive the unit's Ares ability state from the world.
 *
 * The derivation reads only the unit's rank and the authored ability
 * lists, both of which are already part of the unit's canonical state, so
 * the derived state cannot disagree between two lockstep peers.
 */
export function resolveAresVeteranAbilityState(
    unit: UnitLike | undefined,
): AresVeteranAbilityState {
    return {
        guardArea: hasAresVeteranAbility(unit, VeteranAbility.GUARD_AREA),
        crusher: hasAresVeteranAbility(unit, VeteranAbility.CRUSHER),
        cloak: hasAresVeteranAbility(unit, VeteranAbility.CLOAK),
    };
}

/**
 * Whether the unit's own type is a crusher.
 *
 * The retail `Crusher` key is a type property; the Ares `CRUSHER` veteran
 * ability grants the same power at a rank. A unit that has either may
 * crush.
 */
export function isAresCrusher(unit: { rules?: { crusher?: boolean } } | undefined): boolean {
    return unit?.rules?.crusher === true;
}

/**
 * The value of the `ABILITY_VALUES` map, exposed for the tests.
 */
export function getAresVeteranAbilityValue(name: string): VeteranAbility | undefined {
    return ABILITY_VALUES.get(name.toLocaleUpperCase("en-US"));
}
