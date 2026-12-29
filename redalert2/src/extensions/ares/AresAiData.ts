/**
 * AI-facing access to the authored Ares data the built-in bot needs.
 *
 * The bot must read the SAME authored payload the runtime reads, otherwise it
 * would act on a different ruleset than the one the game enforces. Every
 * helper here is a pure function of the objects the engine already exposes:
 * no wall clock, no unseeded randomness, no iteration-order dependence.
 *
 * Every helper is defensive. A ruleset that does not author the feature
 * yields `undefined`/`false`, and the caller then behaves exactly as it does
 * today — that is what keeps vanilla RA2/YR unchanged.
 */
import { ObjectType } from "@/engine/type/ObjectType";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import {
    selectAresBountyValue,
    type AresBountyTechnoRules,
} from "@/extensions/ares/AresBounty";
import { isAresFirestormWall } from "@/extensions/ares/AresFirestorm";

/** Normalises an authored identifier for case-insensitive comparison. */
export function normalizeAresId(value: unknown): string {
    return String(value ?? "").trim().toLocaleLowerCase("en-US");
}

// ---------------------------------------------------------------------------
// Bounty
// ---------------------------------------------------------------------------

export interface AresBountyTarget {
    /**
     * The victim's authored bounty payload, when the content authors one.
     *
     * The payload lives on the victim's TechnoType rules, so the AI reads
     * it from `unit.rules.aresBounty`.
     */
    aresBounty?: AresBountyTechnoRules | null;
    /** The victim's rules object, used to find the authored payload. */
    rules?: { aresBounty?: AresBountyTechnoRules | null } | null;
    /** The victim's veterancy rank, used to pick the rank-specific value. */
    veteranLevel?: VeteranLevel | number;
}

/**
 * The authored bounty payload of a victim's TechnoType rules.
 *
 * The payload is read from the same place the runtime reads it:
 * `TechnoRules.aresBounty`, which only exists when the content authored a
 * bounty key on that TechnoType.
 */
export function aresBountyRulesOf(
    target: AresBountyTarget | null | undefined,
): AresBountyTechnoRules | undefined {
    return target?.aresBounty ?? target?.rules?.aresBounty ?? undefined;
}

/**
 * The bounty the AI would earn by destroying this target.
 *
 * This mirrors `resolveAresBountyAward` in `AresBounty.ts`: the value comes
 * from the victim's OWN authored `Bounty.Value` payload, selected by the
 * victim's rank. A target with no authored bounty is worth zero, exactly as
 * the runtime pays zero.
 */
export function aresBountyValueOf(target: AresBountyTarget | null | undefined): number {
    const rules = aresBountyRulesOf(target);
    if (!rules) {
        return 0;
    }
    const value = selectAresBountyValue(rules, target?.veteranLevel ?? VeteranLevel.None);
    return Number.isFinite(value) ? value : 0;
}

/**
 * The context the AI needs to decide whether a kill pays a bounty.
 *
 * Every field mirrors a gate in the runtime's `resolveAresBountyAward`.
 */
export interface AresBountyWeightingContext {
    /** Global `BountyEnablers`; empty means bounty is always enabled. */
    bountyEnablers?: readonly string[];
    /** Building type names the AI currently owns. */
    ownedBuildingNames?: readonly string[];
    /**
     * The victim's country `GivesBounty` flag. Resolved per target because
     * each enemy house gates its own victims. Undefined means "not known",
     * which the runtime treats as "the country allows bounty".
     */
    victimGivesBounty?: boolean;
    /** True when the victim belongs to an allied house. */
    victimIsAllied?: boolean;
}

/**
 * Whether the AI's own hunter can collect a bounty at all.
 *
 * Ares gates the award on the hunter's `Bounty=yes` flag, on the global
 * `BountyEnablers` list (empty means "always enabled"), on the victim's
 * country `GivesBounty` flag, and on the victim not being allied. The AI reads
 * the same gates so it does not spend its units on victims that pay nothing.
 */
