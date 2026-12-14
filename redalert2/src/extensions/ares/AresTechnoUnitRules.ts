/**
 * Antares 3.0p1 TechnoType extension keys that the engine reads but did not
 * previously consume.
 *
 * The reference is the Antares 3.0p1 sources:
 *   src/Ext/TechnoType/Body.cpp   (parsing)
 *   src/Ext/Techno/Body.cpp        (self-healing, cloak, tiberium, crush)
 *   src/Ext/Techno/Hooks.*.cpp     (crash, ammo, passive acquisition)
 *   src/Ext/Building/Body.cpp      (clone facility kick-out)
 *   src/Misc/Locomotors.cpp         (fall rates)
 *
 * Every value here is data only: the module decides what was authored, not
 * what the runtime should do with it. Consumption happens in the traits and
 * rules that own each behaviour.
 */

export type AresUnitIniValue = string | string[];

export interface AresUnitSectionLike {
    entries: ReadonlyMap<string, AresUnitIniValue>;
}

/** Antares ranks a promotable value by the unit's veterancy rank. */
export type AresVeteranRank = "rookie" | "veteran" | "elite";

export interface AresPromotableValue {
    rookie: number;
    veteran: number;
    elite: number;
}

export interface AresSelfHealingRules {
    /**
     * Healing ticks per second. Antares converts the rate to a frame
     * interval of `rate * 900` frames, so the value behaves like the
     * retail `RepairRate`. Undefined means "use the global RepairRate".
     */
    rate?: number;
    /** Hit points restored per healing step, per veterancy rank. */
    amount: AresPromotableValue;
    /**
     * Fraction of maximum health the unit may recover to, per rank.
     * 1.0 means full health.
     */
    max: AresPromotableValue;
    /**
     * Frames the unit must stay out of combat before it heals again.
     * 0 means healing resumes immediately after taking damage.
     */
    combatDelay: number;
}

export interface AresCloakRules {
    /** Vox file played when the unit cloaks. */
    cloakSound?: string;
    /** Vox file played when the unit decloaks. */
    decloakSound?: string;
    /** Cloaking requires the building to be powered. */
    powered: boolean;
    /** A deployed infantry unit may not cloak while this is false. */
    deployed: boolean;
    /** Whether this type may cloak at all. */
    allowed: boolean;
    /** Number of discrete cloak stages; undefined means use the global value. */
    stages?: number;
}

export interface AresFallRateRules {
    /** Fall speed while the parachute animation is still running. */
    parachute: number;
    /** Fall speed once the parachute animation has finished. */
    noParachute: number;
    /** Maximum fall speed while parachuting; undefined uses the global value. */
    parachuteMax?: number;
    /** Maximum fall speed without a parachute; undefined uses the global value. */
    noParachuteMax?: number;
}

export interface AresTiberiumRules {
    /** The unit leaves no tiberium when it dies. */
    proof?: boolean;
    /** The unit leaves a tiberium pip behind when it dies. */
    remains?: boolean;
    /** The unit spills its stored tiberium when it is destroyed. */
    spill: boolean;
    /** Tiberium type the unit turns into when it dies. */
    transmogrify?: number;
}

export interface AresCarryallRules {
    /** Whether a carryall may lift this type; undefined means the default. */
    allowed?: boolean;
    /** Largest unit size a carryall may lift; undefined means no limit. */
    sizeLimit?: number;
}

export interface AresCloneRules {
    /** Whether a cloning facility may clone this type. */
    cloneable: boolean;
    /** BuildingType IDs of the cloning facilities that clone this type. */
    clonedAt: string[];
    /** The type a clone becomes; undefined means the type itself. */
    clonedAs?: string;
}

export interface AresCrashRules {
    /** Whether the aircraft may crash at all; undefined means yes. */
    crashable?: boolean;
    /** Whether the crashed unit spins while falling. */
    crashSpin: boolean;
    /** Frames between animation advances while the unit is airborne. */
    airRate?: number;
}

export interface AresOtherTechnoRules {
    /** The AI treats this civilian as an enemy. */
    civilianEnemy: boolean;
    /** Selection group this type belongs to; undefined means its own ID. */
    groupAs?: string;
    /** Name shown to enemies instead of the real name. */
    enemyUiName?: string;
    /** Turret rotation rate, overriding the type's ROT. */
    turretRot?: number;
    /** Factory plant speed multiplier for this type. */
    factoryPlantMultiplier: number;
    /** The unit is a bomb and drops with a parachute. */
    isBomb: boolean;
    /**
     * The infantry may sabotage the building it infiltrates. Consumed by the
     * building-keys agent's saboteur path; parsed here so the flag lives in
     * one place.
     */
    saboteur: boolean;
}

