import { SuperWeaponType } from "@/game/type/SuperWeaponType";
import { normalizeAresCameoPalette } from "@/extensions/ares/AresPcxCameos";

/**
 * Ares superweapon type names which are not represented by the vanilla
 * numeric SuperWeaponType enum.  Keep this list data-driven: the rules parser
 * must retain a custom type instead of silently converting it to a vanilla
 * effect.
 */
export const ARES_SUPER_WEAPON_TYPES = [
    "GenericWarhead",
    "UnitDelivery",
    "Firestorm",
    "HunterSeeker",
    "DropPod",
    "EMPulse",
    "Battery",
    "SonarPulse",
    "ChronoWarp",
] as const;

export type AresSuperWeaponType = typeof ARES_SUPER_WEAPON_TYPES[number];

export function isAresSuperWeaponTargetType(rules: any): boolean {
    if (rules?.type !== undefined) return true;
    const extensionType = normalize(String(rules?.ares?.extensionType ?? ""));
    return ARES_SUPER_WEAPON_TYPES.some((type) => normalize(type) === extensionType);
}

interface IniSectionLike {
    entries: Map<string, string | string[]>;
}

function normalize(value: string): string {
    return value.trim().toLocaleLowerCase("en-US");
}

function scalar(value: string | string[] | undefined): string | undefined {
    if (Array.isArray(value)) return value[0]?.trim() || undefined;
    const text = value?.trim();
    return text || undefined;
}

function findEntry(section: IniSectionLike, key: string): string | string[] | undefined {
    const expected = normalize(key);
    for (const [actual, value] of section.entries) {
        if (normalize(actual) === expected) return value;
    }
    return undefined;
}

function getString(section: IniSectionLike, key: string): string | undefined {
    return scalar(findEntry(section, key));
}

function getNumber(section: IniSectionLike, key: string): number | undefined {
    const text = getString(section, key);
    if (text === undefined) return undefined;
    const value = text.endsWith("%") ? Number(text.slice(0, -1)) / 100 : Number(text);
    return Number.isFinite(value) ? value : undefined;
}

function getBool(section: IniSectionLike, key: string): boolean | undefined {
    const text = getString(section, key)?.toLocaleLowerCase("en-US");
    if (text === undefined) return undefined;
    if (["yes", "true", "1", "on"].includes(text)) return true;
    if (["no", "false", "0", "off"].includes(text)) return false;
    return undefined;
}

function getArray(section: IniSectionLike, key: string): string[] | undefined {
    const value = findEntry(section, key);
    if (value === undefined) return undefined;
    const values = Array.isArray(value) ? value : value.split(",");
    const result = values.flatMap(item => item.split(",")).map(item => item.trim()).filter(Boolean);
    return result.length ? result : [];
}

function getNumberArray(section: IniSectionLike, key: string): number[] | undefined {
    const values = getArray(section, key);
    if (values === undefined) return undefined;
    const numbers = values.map(value => value.endsWith("%") ? Number(value.slice(0, -1)) / 100 : Number(value));
    return numbers.every(Number.isFinite) ? numbers : undefined;
}

function parseVanillaType(value: string | undefined): SuperWeaponType | undefined {
    if (!value) return undefined;
    const expected = normalize(value);
    for (const [name, enumValue] of Object.entries(SuperWeaponType)) {
        // Numeric reverse-mapping entries are not names.
        if (/^\d+$/.test(name)) continue;
        if (normalize(name) === expected) return enumValue as SuperWeaponType;
    }
    return undefined;
}

function parseExtensionType(value: string | undefined): AresSuperWeaponType | undefined {
    if (!value) return undefined;
    return ARES_SUPER_WEAPON_TYPES.find(type => normalize(type) === normalize(value));
}

const EXTENSION_PREFIXES = [
    "sw.",
    "deliver.",
    "droppod.",
    "empulse.",
    "battery.",
    "hunterseeker.",
    "firestorm.",
    "genericwarhead.",
    "chronowarp.",
    "chronosphere.",
    "nuke.",
    "dominator.",
    "protect.",
    "mutate.",
    "paradrop.",
    "spyplane.",
    "sidebarpcx",
    "sonarpulse.",
    "eva.",
    "message.",
    "text.",
    "light.",
    "lightning.",
    "droppodweapon",
    "droppodtrailer",
    "money.",
    "usechargedrain",
] as const;