export interface AresBountyHunterContext {
    /** The AI's own hunter type's authored bounty payload. */
    hunterBounty?: AresBountyTechnoRules | null;
    /** Global `BountyEnablers`; empty means bounty is always enabled. */
    bountyEnablers?: readonly string[];
    /** Building type names the AI currently owns. */
    ownedBuildingNames?: readonly string[];
    /** The victim's country `GivesBounty` flag; false disables the award. */
    victimGivesBounty?: boolean;
    /** Whether the victim belongs to an allied house. */
    victimIsAllied?: boolean;
}

/**
 * Whether the AI's own hunter type can collect bounties at all.
 *
 * The runtime gates the award on the KILLER's `Bounty=yes` flag, so a hunter
 * that does not collect bounties must not make the AI chase them.
 */
export function aresBountyHunterEnabled(hunterBounty: AresBountyTechnoRules | null | undefined): boolean {
    return hunterBounty?.enabled === true;
}

/**
 * Whether killing the given victim would pay the AI a bounty.
 *
 * Returns false whenever the content authors none of the bounty data, which
 * keeps the AI's target weighting byte-identical to vanilla.
 */
export function aresBountyEligibleFor(
    context: AresBountyHunterContext,
    weighting: AresBountyWeightingContext,
    target: AresBountyTarget | null | undefined,
): boolean {
    if (!aresBountyHunterEnabled(context.hunterBounty)) {
        return false;
    }
    if (weighting.victimGivesBounty === false) {
        return false;
    }
    if (weighting.victimIsAllied === true) {
        return false;
    }
    const enablers = (weighting.bountyEnablers ?? []).map(normalizeAresId).filter(Boolean);
    if (enablers.length > 0) {
        const owned = new Set((weighting.ownedBuildingNames ?? []).map(normalizeAresId));
        if (!enablers.some((enabler) => owned.has(enabler))) {
            return false;
        }
    }
    return aresBountyValueOf(target) !== 0;
}

/**
 * The bonus a bounty-carrying victim adds to the AI's target weighting.
 *
 * The weight is derived from the AUTHORED bounty value, not from a hard-coded
 * table of unit names. The bounty is money, and money buys army, so the
 * weighting scales the bounty into the same "tiles of distance" unit the rest
 * of the target weighting uses. A bounty of 1000 credits is worth roughly two
 * tiles of distance.
 */
export function aresBountyTargetBonus(
    weighting: AresBountyWeightingContext,
    target: AresBountyTarget | null | undefined,
): number {
    const value = aresBountyValueOf(target);
    if (value <= 0) {
        return 0;
    }
    return Math.round(value / 500);
}

/**
 * The AI's own hunter type's bounty status.
 *
 * The runtime gates the award on the KILLER's `Bounty=yes` flag, so a hunter
 * that does not collect bounties must not make the AI chase them.
 */
export interface AresBountyHunterContext {
    /** The AI's own hunter type's authored bounty payload. */
    hunterBounty?: AresBountyTechnoRules | null;
}

// ---------------------------------------------------------------------------
// Ivan bombs
// ---------------------------------------------------------------------------

export interface AresIvanBombCharge {
    /** True while a bomb charge is attached. */
    hasCharge: boolean;
    /** Ticks left on the charge; a death bomb has no timer. */
    ticksLeft?: number;
    /** True when the charge is a death bomb (detonates with its victim). */
    deathBomb?: boolean;
    /** True when the charge can be disarmed by a bomb-disarm weapon. */
    canBeDisarmed?: boolean;
    /** The authored warhead the charge will detonate with. */
    warhead?: string;
}

export interface AresIvanBombTarget {
    /**
     * The charge state the engine exposes for this unit.
     *
     * It lives under `tntCharge` on the API snapshot, and is absent
     * entirely for a TechnoType that cannot carry a charge.
     */
    tntCharge?: AresIvanBombCharge | null;
    /** Flat form, accepted so a caller can pass the charge directly. */
    hasCharge?: boolean;
    ticksLeft?: number;
    deathBomb?: boolean;
    canBeDisarmed?: boolean;
}