export interface AresPassiveAcquireRules {
    /** The unit may not passively acquire targets while guarding. */
    guard: boolean;
    /** The unit may not passively acquire targets while it can cloak. */
    cloak: boolean;
}

export interface AresReloadRules {
    /**
     * Reload rate in minutes, overriding the global `[General] ReloadRate`
     * for a unit docked in a repair facility. Antares reads this from the
     * TechnoType of the docked unit.
     */
    rate?: number;
    /** Hit points reloaded per reload step. */
    reloadAmount: number;
    /** Hit points reloaded per step while completely out of ammo. */
    emptyReloadAmount?: number;
    /** Ammo level at or below which the unit falls back to another weapon. */
    noAmmoAmount: number;
    /** Weapon index used when the unit has no ammo; -1 means none. */
    noAmmoWeapon: number;
}

export interface AresCrushRules {
    /** Whether the crusher keeps crushing while it moves onto its target. */
    aggressive: boolean;
    /** Extra damage dealt to the crushed victim, per veterancy rank. */
    damage: AresPromotableValue;
    /** Warhead used for the crush damage; undefined means the retail C4 warhead. */
    warhead?: string;
}

export interface AresBerserkRules {
    /** Rate-of-fire multiplier while berserk; undefined means the global value. */
    rofMultiplier?: number;
    /** Whether the unit can be berserked at all. */
    immune?: boolean;
}

export interface AresTechnoUnitRules {
    selfHealing: AresSelfHealingRules;
    cloak: AresCloakRules;
    fallRate: AresFallRateRules;
    tiberium: AresTiberiumRules;
    carryall: AresCarryallRules;
    clone: AresCloneRules;
    crash: AresCrashRules;
    other: AresOtherTechnoRules;
    passiveAcquire: AresPassiveAcquireRules;
    reload: AresReloadRules;
    crush: AresCrushRules;
    berserk: AresBerserkRules;
    /** Minimum infantry tech level that may assault a garrisoned building. */
    assaulterLevel: number;
}

/** Antares' defaults, taken from TechnoTypeExt::ExtData's constructor. */
export const ARES_DEFAULT_SELF_HEALING_AMOUNT = 1;
export const ARES_DEFAULT_SELF_HEALING_MAX = 1.0;
export const ARES_DEFAULT_RELOAD_AMOUNT = 1;
export const ARES_DEFAULT_NO_AMMO_AMOUNT = 0;
export const ARES_DEFAULT_NO_AMMO_WEAPON = -1;
export const ARES_DEFAULT_ASSAULTER_LEVEL = 0;
export const ARES_DEFAULT_FACTORY_PLANT_MULTIPLIER = 1.0;

function keyName(value: string): string {
    return value.trim().toLocaleLowerCase("en-US");
}

function firstScalar(value: AresUnitIniValue | undefined): string | undefined {
    const scalar = Array.isArray(value) ? value[0] : value;
    if (typeof scalar !== "string") return undefined;
    const result = scalar.trim();
    return result || undefined;
}

function findEntry(section: AresUnitSectionLike, expectedKey: string): AresUnitIniValue | undefined {
    const expected = keyName(expectedKey);
    let result: AresUnitIniValue | undefined;
    for (const [key, value] of section.entries) {
        if (keyName(key) === expected) result = value;
    }
    return result;
}

function hasEntry(section: AresUnitSectionLike, expectedKey: string): boolean {
    return findEntry(section, expectedKey) !== undefined;
}

function parseNumber(value: string | undefined, defaultValue: number): number {
    if (value === undefined || value.trim() === "") return defaultValue;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : defaultValue;
}

function parseOptionalNumber(value: string | undefined): number | undefined {
    if (value === undefined || value.trim() === "") return undefined;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
}

function parseBool(value: string | undefined, defaultValue = false): boolean {
    if (value === undefined) return defaultValue;
    const normalized = value.trim().toLocaleLowerCase("en-US");
    if (["yes", "true", "1", "on"].includes(normalized)) return true;
    if (["no", "false", "0", "off"].includes(normalized)) return false;
    return defaultValue;
}