function collectExtensionEntries(section: IniSectionLike): ReadonlyMap<string, string | string[]> {
    const entries = new Map<string, string | string[]>();
    for (const [key, value] of section.entries) {
        const normalized = normalize(key);
        if (EXTENSION_PREFIXES.some(prefix => normalized.startsWith(prefix)) || normalized === "usechargedrain") {
            entries.set(key, Array.isArray(value) ? [...value] : value);
        }
    }
    return entries;
}

export interface AresSuperWeaponDefinition {
    /** The original Type= value, case-preserved for diagnostics. */
    typeId?: string;
    /** Parsed only when the type is one of Ares' non-vanilla handlers. */
    extensionType?: AresSuperWeaponType;

    swDamage?: number;
    swWarhead?: string;
    nukePayload?: string;
    nukeSiloLaunch?: boolean;
    /**
     * `Nuke.TakeOff`: the animation the missile plays as it leaves the silo.
     * Antares reads it into the nuke handler and plays it at the launch
     * site, before the missile climbs away.
     */
    nukeTakeOff?: string;
    /**
     * `Nuke.PsiWarning`: the animation played on the target cell to warn
     * that a psionic strike is incoming. Antares defaults it to `PSIWARN`.
     */
    nukePsiWarning?: string;
    /** Ares uses this to make a manual/auto-fired SW use its AI selector. */
    swUseAITargeting?: boolean;
    swAITargeting?: string;
    swAITargetingType?: string;
    swAITargetingConstraints?: string;
    swAITargetingPreference?: string;
    swAffectsHouse?: string;
    swAffectsTarget?: string;
    swRequiresTarget?: string;
    /** Whether manual/AI activation may target the player's unexplored shroud. */
    swFireIntoShroud?: boolean;
    /** Automatically launch for human owners using the configured AI targeter. */
    swAutoFire?: boolean;
    /** When AutoFire is enabled, whether the owning human may click-launch it. */
    swManualFire?: boolean;
    /** Raw legacy flag retained for provenance; Ares handlers decide whether it applies. */
    swUseChargeDrain?: boolean;
    /** Ares forces charge-drain timing for the Firestorm and Battery handlers. */
    useChargeDrain?: boolean;
    swUnstoppable?: boolean;
    swAIRequiresTarget?: string;
    swAIRequiresHouse?: string;
    swRangeMinimum?: number;
    swRangeMaximum?: number;
    swRange?: number[];
    /** TechnoTypes that can designate the selected target for this SW. */
    swDesignators?: string[];
    /** Allow any owned TechnoType to designate the selected target. */
    swAnyDesignator?: boolean;
    /** Enemy TechnoTypes that can inhibit target areas for this SW. */
    swInhibitors?: string[];
    /** Allow any enemy TechnoType to inhibit a launch site. */
    swAnyInhibitor?: boolean;
    swMaxCount?: number;
    swDeferment?: number;
    lightningDuration?: number;
    lightningHitDelay?: number;
    lightningScatterDelay?: number;
    lightningScatterCount?: number;
    lightningSeparation?: number;
    lightningRadarOutage?: number;
    lightningRadarOutageAffects?: string;
    /** Type=LightningStorm: bypass LightningRod attraction and damage scaling. */
    lightningIgnoreLightningRod?: boolean;
    /**
     * `Lightning.Clouds`: the cloud animations the storm manifests. Antares
     * picks one of them at random when the storm starts.
     */
    lightningClouds?: string[];
    /**
     * `Lightning.Bolts`: the bolt animations the storm strikes with. Antares
     * picks one of them at random for each strike.
     */
    lightningBolts?: string[];
    /**
     * `Lightning.Debris`: the debris animations the storm scatters. Antares
     * picks one of them at random for each strike.
     */
    lightningDebris?: string[];
    /**
     * `Lightning.DebrisMin`/`Lightning.DebrisMax`: how many debris pieces a
     * strike leaves behind. Antares defaults them to 2 and 4.
     */
    lightningDebrisMin?: number;
    lightningDebrisMax?: number;
    /**
     * `Lightning.BoltExplosion`: the explosion animation that plays where a
     * bolt hits the ground.
     */
    lightningBoltExplosion?: string;
    /**
     * `Lightning.CloudHeight`: the height the clouds are drawn at. A negative
     * value means "infer it from the bolt art", as in Antares.
     */
    lightningCloudHeight?: number;
    /**
     * `Lightning.Sounds`: the sounds the storm plays.
     */
    lightningSounds?: string[];
    /**
     * `Lightning.PrintText`: whether the storm prints a text message.
     */
    lightningPrintText?: boolean;
    swActivationSound?: string;
    swCursor?: string;
    swNoCursor?: string;
    swChargeToDrainRatio?: number;
    /** Explicit second-stage superweapon selected after the source click. */
    swPostDependent?: string;
    swRequiresHouse?: string;
    swInitialReady?: boolean;
    swVirtualCharge?: boolean;
    swGroup?: number;
    swCreateRadarEvent?: boolean;
    swShowCameo?: boolean;
    swTimerVisibility?: string;
    swAnimation?: string;
    swAnimationHeight?: number;
    swAnimationVisibility?: string;
    swSound?: string;
    /** Ares PCX sidebar asset; absent means the legacy SidebarImage is used. */
    sidebarPcx?: string;
    sidebarPalette: string;
    /** Chronosphere.ReconsiderBuildings; absent means the Ares default. */
    chronosphereReconsiderBuildings?: boolean;
    /** Chronosphere.KillOrganic; absent means the Ares default. */
    chronosphereKillOrganic?: boolean;
    /** Chronosphere.KillTeleporters; absent means the Ares default. */
    chronosphereKillTeleporters?: boolean;
    /** Chronosphere.AffectsIronCurtain; absent means the Ares default. */
    chronosphereAffectsIronCurtain?: boolean;
    /** Chronosphere.AffectsUnwarpable; absent means the Ares default. */
    chronosphereAffectsUnwarpable?: boolean;
    /** Chronosphere.AffectsUndeployable; absent means the Ares default. */
    chronosphereAffectsUndeployable?: boolean;
    /** Chronosphere.BlowUnplaceable; absent means the Ares default. */
    chronosphereBlowUnplaceable?: boolean;
    /** Chronosphere.KillCargo; absent means the Ares default. */
    chronosphereKillCargo?: boolean;
    /**
     * `Chronosphere.BlastSrc`: the animation played at the source cell when
     * the chrono warp completes.
     */
    chronosphereBlastSrc?: string;
    /**
     * `Chronosphere.BlastDest`: the animation played at the destination cell
     * when the chrono warp completes.
     */
    chronosphereBlastDest?: string;
    /**
     * `Mutate.IgnoreCyborg`: cyborg infantry are not mutated.
     */
    mutateIgnoreCyborg?: boolean;
    /**
     * `Mutate.IgnoreNotHuman`: non-human infantry are not mutated.
     */
    mutateIgnoreNotHuman?: boolean;
    /**
     * `Mutate.KillNatural`: natural infantry are killed instead of mutated.
     */
    mutateKillNatural?: boolean;
    /**
     * `ParaDrop.Aircraft`: the aircraft that delivers this country's
     * paradrop squad.
     */
    paraDropAircraft?: string;
    /**
     * `ParaDrop.Types`: the infantry types this country's paradrop delivers.
     */
    paraDropTypes?: string[];
    /**
     * `ParaDrop.Num`: how many of each paradrop type are delivered.
     */
    paraDropNum?: number;