/**
 * The charge state of a unit, in whichever shape the caller has.
 */
function ivanBombChargeOf(target: AresIvanBombTarget | null | undefined): AresIvanBombCharge | undefined {
    if (!target) {
        return undefined;
    }
    if (target.tntCharge) {
        return target.tntCharge;
    }
    if (target.hasCharge !== undefined) {
        return {
            hasCharge: target.hasCharge,
            ticksLeft: target.ticksLeft,
            deathBomb: target.deathBomb,
            canBeDisarmed: target.canBeDisarmed,
        };
    }
    return undefined;
}

/**
 * Whether the target carries an unreleased Ivan bomb.
 *
 * A bomb-bearing unit is a threat worth removing: it will detonate and take
 * everything around it with it. The AI reads the same live charge state the
 * runtime uses.
 */
export function hasAresIvanBomb(target: AresIvanBombTarget | null | undefined): boolean {
    return ivanBombChargeOf(target)?.hasCharge === true;
}

/**
 * How dangerous an unreleased Ivan bomb is to the AI's own units.
 *
 * A death bomb goes off when its victim dies, so killing the victim is not
 * the answer — the blast follows. A time bomb has a visible countdown, so the
 * AI can act before it goes off. Both are threats, but they need different
 * responses, so the AI distinguishes them.
 */
export function aresIvanBombThreat(target: AresIvanBombTarget | null | undefined): "none" | "time" | "death" {
    const charge = ivanBombChargeOf(target);
    if (charge?.hasCharge !== true) {
        return "none";
    }
    return charge.deathBomb === true ? "death" : "time";
}

/**
 * The radius of the blast a charge will produce.
 *
 * The radius comes from the AUTHORED warhead the bomb was planted with
 * (`IvanBomb.Warhead`), falling back to the vanilla Ivan warhead when the
 * content authors none. A warhead the AI cannot resolve is treated as the
 * smallest blast, which is the conservative choice for the AI's own units:
 * it keeps the AI from assuming a wide blast that never comes.
 */
export function aresIvanBombBlastRadius(
    target: AresIvanBombTarget | null | undefined,
    warheadRadius: number | undefined,
): number {
    if (!hasAresIvanBomb(target)) {
        return 0;
    }
    const radius = warheadRadius;
    if (typeof radius === "number" && Number.isFinite(radius) && radius >= 0) {
        return Math.trunc(radius);
    }
    return DEFAULT_IVAN_BOMB_RADIUS;
}

/** The vanilla Ivan bomb blast radius, in tiles. */
export const DEFAULT_IVAN_BOMB_RADIUS = 2;

/**
 * Whether the AI should refuse to send its units into a bomb's blast area.
 *
 * A bomb that is about to go off is a reason to wait, not a reason to push
 * into the crater. The AI holds its units out of the danger area until the
 * bomb is gone or the charge can be disarmed.
 */
export function aresIvanBombIsDangerous(
    target: AresIvanBombTarget | null | undefined,
    warheadRadius: number | undefined,
): boolean {
    const charge = ivanBombChargeOf(target);
    if (charge?.hasCharge !== true) {
        return false;
    }
    // A disarmed-able bomb can be cleared by the AI's own bomb-disarm
    // weapons, so it is a target, not a hazard to avoid.
    if (charge.canBeDisarmed === true) {
        return false;
    }
    return aresIvanBombBlastRadius(target, warheadRadius) > 0;
}

// ---------------------------------------------------------------------------
// AttachEffect
// ---------------------------------------------------------------------------

export interface AresAttachEffectMultipliers {
    armor: number;
    firepower: number;
    rof: number;
    speed: number;
}

/**
 * The aggregate multipliers an AttachEffect stack applies to a unit.
 *
 * This mirrors `AresAttachEffectTrait.getAggregateMultipliers`: each active
 * effect's multipliers multiply, in authored order, starting from 1.
 */