function parseOptionalBool(value: string | undefined): boolean | undefined {
    if (value === undefined) return undefined;
    const normalized = value.trim().toLocaleLowerCase("en-US");
    if (["yes", "true", "1", "on"].includes(normalized)) return true;
    if (["no", "false", "0", "off"].includes(normalized)) return false;
    return undefined;
}

function parseCommaList(value: AresUnitIniValue | undefined): string[] {
    if (value === undefined) return [];
    return (Array.isArray(value) ? value : [value])
        .flatMap(item => item.split(","))
        .map(item => item.trim())
        .filter(Boolean);
}

/**
 * Antares' `Promotable<T>` reads a shared base flag first and then the
 * per-rank overrides. The base flag is the key with `%s` removed and a
 * trailing dot stripped, so `SelfHealing.%sAmount` reads `SelfHealing.Amount`
 * plus `SelfHealing.RookieAmount` / `VeteranAmount` / `EliteAmount`, while
 * `CrushDamage.%s` reads `CrushDamage` plus `CrushDamage.Rookie` and so on.
 */
function parsePromotable(
    section: AresUnitSectionLike,
    pattern: string,
    defaultValue: number,
): AresPromotableValue {
    const baseKey = pattern.replace("%s", "").replace(/\.$/, "");
    const base = parseOptionalNumber(firstScalar(findEntry(section, baseKey)));
    const rookie = parseOptionalNumber(firstScalar(findEntry(section, pattern.replace("%s", "Rookie"))));
    const veteran = parseOptionalNumber(firstScalar(findEntry(section, pattern.replace("%s", "Veteran"))));
    const elite = parseOptionalNumber(firstScalar(findEntry(section, pattern.replace("%s", "Elite"))));
    const shared = base ?? defaultValue;
    return {
        rookie: rookie ?? shared,
        veteran: veteran ?? shared,
        elite: elite ?? shared,
    };
}

export function selectAresPromotableValue(
    value: AresPromotableValue,
    rank: AresVeteranRank | number,
): number {
    if (rank === "elite") return value.elite;
    if (rank === "veteran") return value.veteran;
    if (rank === "rookie") return value.rookie;
    if (typeof rank === "number") {
        if (rank >= 2) return value.elite;
        if (rank >= 1) return value.veteran;
    }
    return value.rookie;
}

export function parseAresSelfHealingRules(section: AresUnitSectionLike): AresSelfHealingRules {
    return {
        rate: parseOptionalNumber(firstScalar(findEntry(section, "SelfHealing.Rate"))),
        amount: parsePromotable(section, "SelfHealing.%sAmount", ARES_DEFAULT_SELF_HEALING_AMOUNT),
        max: parsePromotable(section, "SelfHealing.%sMax", ARES_DEFAULT_SELF_HEALING_MAX),
        combatDelay: parseNumber(firstScalar(findEntry(section, "SelfHealing.CombatDelay")), 0),
    };
}

export function parseAresCloakRules(section: AresUnitSectionLike): AresCloakRules {
    return {
        cloakSound: firstScalar(findEntry(section, "CloakSound")),
        decloakSound: firstScalar(findEntry(section, "DecloakSound")),
        powered: parseBool(firstScalar(findEntry(section, "Cloakable.Powered")), false),
        deployed: parseBool(firstScalar(findEntry(section, "Cloakable.Deployed")), false),
        allowed: parseBool(firstScalar(findEntry(section, "Cloakable.Allowed")), true),
        stages: parseOptionalNumber(firstScalar(findEntry(section, "Cloakable.Stages"))),
    };
}

export function parseAresFallRateRules(section: AresUnitSectionLike): AresFallRateRules {
    return {
        parachute: parseNumber(firstScalar(findEntry(section, "FallRate.Parachute")), 1),
        noParachute: parseNumber(firstScalar(findEntry(section, "FallRate.NoParachute")), 1),
        parachuteMax: parseOptionalNumber(firstScalar(findEntry(section, "FallRate.ParachuteMax"))),
        noParachuteMax: parseOptionalNumber(firstScalar(findEntry(section, "FallRate.NoParachuteMax"))),
    };
}

export function parseAresTiberiumRules(section: AresUnitSectionLike): AresTiberiumRules {
    return {
        proof: parseOptionalBool(firstScalar(findEntry(section, "TiberiumProof"))),
        remains: parseOptionalBool(firstScalar(findEntry(section, "TiberiumRemains"))),
        spill: parseBool(firstScalar(findEntry(section, "TiberiumSpill")), false),
        transmogrify: parseOptionalNumber(firstScalar(findEntry(section, "TiberiumTransmogrify"))),
    };
}