    dominatorFirstAnim?: string;
    dominatorFirstAnimHeight?: number;
    dominatorSecondAnim?: string;
    dominatorSecondAnimHeight?: number;
    dominatorFireAtPercentage?: number;
    dominatorControlAnim?: string;
    /**
     * `Dominator.Capture`: whether the dominator converts the units it
     * captures into its own. Antares defaults it to yes.
     */
    dominatorCapture?: boolean;
    /**
     * `Dominator.Captures`: the plural spelling some content uses for the
     * same switch. It is read as an alias of `Dominator.Capture`, so a mod
     * that authors either spelling gets the same behaviour.
     */
    dominatorCaptures?: boolean;
    dominatorRipple?: boolean;
    dominatorCaptureMindControlled?: boolean;
    dominatorCapturePermaMindControlled?: boolean;
    dominatorCaptureImmuneToPsionics?: boolean;
    dominatorPermanentCapture?: boolean;

    protectDuration?: number;
    protectPowerOutage?: number;
    protectPlayFadeSoundTime?: number;
    specialSound?: string;

    /** Shared Ares availability/grant fields. */
    requiredHouses?: string[];
    forbiddenHouses?: string[];
    /** Original singular AuxBuilding is evaluated independently of the Ares list. */
    legacyAuxBuilding?: string;
    auxBuildings?: string[];
    negBuildings?: string[];
    allowPlayer?: boolean;
    allowAI?: boolean;
    shots?: number;
    alwaysGranted?: boolean;