export function aresAttachEffectMultipliersOf(
    unit: {
        aresAttachEffectTrait?: { getAggregateMultipliers?: () => AresAttachEffectMultipliers };
        aresAttachEffect?: {
            armorMultiplier: number;
            firepowerMultiplier: number;
            rofMultiplier: number;
        };
    } | null | undefined,
): AresAttachEffectMultipliers | undefined {
    const trait = unit?.aresAttachEffectTrait;
    if (trait && typeof trait.getAggregateMultipliers === "function") {
        const aggregate = trait.getAggregateMultipliers();
        if (aggregate) {
            return {
                armor: aggregate.armor,
                firepower: aggregate.firepower,
                rof: aggregate.rof,
                speed: aggregate.speed,
            };
        }
    }
    // The API snapshot carries the same aggregate, so the AI can read it
    // without holding a live game object.
    const snapshot = unit?.aresAttachEffect;
    if (snapshot) {
        return {
            armor: snapshot.armorMultiplier,
            firepower: snapshot.firepowerMultiplier,
            rof: snapshot.rofMultiplier,
            speed: 1,
        };
    }
    return undefined;
}

/**
 * Whether an AttachEffect stack weakens the unit it is attached to.
 *
 * A weakened unit is a cheaper kill (the target side of the weighting) and a
 * unit we should pull back or heal (our own side).
 */
export function isAresAttachEffectWeakening(
    multipliers: AresAttachEffectMultipliers | null | undefined,
): boolean {
    if (!multipliers) {
        return false;
    }
    return multipliers.armor < 1 || multipliers.firepower < 1 || multipliers.rof < 1;
}

// ---------------------------------------------------------------------------
// Secret labs
// ---------------------------------------------------------------------------

export interface AresSecretLabBoonLike {
    kind: string;
    argument?: string;
    number?: number;
    id?: string;
}

/**
 * How much a secret lab is worth to the AI, from the authored boon list.
 *
 * Ares rolls ONE boon at random from `SecretLab.PossibleBoons` when the lab
 * is captured. The AI cannot know which boon it will get, so the honest
 * measure is the EXPECTED value of the authored list: the average of the
 * boons' own worth. A lab whose boons are all worthless is not worth a
 * detour; a lab that can pay money or hand over units is.
 *
 * Returns 0 when the content authors no boons, which is exactly when the
 * runtime pays nothing either.
 */
export function aresSecretLabExpectedValue(
    boons: readonly AresSecretLabBoonLike[] | null | undefined,
): number {
    if (!boons?.length) {
        return 0;
    }
    let total = 0;
    for (const boon of boons) {
        total += aresSecretLabBoonValue(boon);
    }
    // Integer arithmetic: the average is scaled to avoid a fractional bonus
    // in the target weighting, which is compared against integer distances.
    return Math.round(total / boons.length);
}

/**
 * The worth of one authored boon.
 *
 * The weights are the AI's own: money is worth its face value, a free unit
 * is worth what that unit costs, and a reveal or veterancy boon is worth a
 * fixed tactical amount. They only order the AI's preferences; they never
 * change what the runtime actually pays.
 */
export function aresSecretLabBoonValue(boon: AresSecretLabBoonLike | null | undefined): number {
    if (!boon) {
        return 0;
    }
    switch (boon.kind) {
        case "money":
            return Number.isFinite(boon.number) ? Math.max(0, boon.number as number) : 0;
        case "infantry":
        case "vehicle":
        case "aircraft":
        case "building":
        case "unit":
            // A free unit is worth something close to a modest purchase, so
            // the lab is competitive with other capture targets.
            return 500;
        case "veterancy":
            // A promotion is worth a good deal to a house that has to earn
            // the ranks through kills, but it is not a free unit.
            return 400;
        case "reveal":
            // A map reveal is worth a scouting mission's worth of information.
            return 200;
        default:
            // An unknown boon is preserved verbatim by the runtime. The AI
            // cannot value it, so it must not chase the lab for it.
            return 0;
    }
}

// ---------------------------------------------------------------------------
// PoweredBy
// ---------------------------------------------------------------------------

export interface AresPoweredByRulesLike {
    providers: readonly string[];
    relation: "any";
}