export function parseAresCarryallRules(section: AresUnitSectionLike): AresCarryallRules {
    return {
        allowed: parseOptionalBool(firstScalar(findEntry(section, "Carryall.Allowed"))),
        sizeLimit: parseOptionalNumber(firstScalar(findEntry(section, "Carryall.SizeLimit"))),
    };
}

export function parseAresCloneRules(section: AresUnitSectionLike): AresCloneRules {
    const clonedAs = firstScalar(findEntry(section, "ClonedAs"));
    return {
        cloneable: parseBool(firstScalar(findEntry(section, "Cloneable")), true),
        clonedAt: parseCommaList(findEntry(section, "ClonedAt")),
        clonedAs: clonedAs && keyName(clonedAs) !== "none" ? clonedAs : undefined,
    };
}

export function parseAresCrashRules(section: AresUnitSectionLike): AresCrashRules {
    return {
        crashable: parseOptionalBool(firstScalar(findEntry(section, "Crashable"))),
        crashSpin: parseBool(firstScalar(findEntry(section, "CrashSpin")), true),
        airRate: parseOptionalNumber(firstScalar(findEntry(section, "AirRate"))),
    };
}

export function parseAresOtherTechnoRules(section: AresUnitSectionLike): AresOtherTechnoRules {
    const groupAs = firstScalar(findEntry(section, "GroupAs"));
    const enemyUiName = firstScalar(findEntry(section, "EnemyUIName"));
    return {
        civilianEnemy: parseBool(firstScalar(findEntry(section, "CivilianEnemy")), false),
        groupAs: groupAs && keyName(groupAs) !== "none" ? groupAs : undefined,
        enemyUiName: enemyUiName && keyName(enemyUiName) !== "none" ? enemyUiName : undefined,
        turretRot: parseOptionalNumber(firstScalar(findEntry(section, "TurretROT"))),
        factoryPlantMultiplier: parseNumber(
            firstScalar(findEntry(section, "FactoryPlant.Multiplier")),
            ARES_DEFAULT_FACTORY_PLANT_MULTIPLIER,
        ),
        isBomb: parseBool(firstScalar(findEntry(section, "IsBomb")), false),
        saboteur: parseBool(firstScalar(findEntry(section, "Saboteur")), false),
    };
}

export function parseAresPassiveAcquireRules(section: AresUnitSectionLike): AresPassiveAcquireRules {
    return {
        guard: parseBool(firstScalar(findEntry(section, "CanPassiveAquire.Guard")), true),
        cloak: parseBool(firstScalar(findEntry(section, "CanPassiveAquire.Cloak")), true),
    };
}

export function parseAresReloadRules(section: AresUnitSectionLike): AresReloadRules {
    return {
        rate: parseOptionalNumber(firstScalar(findEntry(section, "ReloadRate"))),
        reloadAmount: parseNumber(
            firstScalar(findEntry(section, "ReloadAmount")),
            ARES_DEFAULT_RELOAD_AMOUNT,
        ),
        emptyReloadAmount: parseOptionalNumber(firstScalar(findEntry(section, "EmptyReloadAmount"))),
        noAmmoAmount: parseNumber(
            firstScalar(findEntry(section, "NoAmmoAmount")),
            ARES_DEFAULT_NO_AMMO_AMOUNT,
        ),
        noAmmoWeapon: parseNumber(
            firstScalar(findEntry(section, "NoAmmoWeapon")),
            ARES_DEFAULT_NO_AMMO_WEAPON,
        ),
    };
}

export function parseAresCrushRules(section: AresUnitSectionLike): AresCrushRules {
    const warhead = firstScalar(findEntry(section, "CrushDamage.Warhead"));
    return {
        aggressive: parseBool(firstScalar(findEntry(section, "OmniCrusher.Aggressive")), true),
        damage: parsePromotable(section, "CrushDamage.%s", 0),
        warhead: warhead && keyName(warhead) !== "none" ? warhead : undefined,
    };
}

export function parseAresBerserkRules(section: AresUnitSectionLike): AresBerserkRules {
    return {
        rofMultiplier: parseOptionalNumber(firstScalar(findEntry(section, "Berserk.ROFMultiplier"))),
        immune: parseOptionalBool(firstScalar(findEntry(section, "ImmuneToBerserk"))),
    };
}