    /** Credits added to (positive) or removed from (negative) on launch. */
    moneyAmount?: number;
    /** Parsed for diagnostics; runtime charge-drain support is separate. */
    moneyDrainAmount?: number;
    /** Parsed for diagnostics; runtime charge-drain support is separate. */
    moneyDrainDelay?: number;

    evaDetected?: string;
    evaReady?: string;
    evaActivated?: string;
    /** EVA line played when the player is impatient and the weapon is not ready. */
    evaImpatient?: string;
    /** EVA line played when the player cannot afford the weapon. */
    evaInsufficientFunds?: string;
    /** EVA line played when the weapon asks the player to pick a target. */
    evaSelectTarget?: string;
    /** Ares message labels, displayed at the corresponding lifecycle stage. */
    messageDetected?: string;
    messageReady?: string;
    messageLaunch?: string;
    messageActivate?: string;
    messageAbort?: string;
    messageInsufficientFunds?: string;
    messageCannotFire?: string;
    messageFirerColor?: boolean;
    messageColor?: string;
    /** Sidebar overlay text while the weapon is preparing to fire. */
    textPreparing?: string;
    /** Sidebar overlay text while the weapon is held. */
    textHold?: string;
    textReady?: string;
    textCharging?: string;
    textActive?: string;

    /** Temporary primary-superweapon lighting override. */
    lightEnabled?: boolean;
    lightAmbient?: number;
    lightRed?: number;
    lightGreen?: number;
    lightBlue?: number;

    deliverTypes?: string[];
    deliverOwner?: string;
    deliverBaseNormal?: boolean;

    sonarPulseDelay?: number;

    dropPodTypes?: string[];
    dropPodVeterancy?: number;
    dropPodMinimum?: number;
    dropPodMaximum?: number;
    dropPodWeapon?: string;
    dropPodTrailer?: string;

    hunterSeekerBuildings?: string[];
    hunterSeekerType?: string;
    hunterSeekerRandomOnly?: boolean;

    empulseCannons?: string[];
    empulseTargetSelf?: boolean;
    empulseLinked?: boolean;
    empulsePulseBall?: string;
    empulsePulseDelay?: number;

    batteryPower?: number;
    batteryOverpower?: string[];
    batteryKeepOnline?: string[];

    /**
     * Preserve all Ares-prefixed values, including fields not yet modeled by
     * the runtime.  This makes compatibility diagnostics lossless and gives
     * future handlers a single normalized source to extend.
     */
    extensionEntries: ReadonlyMap<string, string | string[]>;
}

export interface AresLightningStormSettings {
    readonly duration?: number;
    readonly hitDelay?: number;
    readonly scatterDelay?: number;
    readonly separation?: number;
    readonly scatterCount?: number;
    readonly damage?: number;
    readonly warhead?: string;
    readonly radarOutage?: number;
    readonly radarOutageAffects?: string;
    /** The authored cloud animations; absent means the vanilla set. */
    readonly clouds?: readonly string[];
    /** The authored bolt animations; absent means the vanilla set. */
    readonly bolts?: readonly string[];
    /** The authored debris animations; absent means no debris. */
    readonly debris?: readonly string[];
    /** The minimum number of debris pieces a strike leaves behind. */
    readonly debrisMin?: number;
    /** The maximum number of debris pieces a strike leaves behind. */
    readonly debrisMax?: number;
    /** The explosion animation that plays where a bolt hits the ground. */
    readonly boltExplosion?: string;
    /** The height the clouds are drawn at; negative means "infer it". */
    readonly cloudHeight?: number;
    /** The sounds the storm plays. */
    readonly sounds?: readonly string[];
    /** Scoped legacy strike cue, separate from Ares definition admission. */
    readonly npatchSounds?: readonly string[];
    /** Whether the storm prints a text message. */
    readonly printText?: boolean;
}

export function createAresLightningStormSettings(
    definition?: AresSuperWeaponDefinition,
    npatchSounds?: readonly string[],
): Readonly<AresLightningStormSettings> {
    return Object.freeze({
        duration: definition?.lightningDuration,
        hitDelay: definition?.lightningHitDelay,
        scatterDelay: definition?.lightningScatterDelay,
        separation: definition?.lightningSeparation,
        scatterCount: definition?.lightningScatterCount,
        damage: definition?.swDamage,
        warhead: definition?.swWarhead,
        radarOutage: definition?.lightningRadarOutage,
        radarOutageAffects: definition?.lightningRadarOutageAffects,
        clouds: definition?.lightningClouds,
        bolts: definition?.lightningBolts,
        debris: definition?.lightningDebris,
        debrisMin: definition?.lightningDebrisMin,
        debrisMax: definition?.lightningDebrisMax,
        boltExplosion: definition?.lightningBoltExplosion,
        cloudHeight: definition?.lightningCloudHeight,
        sounds: definition?.lightningSounds,
        ...(npatchSounds?.length ? { npatchSounds: Object.freeze(npatchSounds.slice()) } : {}),
        printText: definition?.lightningPrintText,
    });
}