/**
 * Whether destroying the given provider building would disable the target.
 *
 * Ares' `PoweredBy` is an OR-list: one online provider is enough. So the
 * provider matters only when it is the LAST one standing — the AI must know
 * that killing the last provider kills the dependent unit too.
 */
export function aresPoweredByProviderIsCritical(
    rules: AresPoweredByRulesLike | null | undefined,
    providers: readonly { id: string; online: boolean }[],
    candidateId: string,
): boolean {
    if (!rules?.providers.length) {
        return false;
    }
    const expected = new Set(rules.providers.map(normalizeAresId).filter(Boolean));
    if (!expected.has(normalizeAresId(candidateId))) {
        return false;
    }
    const matching = providers.filter((provider) => expected.has(normalizeAresId(provider.id)));
    if (matching.length === 0) {
        return false;
    }
    // Critical when no OTHER matching provider is online: the OR-list would
    // go empty and the dependent unit would power down.
    return !matching.some((provider) => provider.online && normalizeAresId(provider.id) !== normalizeAresId(candidateId));
}

/**
 * How many of a dependent unit's authored providers are currently online.
 *
 * The AI uses this to judge whether a dependent unit is worth fighting: a
 * unit whose providers are all gone is already dead weight, and a unit whose
 * last provider stands is a threat that grows if the provider falls.
 */
export function aresPoweredByOnlineProviderCount(
    rules: AresPoweredByRulesLike | null | undefined,
    providers: readonly { id: string; online: boolean }[],
): number {
    if (!rules?.providers.length) {
        return 0;
    }
    const expected = new Set(rules.providers.map(normalizeAresId).filter(Boolean));
    return providers.filter((provider) =>
        expected.has(normalizeAresId(provider.id)) && provider.online).length;
}

/**
 * Whether the dependent unit is currently powered.
 *
 * A unit with no authored `PoweredBy` list is always powered, which is the
 * vanilla behaviour.
 */
export function aresPoweredByIsPowered(
    rules: AresPoweredByRulesLike | null | undefined,
    providers: readonly { id: string; online: boolean }[],
): boolean {
    if (!rules?.providers.length) {
        return true;
    }
    return aresPoweredByOnlineProviderCount(rules, providers) > 0;
}

/**
 * How much a dependent unit is worth to the AI while its power is cut.
 *
 * Ares' `PoweredBy` shuts the dependent unit down when its last provider
 * falls. A unit that is already offline is not shooting back, so it is a
 * cheaper kill than an ordinary one — but it is also worth less than a live
 * one, because it contributes nothing.
 *
 * The value is derived from the authored rules, so a content that authors no
 * `PoweredBy` list yields 0 and the AI's weighting is unchanged.
 */
export function aresPoweredByDependentValue(
    rules: AresPoweredByRulesLike | null | undefined,
    providers: readonly { id: string; online: boolean }[],
): number {
    if (!rules?.providers.length) {
        return 0;
    }
    // A dependent with no provider standing is dead weight: it is not
    // shooting back, so the AI does not need to spend much on it.
    return aresPoweredByOnlineProviderCount(rules, providers) === 0 ? -3 : 0;
}

/**
 * The providers of a house, as the AI sees them.
 *
 * The AI builds this list from the visible buildings of the house, so the
 * decision is a pure read of live state.
 */
export function aresPoweredByProviderList(
    buildings: readonly { name?: string; online?: boolean }[],
): { id: string; online: boolean }[] {
    return buildings
        .filter(building => typeof building.name === "string" && building.name.length > 0)
        .map(building => ({ id: building.name as string, online: building.online !== false }))
        .sort((left, right) => left.id.localeCompare(right.id, "en-US"));
}

// ---------------------------------------------------------------------------
// Firestorm walls
// ---------------------------------------------------------------------------

export interface AresFirestormWallLike {
    id?: number | string;
    owner?: string;
    tile?: { rx: number; ry: number };
    rules?: { firestormWall?: boolean };
    isDestroyed?: boolean;
    isSpawned?: boolean;
    limboData?: unknown;
}