export function parseAresTechnoUnitRules(section: AresUnitSectionLike): AresTechnoUnitRules {
    return {
        selfHealing: parseAresSelfHealingRules(section),
        cloak: parseAresCloakRules(section),
        fallRate: parseAresFallRateRules(section),
        tiberium: parseAresTiberiumRules(section),
        carryall: parseAresCarryallRules(section),
        clone: parseAresCloneRules(section),
        crash: parseAresCrashRules(section),
        other: parseAresOtherTechnoRules(section),
        passiveAcquire: parseAresPassiveAcquireRules(section),
        reload: parseAresReloadRules(section),
        crush: parseAresCrushRules(section),
        berserk: parseAresBerserkRules(section),
        assaulterLevel: parseNumber(
            firstScalar(findEntry(section, "Assaulter.Level")),
            ARES_DEFAULT_ASSAULTER_LEVEL,
        ),
    };
}

/**
 * Whether the section authors any of the keys this module owns. Used to keep
 * the parsed data off ordinary retail types, so the vanilla path is untouched.
 */
export function hasAresTechnoUnitFields(section: AresUnitSectionLike): boolean {
    for (const key of section.entries.keys()) {
        const normalized = keyName(key);
        if (ARES_TECHNO_UNIT_KEYS.some(candidate => candidate(normalized))) {
            return true;
        }
    }
    return false;
}

/**
 * The retail misspelling of "Aquire" is intentional and must be matched
 * exactly; the alternative spelling is accepted as well so content that
 * spells it correctly still works.
 */
function isPassiveAcquireKey(normalized: string): boolean {
    return normalized === "canpassiveaquire.guard" ||
        normalized === "canpassiveaquire.cloak" ||
        normalized === "canpassiveacquire.guard" ||
        normalized === "canpassiveacquire.cloak";
}

const ARES_TECHNO_UNIT_KEYS: ((normalized: string) => boolean)[] = [
    (key) => key.startsWith("selfhealing."),
    (key) => key === "cloaksound" || key === "decloaksound",
    (key) => key.startsWith("cloakable."),
    (key) => key.startsWith("fallrate."),
    (key) => key === "tiberiumproof" || key === "tiberiumremains" ||
        key === "tiberiumspill" || key === "tiberiumtransmogrify",
    (key) => key.startsWith("carryall."),
    (key) => key === "cloneable" || key === "clonedat" || key === "clonedas",
    (key) => key === "crashable" || key === "crashspin" || key === "airrate",
    (key) => key === "civilianenemy" || key === "groupas" || key === "enemyuiname" ||
        key === "turretrot" || key === "factoryplant.multiplier" || key === "isbomb" ||
        key === "saboteur",
    isPassiveAcquireKey,
    (key) => key === "reloadamount" || key === "emptyreloadamount" ||
        key === "noammoamount" || key === "noammoweapon" || key === "reloadrate",
    (key) => key === "omnicrusher.aggressive" || key.startsWith("crushdamage"),
    (key) => key === "berserk.rofmultiplier" || key === "immunetoberserk",
    (key) => key === "assaulter.level",
];

export function hasAresTechnoUnitField(section: AresUnitSectionLike, key: string): boolean {
    const normalized = keyName(key);
    return ARES_TECHNO_UNIT_KEYS.some(candidate => candidate(normalized));
}

export { hasEntry as hasAresTechnoUnitEntry };

/**
 * Antares `FactoryPlant.Multiplier` scales how strongly the house's
 * production bonus applies to a type.
 *
 * Antares computes the effective cost multiplier as
 *
 *     bonus  = 1.0 - <the house's cost multiplier for this category>
 *     mult   = 1.0 - bonus * FactoryPlant_Multiplier
 *
 * so a multiplier of 1 keeps the house's bonus at full strength and a
 * multiplier of 0 removes it entirely. The engine has no per-house cost
 * multipliers, so the bonus is 0 and the authored multiplier only ever
 * scales the type's own cost. Content that authors the key therefore gets a
 * proportionally cheaper (or, with a negative value, more expensive) type,
 * and content that does not author it keeps the retail cost.
 */