export interface SuperWeaponIdentity {
    index: number;
    type?: SuperWeaponType;
    typeId?: string;
    name?: string;
}

/**
 * Resolve the action/network identity for a superweapon.  Vanilla callers
 * historically supplied the numeric Type= enum; UI and serialized actions
 * use the authored list index so custom Ares types do not collide with a
 * vanilla enum value.
 */
export function resolveSuperWeaponActivationId(
    rules: Iterable<SuperWeaponIdentity>,
    selector: SuperWeaponType | string | number,
): number | undefined {
    if (selector === undefined || selector === null) return undefined;
    const entries = [...rules];
    if (typeof selector === "string") {
        const normalized = normalize(selector);
        return entries.find(rule => normalize(rule.name ?? "") === normalized || normalize(rule.typeId ?? "") === normalized)?.index;
    }
    const byVanillaType = entries.find(rule => rule.type === selector);
    return byVanillaType?.index ?? entries.find(rule => rule.index === selector)?.index;
}

function isMeaningful(definition: AresSuperWeaponDefinition): boolean {
    const type = normalize(definition.typeId ?? "");
    return !!definition.extensionType ||
        definition.extensionEntries.size > 0 || !!definition.legacyAuxBuilding ||
        type === "psychicdominator" ||
        type === "forceshield";
}

/**
 * Parse Ares superweapon fields without assigning custom types a vanilla
 * numeric enum value.  The runtime deliberately consumes this as a separate
 * capability layer; until a handler is registered, a custom type remains
 * visible to diagnostics instead of being mis-executed as another weapon.
 */