/**
 * Whether the given object is an Ares Firestorm wall.
 *
 * Delegates to the shared `isAresFirestormWall` predicate so the AI and the
 * projectile path agree on what counts as a wall.
 */
export function isAresFirestormWallObject(object: AresFirestormWallLike | null | undefined): boolean {
    return isAresFirestormWall(object);
}

/**
 * Whether the given owner currently has an active Firestorm.
 *
 * The handler state lives on the player (`aresFirestormActive`), and only an
 * ACTIVE firestorm turns the wall into a live hazard.
 */
export function isAresFirestormActiveFor(owner: { aresFirestormActive?: boolean } | null | undefined): boolean {
    return owner?.aresFirestormActive === true;
}

/**
 * Whether a Firestorm wall is a live hazard right now.
 *
 * A wall only matters while its OWNER has an active firestorm: that is the
 * state that makes the wall burn and intercept projectiles. A wall belonging
 * to a house with no active firestorm is just an ordinary building.
 */
export function isAresFirestormWallLive(
    wall: AresFirestormWallLike | null | undefined,
    firestormActiveOwners: ReadonlySet<string>,
): boolean {
    if (!isAresFirestormWallObject(wall)) {
        return false;
    }
    const owner = wall?.owner;
    if (owner === undefined || owner === null) {
        return false;
    }
    return firestormActiveOwners.has(String(owner));
}

// ---------------------------------------------------------------------------
// Superweapon presentation
// ---------------------------------------------------------------------------

export interface AresSuperWeaponPresentationLike {
    /** `SW.ShowCameo`, when authored. */
    swShowCameo?: boolean;
    /** `SW.AutoFire`, when authored. */
    swAutoFire?: boolean;
    /** `SW.Animation`, when authored. */
    swAnimation?: string;
    /** `SW.AnimationVisibility`, when authored. */
    swAnimationVisibility?: string;
    /** `SW.TimerVisibility`, when authored. */
    swTimerVisibility?: string;
    /** `SW.ShowTimer`, when authored. */
    showTimer?: boolean;
}

/**
 * Whether the superweapon's presentation is available to the AI.
 *
 * Ares hides a superweapon's cameo when `SW.ShowCameo=no`, and hides its
 * animation when `SW.AnimationVisibility` excludes the owner. A weapon whose
 * presentation the AI cannot see is still a weapon, but the AI gets no
 * benefit from firing it, so it should keep it for later or for a player.
 */
export function aresSuperWeaponPresentationAvailable(
    rules: AresSuperWeaponPresentationLike | null | undefined,
): boolean {
    if (!rules) {
        return false;
    }
    // An authored ShowCameo=no hides the weapon from the sidebar entirely.
    if (rules.swShowCameo === false) {
        return false;
    }
    const visibility = (rules.swAnimationVisibility ?? "").trim().toLocaleLowerCase("en-US");
    if (visibility === "none") {
        return false;
    }
    return true;
}

/**
 * The AI-side presentation preference of a superweapon.
 *
 * A weapon with a visible animation and an audible launch reads better on
 * the battlefield, so the AI prefers it over an equivalent silent one. This
 * only reorders the AI's choices; it never fires a weapon it would not fire.
 */
export function aresSuperWeaponPresentationScore(
    rules: AresSuperWeaponPresentationLike | null | undefined,
): number {
    if (!rules) {
        return 0;
    }
    // A hidden weapon has no presentation to prefer.
    if (!aresSuperWeaponPresentationAvailable(rules)) {
        return 0;
    }
    // The score measures how much presentation the CONTENT actually authored.
    // An unauthored field keeps the Ares default (visible), but it is not a
    // reason to prefer one weapon over another, so it adds nothing.
    let score = 0;
    if (rules.swAnimation && rules.swAnimation.trim().length > 0) {
        score += 2;
    }
    const visibility = (rules.swAnimationVisibility ?? "").trim().toLocaleLowerCase("en-US");
    if (visibility === "all" || visibility === "owner" || visibility === "team") {
        score += 1;
    }
    if (rules.swShowCameo === true) {
        score += 1;
    }
    return score;
}

