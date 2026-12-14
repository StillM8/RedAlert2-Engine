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
    /** The victim's authored bounty payload, when the content authors one. */
    aresBounty?: AresBountyTechnoRules | null;
    /** The victim's veterancy rank, used to pick the rank-specific value. */
    veteranLevel?: VeteranLevel | number;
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
    const rules = target?.aresBounty;
    if (!rules) {
        return 0;
    }
    const value = selectAresBountyValue(rules, target?.veteranLevel ?? VeteranLevel.None);
    return Number.isFinite(value) ? value : 0;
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
 * Whether killing the given victim would pay the AI a bounty.
 *
 * Returns false whenever the content authors none of the bounty data, which
 * keeps the AI's target weighting byte-identical to vanilla.
 */
export function aresBountyEligibleFor(
    context: AresBountyHunterContext,
    target: AresBountyTarget | null | undefined,
): boolean {
    if (context.hunterBounty?.enabled !== true) {
        return false;
    }
    if (context.victimGivesBounty === false) {
        return false;
    }
    if (context.victimIsAllied === true) {
        return false;
    }
    const enablers = (context.bountyEnablers ?? []).map(normalizeAresId).filter(Boolean);
    if (enablers.length > 0) {
        const owned = new Set((context.ownedBuildingNames ?? []).map(normalizeAresId));
        if (!enablers.some((enabler) => owned.has(enabler))) {
            return false;
        }
    }
    return aresBountyValueOf(target) !== 0;
}

// ---------------------------------------------------------------------------
// Ivan bombs
// ---------------------------------------------------------------------------

export interface AresIvanBombTarget {
    /** True while a bomb charge is attached to the target. */
    hasCharge?: boolean;
    /** Ticks left on the charge; a death bomb has no timer. */
    ticksLeft?: number;
    /** True when the charge is a death bomb (detonates with its victim). */
    deathBomb?: boolean;
    /** True when the charge can be disarmed by a bomb-disarm weapon. */
    canBeDisarmed?: boolean;
}

/**
 * Whether the target carries an unreleased Ivan bomb.
 *
 * A bomb-bearing unit is a threat worth removing: it will detonate and take
 * everything around it with it. The AI reads the same live charge state the
 * runtime uses.
 */
export function hasAresIvanBomb(target: AresIvanBombTarget | null | undefined): boolean {
    return target?.hasCharge === true;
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
    if (!hasAresIvanBomb(target)) {
        return "none";
    }
    return target?.deathBomb === true ? "death" : "time";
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
    unit: { aresAttachEffectTrait?: { getAggregateMultipliers?: () => AresAttachEffectMultipliers } } | null | undefined,
): AresAttachEffectMultipliers | undefined {
    const trait = unit?.aresAttachEffectTrait;
    if (!trait || typeof trait.getAggregateMultipliers !== "function") {
        return undefined;
    }
    const aggregate = trait.getAggregateMultipliers();
    if (!aggregate) {
        return undefined;
    }
    return {
        armor: aggregate.armor,
        firepower: aggregate.firepower,
        rof: aggregate.rof,
        speed: aggregate.speed,
    };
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
            return 300;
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
    let score = 0;
    if (rules.swAnimation && rules.swAnimation.trim().length > 0) {
        score += 2;
    }
    const visibility = (rules.swAnimationVisibility ?? "").trim().toLocaleLowerCase("en-US");
    if (visibility === "" || visibility === "all" || visibility === "owner" || visibility === "team") {
        score += 1;
    }
    if (rules.swShowCameo !== false) {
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