export function parseAresSuperWeaponDefinition(section: IniSectionLike): AresSuperWeaponDefinition | undefined {
    const typeId = getString(section, "Type");
    const type = normalize(typeId ?? "");
    const extensionType = parseExtensionType(typeId);
    const damageText = getString(section, "SW.Damage");
    const swDamage = getNumber(section, "SW.Damage") ??
        (type === "psychicdominator" && damageText && /^(?:none|null)$/i.test(damageText.trim()) ? 0 : undefined);
    const definition: AresSuperWeaponDefinition = {
        typeId,
        extensionType,
        swDamage,
        swWarhead: getString(section, "SW.Warhead"),
        nukePayload: getString(section, "Nuke.Payload"),
        nukeSiloLaunch: getBool(section, "Nuke.SiloLaunch"),
        nukeTakeOff: getString(section, "Nuke.TakeOff"),
        nukePsiWarning: getString(section, "Nuke.PsiWarning"),
        swUseAITargeting: getBool(section, "SW.UseAITargeting"),
        swAITargeting: getString(section, "SW.AITargeting") ?? getString(section, "SW.AITargetingType"),
        swAITargetingType: getString(section, "SW.AITargetingType"),
        swAITargetingConstraints: getString(section, "SW.AITargeting.Constraints"),
        swAITargetingPreference: getString(section, "SW.AITargeting.Preference"),
        swAffectsHouse: getString(section, "SW.AffectsHouse"),
        swAffectsTarget: getString(section, "SW.AffectsTarget"),
        swRequiresTarget: getString(section, "SW.RequiresTarget"),
        swFireIntoShroud: getBool(section, "SW.FireIntoShroud"),
        swAutoFire: getBool(section, "SW.AutoFire"),
        swManualFire: getBool(section, "SW.ManualFire"),
        swUseChargeDrain: getBool(section, "UseChargeDrain"),
        // Ares 3.0 only enables the charge-drain state machine for handlers
        // that own that lifecycle.  In particular, Firestorm ignores an
        // explicit UseChargeDrain=no, while an arbitrary custom Type= must
        // not gain gameplay merely because the field was present.
        useChargeDrain: extensionType === "Firestorm" ||
            extensionType === "Battery",
        swUnstoppable: getBool(section, "SW.Unstoppable"),
        swAIRequiresTarget: getString(section, "SW.AIRequiresTarget"),
        swAIRequiresHouse: getString(section, "SW.AIRequiresHouse"),
        swRangeMinimum: getNumber(section, "SW.RangeMinimum"),
        swRangeMaximum: getNumber(section, "SW.RangeMaximum"),
        swRange: getNumberArray(section, "SW.Range"),
        swDesignators: getArray(section, "SW.Designators"),
        swAnyDesignator: getBool(section, "SW.AnyDesignator"),
        swInhibitors: getArray(section, "SW.Inhibitors"),
        swAnyInhibitor: getBool(section, "SW.AnyInhibitor"),
        swMaxCount: getNumber(section, "SW.MaxCount"),
        swDeferment: getNumber(section, "SW.Deferment"),
        lightningDuration: getNumber(section, "Lightning.Duration"),
        lightningHitDelay: getNumber(section, "Lightning.HitDelay"),
        lightningScatterDelay: getNumber(section, "Lightning.ScatterDelay"),
        lightningScatterCount: getNumber(section, "Lightning.ScatterCount"),
        lightningSeparation: getNumber(section, "Lightning.Separation") ??
            getNumber(section, "Lightning.Seperation"),
        lightningRadarOutage: getNumber(section, "Lightning.RadarOutage"),
        lightningRadarOutageAffects: getString(section, "Lightning.RadarOutageAffects"),
        lightningIgnoreLightningRod: getBool(section, "Lightning.IgnoreLightningRod"),
        lightningClouds: getArray(section, "Lightning.Clouds"),
        lightningBolts: getArray(section, "Lightning.Bolts"),
        lightningDebris: getArray(section, "Lightning.Debris"),
        lightningDebrisMin: getNumber(section, "Lightning.DebrisMin"),
        lightningDebrisMax: getNumber(section, "Lightning.DebrisMax"),
        lightningBoltExplosion: getString(section, "Lightning.BoltExplosion"),
        lightningCloudHeight: getNumber(section, "Lightning.CloudHeight"),
        lightningSounds: getArray(section, "Lightning.Sounds"),
        lightningPrintText: getBool(section, "Lightning.PrintText"),
        swActivationSound: getString(section, "SW.ActivationSound"),
        swCursor: getString(section, "Cursor") ?? getString(section, "SW.Cursor"),
        swNoCursor: getString(section, "NoCursor") ?? getString(section, "SW.NoCursor"),
        swChargeToDrainRatio: getNumber(section, "SW.ChargeToDrainRatio"),
        swPostDependent: getString(section, "SW.PostDependent"),
        swRequiresHouse: getString(section, "SW.RequiresHouse"),
        swInitialReady: getBool(section, "SW.InitialReady"),
        swVirtualCharge: getBool(section, "SW.VirtualCharge"),
        swGroup: getNumber(section, "SW.Group"),
        swCreateRadarEvent: getBool(section, "SW.CreateRadarEvent"),
        swShowCameo: getBool(section, "SW.ShowCameo"),
        swTimerVisibility: getString(section, "SW.TimerVisibility"),
        swAnimation: getString(section, "SW.Animation"),
        swAnimationHeight: getNumber(section, "SW.AnimationHeight"),
        swAnimationVisibility: getString(section, "SW.AnimationVisibility"),
        swSound: getString(section, "SW.Sound"),
        sidebarPcx: getString(section, "SidebarPCX"),
        sidebarPalette: normalizeAresCameoPalette(getString(section, "SidebarPalette")),
        chronosphereReconsiderBuildings: getBool(section, "Chronosphere.ReconsiderBuildings"),
        chronosphereKillOrganic: getBool(section, "Chronosphere.KillOrganic"),
        chronosphereKillTeleporters: getBool(section, "Chronosphere.KillTeleporters"),
        chronosphereAffectsIronCurtain: getBool(section, "Chronosphere.AffectsIronCurtain"),
        chronosphereAffectsUnwarpable: getBool(section, "Chronosphere.AffectsUnwarpable"),
        chronosphereAffectsUndeployable: getBool(section, "Chronosphere.AffectsUndeployable"),
        chronosphereBlowUnplaceable: getBool(section, "Chronosphere.BlowUnplaceable"),
        chronosphereKillCargo: getBool(section, "Chronosphere.KillCargo"),
        chronosphereBlastSrc: getString(section, "Chronosphere.BlastSrc"),
        chronosphereBlastDest: getString(section, "Chronosphere.BlastDest"),
        mutateIgnoreCyborg: getBool(section, "Mutate.IgnoreCyborg"),
        mutateIgnoreNotHuman: getBool(section, "Mutate.IgnoreNotHuman"),
        mutateKillNatural: getBool(section, "Mutate.KillNatural"),
        paraDropAircraft: getString(section, "ParaDrop.Aircraft"),
        paraDropTypes: getArray(section, "ParaDrop.Types"),
        paraDropNum: getNumber(section, "ParaDrop.Num"),
        dominatorFirstAnim: getString(section, "Dominator.FirstAnim"),
        dominatorFirstAnimHeight: getNumber(section, "Dominator.FirstAnimHeight"),
        dominatorSecondAnim: getString(section, "Dominator.SecondAnim"),
        dominatorSecondAnimHeight: getNumber(section, "Dominator.SecondAnimHeight"),
        dominatorFireAtPercentage: getNumber(section, "Dominator.FireAtPercentage"),
        dominatorControlAnim: getString(section, "Dominator.ControlAnim"),
        dominatorCapture: getBool(section, "Dominator.Capture"),
        // The plural spelling is an alias: a content that authors only the
        // plural form still gets the documented capture behaviour.
        dominatorCaptures: getBool(section, "Dominator.Captures"),        dominatorRipple: getBool(section, "Dominator.Ripple"),
        dominatorCaptureMindControlled: getBool(section, "Dominator.CaptureMindControlled"),
        dominatorCapturePermaMindControlled: getBool(section, "Dominator.CapturePermaMindControlled"),
        dominatorCaptureImmuneToPsionics: getBool(section, "Dominator.CaptureImmuneToPsionics"),
        dominatorPermanentCapture: getBool(section, "Dominator.PermanentCapture"),
        protectDuration: getNumber(section, "Protect.Duration"),
        protectPowerOutage: getNumber(section, "Protect.PowerOutage"),
        protectPlayFadeSoundTime: getNumber(section, "Protect.PlayFadeSoundTime"),
        specialSound: getString(section, "SpecialSound"),
        requiredHouses: getArray(section, "SW.RequiredHouses"),
        forbiddenHouses: getArray(section, "SW.ForbiddenHouses"),
        legacyAuxBuilding: getString(section, "AuxBuilding"),
        auxBuildings: getArray(section, "SW.AuxBuildings"),
        negBuildings: getArray(section, "SW.NegBuildings"),
        allowPlayer: getBool(section, "SW.AllowPlayer"),
        allowAI: getBool(section, "SW.AllowAI"),
        shots: getNumber(section, "SW.Shots"),
        alwaysGranted: getBool(section, "SW.AlwaysGranted"),
        moneyAmount: getNumber(section, "Money.Amount"),
        moneyDrainAmount: getNumber(section, "Money.DrainAmount"),
        moneyDrainDelay: getNumber(section, "Money.DrainDelay"),
        evaDetected: getString(section, "EVA.Detected"),
        evaReady: getString(section, "EVA.Ready"),
        evaActivated: getString(section, "EVA.Activated"),
        evaImpatient: getString(section, "EVA.Impatient"),
        evaInsufficientFunds: getString(section, "EVA.InsufficientFunds"),
        evaSelectTarget: getString(section, "EVA.SelectTarget"),
        messageDetected: getString(section, "Message.Detected"),
        messageReady: getString(section, "Message.Ready"),
        messageLaunch: getString(section, "Message.Launch"),
        messageActivate: getString(section, "Message.Activate"),
        messageAbort: getString(section, "Message.Abort"),
        messageInsufficientFunds: getString(section, "Message.InsufficientFunds"),
        messageCannotFire: getString(section, "Message.CannotFire"),
        messageFirerColor: getBool(section, "Message.FirerColor"),
        messageColor: getString(section, "Message.Color"),
        textPreparing: getString(section, "Text.Preparing"),
        textHold: getString(section, "Text.Hold"),
        textReady: getString(section, "Text.Ready"),
        textCharging: getString(section, "Text.Charging"),
        textActive: getString(section, "Text.Active"),
        lightEnabled: getBool(section, "Light.Enabled"),
        lightAmbient: getNumber(section, "Light.Ambient"),
        lightRed: getNumber(section, "Light.Red"),
        lightGreen: getNumber(section, "Light.Green"),
        lightBlue: getNumber(section, "Light.Blue"),
        deliverTypes: getArray(section, "Deliver.Types"),
        deliverOwner: getString(section, "Deliver.Owner"),
        deliverBaseNormal: getBool(section, "Deliver.BaseNormal"),
        sonarPulseDelay: getNumber(section, "SonarPulse.Delay"),
        dropPodTypes: getArray(section, "DropPod.Types"),
        dropPodVeterancy: getNumber(section, "DropPod.Veterancy"),
        dropPodMinimum: getNumber(section, "DropPod.Minimum"),
        dropPodMaximum: getNumber(section, "DropPod.Maximum"),
        dropPodWeapon: getString(section, "DropPodWeapon"),
        dropPodTrailer: getString(section, "DropPodTrailer"),
        hunterSeekerBuildings: getArray(section, "HunterSeeker.Buildings"),
        hunterSeekerType: getString(section, "HunterSeeker.Type"),
        hunterSeekerRandomOnly: getBool(section, "HunterSeeker.RandomOnly"),
        empulseCannons: getArray(section, "EMPulse.Cannons"),
        empulseTargetSelf: getBool(section, "EMPulse.TargetSelf"),
        empulseLinked: getBool(section, "EMPulse.Linked"),
        empulsePulseBall: getString(section, "EMPulse.PulseBall"),
        empulsePulseDelay: getNumber(section, "EMPulse.PulseDelay"),
        batteryPower: getNumber(section, "Battery.Power"),
        batteryOverpower: getArray(section, "Battery.Overpower"),
        batteryKeepOnline: getArray(section, "Battery.KeepOnline"),
        extensionEntries: collectExtensionEntries(section),
    };
    if (type === "psychicdominator") {
        definition.swAffectsHouse ??= "all";
        definition.swAffectsTarget ??= "infantry,units";
        definition.swDeferment ??= 0;
        definition.dominatorFirstAnimHeight ??= 750;
        definition.dominatorSecondAnimHeight ??= 0;
        // The plural spelling is an alias of the canonical key: a content
        // that authors only `Dominator.Captures` gets the same behaviour.
        if (definition.dominatorCapture === undefined && definition.dominatorCaptures !== undefined) {
            definition.dominatorCapture = definition.dominatorCaptures;
        }
        definition.dominatorCapture ??= true;
        definition.dominatorRipple ??= true;
        definition.dominatorCaptureMindControlled ??= true;
        definition.dominatorCapturePermaMindControlled ??= true;
        definition.dominatorCaptureImmuneToPsionics ??= false;
        definition.dominatorPermanentCapture ??= true;
    }
    if (type === "forceshield") {
        definition.swAffectsHouse ??= "team";
        definition.swAffectsTarget ??= "buildings";
        definition.swRequiresHouse ??= "team";
        definition.swRequiresTarget ??= "buildings";
        definition.swAnimationHeight ??= 5;
    }
    return isMeaningful(definition) ? definition : undefined;
}