export function resolveAresFactoryPlantCost(type: { cost?: number; aresUnit?: AresTechnoUnitRules } | undefined, house?: any): number {
    const baseCost = Number(type?.cost ?? 0);
    if (!Number.isFinite(baseCost)) {
        return 0;
    }
    const multiplier = type?.aresUnit?.other.factoryPlantMultiplier;
    if (multiplier === undefined || multiplier === ARES_DEFAULT_FACTORY_PLANT_MULTIPLIER) {
        return baseCost;
    }
    const bonus = 1.0 - resolveAresHouseCostMultiplier(type, house);
    const effective = 1.0 - bonus * multiplier;
    return Math.max(0, Math.floor(baseCost * effective));
}

/**
 * The house's cost multiplier for the category of the given type. The
 * engine has no per-house cost modifiers, so this is always 1.
 */
function resolveAresHouseCostMultiplier(type: any, house: any): number {
    const mult = house?.country?.rules?.aresFactoryPlantCostMult;
    return typeof mult === "number" && Number.isFinite(mult) ? mult : 1;
}

/**
 * Antares `TurretROT`: the turret rotation rate of a type, overriding its
 * ROT. Antares stores the value in the same 0..255 rotation units the
 * retail ROT uses, so it is converted to degrees per tick the same way.
 *
 * Undefined means the type's own ROT applies.
 */
export function resolveAresTurretRot(rules: { rot?: number; aresUnit?: AresTechnoUnitRules } | undefined): number | undefined {
    const authored = rules?.aresUnit?.other.turretRot;
    if (authored === undefined || !Number.isFinite(authored)) {
        return undefined;
    }
    return (authored / 256) * 360;
}

/**
 * Antares `ImmuneToBerserk`: the type cannot be berserked. Undefined means
 * the type can be berserked, like the retail engine.
 */
export function isAresImmuneToBerserk(rules: { aresUnit?: AresTechnoUnitRules } | undefined): boolean {
    return rules?.aresUnit?.berserk.immune === true;
}

/**
 * Antares `IsBomb`: the type is a bomb. Antares marks such an object with
 * the retail `IsABomb` flag, which makes it detonate when it reaches the
 * ground after a paradrop.
 */
export function isAresBombType(rules: { aresUnit?: AresTechnoUnitRules } | undefined): boolean {
    return rules?.aresUnit?.other.isBomb === true;
}

/**
 * Antares `CivilianEnemy`: the AI treats this civilian as an enemy.
 */
export function isAresCivilianEnemy(rules: { aresUnit?: AresTechnoUnitRules } | undefined): boolean {
    return rules?.aresUnit?.other.civilianEnemy === true;
}

/**
 * Antares `GroupAs`: the selection group a type belongs to. Antares compares
 * the group IDs case-insensitively; a type without an authored group uses
 * its own ID.
 */
export function resolveAresSelectionGroupId(object: { rules?: { name?: string; aresUnit?: AresTechnoUnitRules } }): string {
    const groupAs = object.rules?.aresUnit?.other.groupAs;
    if (groupAs) {
        return groupAs;
    }
    return object.rules?.name ?? "";
}

/**
 * Antares `Crashable`: whether the type may crash when it is destroyed in
 * the air. Antares defaults this to yes; `Crashable=no` makes the unit die
 * where it is instead of crashing.
 */
export function isAresCrashableType(rules: { aresUnit?: AresTechnoUnitRules } | undefined): boolean {
    return rules?.aresUnit?.crash.crashable !== false;
}

/**
 * Antares `CrashSpin`: whether the unit spins while it crashes. Antares
 * defaults this to yes.
 */
export function isAresCrashSpinEnabled(rules: { aresUnit?: AresTechnoUnitRules } | undefined): boolean {
    return rules?.aresUnit?.crash.crashSpin !== false;
}

/**
 * Antares `AirRate`: the number of frames between two animation advances
 * while the unit is airborne. Undefined means the animation advances every
 * frame, like the retail engine.
 */
export function getAresAirRate(rules: { aresUnit?: AresTechnoUnitRules } | undefined): number | undefined {
    const rate = rules?.aresUnit?.crash.airRate;
    if (rate === undefined || !Number.isFinite(rate) || rate <= 0) {
        return undefined;
    }
    return Math.trunc(rate);
}

/**
 * The Antares cloak rules of a TechnoType, or undefined when the type
 * authors none of the `Cloakable.*` keys. Used by the runtime to decide
 * whether the extra cloak restrictions apply.
 */
export function resolveAresCloakRules(
    rules: { aresUnit?: AresTechnoUnitRules } | undefined,
): AresCloakRules | undefined {
    return rules?.aresUnit?.cloak;
}