// ---------------------------------------------------------------------------
// Superweapon post-dependent
// ---------------------------------------------------------------------------

export interface AresPostDependentSuperWeaponLike {
    /** The authored section name. */
    name?: string;
    /** The authored `Type=` value. */
    typeId?: string;
    /** The parsed Ares extension type. */
    ares?: { extensionType?: string; typeId?: string; swPostDependent?: string };
    /** The vanilla enum type, when the weapon has one. */
    type?: number;
}

/**
 * Whether the superweapon is a ChronoWarp-style dependent.
 *
 * Ares' `SW.PostDependent` names the SECOND-STAGE weapon: a ChronoSphere
 * whose effect depends on a ChronoWarp supplying the destination. The
 * dependent itself never has an effect of its own; it only supplies the
 * missing half of the pair.
 */
export function isAresPostDependentSuperWeapon(
    weapon: AresPostDependentSuperWeaponLike | null | undefined,
    chronoWarpType: number,
): boolean {
    if (!weapon) {
        return false;
    }
    if (weapon.type === chronoWarpType) {
        return true;
    }
    const extension = (weapon.ares?.extensionType ?? "").trim().toLocaleLowerCase("en-US");
    if (extension === "chronowarp") {
        return true;
    }
    const typeId = (weapon.ares?.typeId ?? weapon.typeId ?? "").trim().toLocaleLowerCase("en-US");
    return typeId === "chronowarp";
}

/**
 * Whether the superweapon HAS a dependent (it is the first stage of a pair).
 */
export function aresSuperWeaponHasPostDependent(
    weapon: AresPostDependentSuperWeaponLike | null | undefined,
): boolean {
    const reference = weapon?.ares?.swPostDependent?.trim();
    return !!reference;
}

/** The object category of a unit, in the vocabulary Ares uses. */
export function aresTargetKindOf(unit: { type?: any } | null | undefined): "infantry" | "units" | "buildings" | "aircraft" | undefined {
    switch (unit?.type as any) {
        case ObjectType.Infantry:
            return "infantry";
        case ObjectType.Building:
            return "buildings";
        case ObjectType.Aircraft:
            return "aircraft";
        case ObjectType.Vehicle:
            return "units";
        default:
            return undefined;
    }
}

/**
 * The Ares IFV mode a unit is currently in.
 *
 * An IFV fires a different weapon depending on the mode its passenger
 * selected, so a unit's effective weapon is not the one its type declares.
 * The AI has to know that, or it will reason about a weapon the unit is not
 * actually using.
 */
export interface AresIfvModeAwareness {
    /** The mode the unit is in. */
    mode: number;
    /** The name of the weapon the mode selects, when the content names it. */
    weaponName?: string;
    /** The turret the mode selects, when the content names one. */
    turretIndex?: number;
}

/**
 * The IFV mode of a unit, read from the authored rules.
 *
 * Returns undefined when the unit is not an IFV, so the caller falls back
 * to the unit's declared weapon exactly as before.
 */
export function aresIfvModeOf(
    rules: any,
    passengers: readonly any[] = [],
): AresIfvModeAwareness | undefined {
    const ifv = rules?.ares?.ifv;
    if (!ifv) {
        return undefined;
    }
    const passenger = passengers[0];
    const mode = typeof passenger?.rules?.ifvMode === "number"
        ? passenger.rules.ifvMode
        : 0;
    const weaponNumber = mode + 1;
    const weaponName = ifv.weaponUiNames?.get?.(weaponNumber);
    const turretIndex = typeof ifv.weaponTurretIndexes?.get?.(weaponNumber) === "number"
        ? ifv.weaponTurretIndexes.get(weaponNumber)
        : undefined;
    return {
        mode,
        ...(typeof weaponName === "string" ? { weaponName } : {}),
        ...(turretIndex === undefined ? {} : { turretIndex }),
    };
}