function isChronoWarpRule(rule: any): boolean {
    return rule?.type === SuperWeaponType.ChronoWarp ||
        normalize(rule?.typeId ?? "") === "chronowarp" ||
        normalize(rule?.ares?.typeId ?? "") === "chronowarp" ||
        normalize(rule?.ares?.extensionType ?? "") === "chronowarp";
}

/**
 * Resolves Ares' SW.PostDependent reference without relying on the legacy
 * PreClick/PostClick/PreDependent flags. Antares uses the explicitly named
 * ChronoWarp when it exists, and otherwise falls back to the first
 * ChronoWarp definition in authored SuperWeaponTypes order.
 */
export function resolveAresPostDependentSuperWeapon(
    rules: Iterable<any>,
    source: any,
): any | undefined {
    const entries = [...rules];
    const reference = source?.ares?.swPostDependent?.trim();
    if (reference) {
        const expected = normalize(reference);
        const named = entries.find((rule) =>
            normalize(rule?.name ?? "") === expected ||
            normalize(rule?.typeId ?? "") === expected ||
            normalize(rule?.ares?.typeId ?? "") === expected);
        if (named) return named;
    }

    // Ares' ChronoSphere handler defaults to the first ChronoWarp type when
    // SW.PostDependent is omitted or points at a missing/non-warp section.
    if (source?.type === SuperWeaponType.ChronoSphere ||
        normalize(source?.typeId ?? "") === "chronosphere") {
        return entries.find(isChronoWarpRule);
    }
    return undefined;
}

/** Parse either the vanilla enum value or retain the raw Ares Type= string. */
export function parseSuperWeaponType(value: string | undefined): SuperWeaponType | undefined {
    return parseVanillaType(value);
}
