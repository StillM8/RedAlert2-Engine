import { AttackState, MovementZone, ObjectType, OrderType, StanceType, UnitData, Vector2, ZoneType } from "../../../../../game-api";
import { getDistanceBetweenPoints, getDistanceBetweenUnits } from "../../../map/map";
import { BatchableAction } from "../../actionBatcher";
import { VeteranAbility } from "@/game/gameobject/unit/VeteranAbility";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { getAresVehicleHijackAction } from "@/extensions/ares/AresVehicleThief";
import {
    evaluateAresAbductionTarget,
    type AresAbductorWeapon,
} from "@/extensions/ares/AresChronoPrisonAiEligibility";
import { aresAbductionHoldAccepts } from "@/extensions/ares/AresChronoPrisonHold";
import {
    aresBountyEligibleFor,
    aresBountyHunterEnabled,
    aresBountyTargetBonus,
    aresIfvModeOf,
    aresIvanBombThreat,
    type AresBountyHunterContext,
    type AresBountyTarget,
    type AresBountyWeightingContext,
    type AresIvanBombTarget,
} from "@/extensions/ares/AresAiData";

const NONCE_GI_DEPLOY = 0;
const NONCE_GI_UNDEPLOY = 1;

// Infantry that deploy to bring out their real weapon (GI, Guardian GI,
// Desolator's radiation field).
const DEPLOY_TO_FIRE_INFANTRY = new Set(["E1", "GGI", "DESO"]);

// Per-name micro roles: without these, specialists fight like line tanks and
// look dumber than not building them at all.
// Terror drones only hunt vehicles (their parasite is wasted on anything else).
const VEHICLE_HUNTER_NAMES = new Set(["DRON"]);
// Commandos: C4 erases buildings; their guns only threaten infantry.
const COMMANDO_NAMES = new Set(["TANY", "GHOST"]);
// Suicide units: worth spending only on structures and big game.
const SUICIDE_NAMES = new Set(["DTRUCK", "TERROR"]);

// Flying units churn (endless re-turning, never firing) when their orders are
// re-issued every squad update; give their orders a cooldown window instead.
function withAirCooldown(attacker: UnitData, action: BatchableAction): BatchableAction {
    if (attacker.rules.movementZone === MovementZone.Fly) {
        // jumpjetTurnRate is degrees/tick post-parse (~5.6 for rocketeers);
        // clamp so slow turners aren't frozen for hundreds of ticks.
        const turnRate = (attacker.rules as any).jumpjetTurnRate || 4;
        return action.withCooldown(Math.min(60, Math.max(30, Math.round(600 / turnRate))));
    }
    return action;
}

// Micro methods
export function manageMoveMicro(attacker: UnitData, attackPoint: Vector2): BatchableAction | null {
    // Out-of-ammo units (aircraft mostly) must be left alone so the engine's
    // return-and-rearm logic can run; re-ordering them cancels the rearm.
    if (attacker.ammo === 0) {
        return null;
    }
    if (DEPLOY_TO_FIRE_INFANTRY.has(attacker.name)) {
        const isDeployed = (attacker.stance as any) === StanceType.Deployed;
        if (isDeployed) {
            return BatchableAction.noTarget(attacker.id, OrderType.DeploySelected, NONCE_GI_UNDEPLOY);
        }
    }

    return withAirCooldown(attacker, BatchableAction.toPoint(attacker.id, OrderType.AttackMove, attackPoint));
}

export function manageAttackMicro(attacker: UnitData, target: UnitData): BatchableAction | null {
    if (attacker.ammo === 0) {
        return null;
    }
    const distance = getDistanceBetweenUnits(attacker, target);
    if (DEPLOY_TO_FIRE_INFANTRY.has(attacker.name)) {
        // Para (deployed weapon) range is 5.
        const deployedWeaponRange = attacker.secondaryWeapon?.maxRange || 5;
        const isDeployed = (attacker.stance as any) === StanceType.Deployed;
        if (!isDeployed && (distance <= deployedWeaponRange || (attacker.attackState as any) === AttackState.JustFired)) {
            return BatchableAction.noTarget(attacker.id, OrderType.DeploySelected, NONCE_GI_DEPLOY);
        } else if (isDeployed && distance > deployedWeaponRange) {
            return BatchableAction.noTarget(attacker.id, OrderType.DeploySelected, NONCE_GI_UNDEPLOY);
        }
    }
    let orderType: OrderType = OrderType.Attack;
    if (target?.rules.canDisguise || (target?.rules as any).underwater) {
        // Disguised (mirage/spy) and underwater targets need a force-attack
        // or our units just sit next to them doing nothing.
        orderType = OrderType.ForceAttack;
    }
    return withAirCooldown(attacker, BatchableAction.toTargetId(attacker.id, orderType, target.id));
}

/**
 *
 * @param attacker
 * @param target
 * @param squadHasAir whether the attacker's squad contains air units (AA gets priority)
 * @param aresContext optional Ares weighting context. When absent — or when
 *        the content authors none of the Ares data — the weighting is exactly
 *        the vanilla one.
 * @returns A number describing the weight of the given target for the attacker, or null if it should not attack it.
 */
export function getAttackWeight(
    attacker: UnitData,
    target: UnitData,
    squadHasAir: boolean = false,
    aresContext?: AresAttackWeightingContext,
    /**
     * The Ares team script's Take Vehicles action: the team's infantry are
     * vehicle thieves, so a vehicle it can hijack is worth much more than
     * one it can only shoot at.
     */
    takesVehicles: boolean = false,
    /**
     * The Ares team script's Garrison Structure action: the team's members
     * garrison a structure rather than hijack one.
     */
    garrisonsStructure: boolean = false,
): number | null {
    const { rx: x, ry: y } = attacker.tile;
    const { rx: hX, ry: hY } = target.tile;

    if (!attacker.primaryWeapon?.projectileRules.isAntiAir && target.zone === ZoneType.Air) {
        return null;
    }

    if (!attacker.primaryWeapon?.projectileRules.isAntiGround && target.zone === ZoneType.Ground) {
        return null;
    }

    const distance = getDistanceBetweenPoints(new Vector2(x, y), new Vector2(hX, hY));

    // Specialist role gates.
    const targetIsBuilding = (target.type as any) === ObjectType.Building;
    if (VEHICLE_HUNTER_NAMES.has(attacker.name) && (target.type as any) !== ObjectType.Vehicle) {
        // Terror drones ignore everything that can't be infested.
        return null;
    }
    if (COMMANDO_NAMES.has(attacker.name) && (target.type as any) === ObjectType.Vehicle) {
        // Tanya/SEAL guns can't scratch vehicles; don't pick that fight.
        return null;
    }

    // Focus-fire shaping: each bonus point is worth ~1 tile of distance.
    let bonus = 0;
    if (COMMANDO_NAMES.has(attacker.name) && targetIsBuilding) {
        // C4 one-shots structures: commandos beeline for them.
        bonus += 12;
    }
    // Ares veterancy: a commando that was promoted to a rank with the C4
    // ability one-shots structures just as a commando does, so it beelines
    // for them too. Without this the ability only ever shows up as a stat.
    if (targetIsBuilding && hasAresVeteranAbility(attacker, VeteranAbility.C4)) {
        bonus += 12;
    }
    // Ares Urban Combat: a bunker that may be raided is worth taking, because
    // the raider takes the building over rather than merely killing it. The
    // raid costs the infantry that go in, so a bunker is only worth a
    // deliberate push when the attacker is infantry that can be spared: a
    // tank cannot raid it at all.
    if (targetIsBuilding &&
        (target.rules as any)?.aresUrbanCombat?.bunkerRaidable === true &&
        (attacker.type as any) === ObjectType.Infantry) {
        bonus += 10;
    }
    if (SUICIDE_NAMES.has(attacker.name) && targetIsBuilding) {
        // A demo truck traded for a war factory is a good trade; for a
        // conscript it is not.
        bonus += 8;
    }
    // The Ares team script's Take Vehicles action turns the team's infantry
    // into vehicle thieves, so a vehicle it can hijack is worth far more
    // than one it can only shoot at.
    if (takesVehicles && (target.type as any) === ObjectType.Vehicle) {
        const hijack = getAresVehicleHijackAction(attacker, target, aresContext?.game as any);
        if (hijack !== "none") {
            bonus += 14;
        }
    }
    // The Ares team script's Garrison Structure action makes the team's
    // members garrison a structure rather than hijack one, so a structure it
    // can enter is worth more than one it can only shoot at.
    if (garrisonsStructure && (target.type as any) === ObjectType.Building) {
        const canGarrison = (target.rules as any)?.canBeOccupied ||
            ((target.rules as any)?.maxNumberOccupants ?? 0) > 0;
        if (canGarrison) {
            bonus += 10;
        }
    }
    // Finish wounded targets instead of spreading damage.
    if (target.maxHitPoints > 0) {
        bonus += (1 - target.hitPoints / target.maxHitPoints) * 8;
    }
    // Ares veterancy: an Elite target has a damage multiplier the attacker
    // has to chew through, so it is worth more attention than a fresh one.
    // A self-healing veteran recovers, so it is a more dangerous target to
    // leave alone, not a safer one.
    const targetVeterancy = veteranThreatOf(target);
    if (targetVeterancy === "elite") {
        bonus += 4;
    }
    else if (targetVeterancy === "veteran") {
        bonus += 2;
    }
    if (hasAresSelfHealingVeterancy(target)) {
        bonus += 5;
    }
    // Ares veterancy: a target that cloaks is harder to find and harder to
    // hit, so it is worth more attention. A target that crushes what it
    // kills is more dangerous to leave alone.
    if (hasAresVeteranAbility(target, VeteranAbility.CLOAK)) {
        bonus += 4;
    }
    if (hasAresVeteranAbility(target, VeteranAbility.CRUSHER)) {
        bonus += 4;
    }
    // Ares AttachEffect: a target carrying an effect that weakens its armour
    // or its firepower is a cheaper kill, so it is worth more attention. The
    // multipliers come from the authored definition on the target's rules.
    const attachEffect = (target.rules as any)?.aresAttachEffect;
    if (attachEffect) {
        const weakens = (attachEffect.armorMultiplier ?? 1) < 1 ||
            (attachEffect.firepowerMultiplier ?? 1) < 1 ||
            (attachEffect.rofMultiplier ?? 1) < 1;
        if (weakens) {
            bonus += 4;
        }
    }
    // Armed targets shoot back; silence them before chewing on walls.
    if (target.primaryWeapon) {
        bonus += 3;
    }
    // Ares IFV modes: an IFV in its repair mode is not fighting, so it is a
    // softer target than one in a firing mode. The mode comes from the
    // authored rules, so a unit that is not an IFV is unaffected.
    const ifvMode = aresIfvModeOf((target as any).rules, (target as any).passengers);
    if (ifvMode && ifvMode.mode === 1) {
        // The repair mode: the weapon is not a weapon, so the target is not
        // shooting back.
        bonus -= 2;
    }
    // Long-range units pick off base defenses first (they outrange them).
    if ((target.rules as any).isBaseDefense && (attacker.primaryWeapon?.maxRange ?? 0) >= 6) {
        bonus += 5;
    }
    // Protect our air force: AA dies first when we brought planes.
    if (squadHasAir && target.primaryWeapon?.projectileRules.isAntiAir) {
        bonus += 5;
    }
    // Harvester snipes win games.
    if (target.rules.harvester) {
        bonus += 6;
    }
    // Ares abduction: a weapon with Abductor=yes captures the target instead
    // of killing it. When the authored rules allow it, prefer an abductable
    // target over a plain kill, because a prisoner is worth more than a corpse.
    // This only applies when the content actually authors the Ares payload.
    //
    // The transport-capacity and disposal side decides whether the shot
    // actually captures: a hold with no room left turns the shot into a
    // plain kill, so the bot must not treat it as a capture then.
    const abduction = evaluateAresAbductionTarget(aresAbductorWeaponOf(attacker), {
        chronoPrison: (target.rules as any)?.aresChronoPrison ?? null,
        maxHitPoints: target.maxHitPoints,
        hitPoints: target.hitPoints,
    });
    if (abduction.eligible && aresAbductionCaptures(attacker, target)) {
        bonus += 10;
    }

    // Ares bounty: the AI spends its units on the victims that pay. The
    // bonus is derived from the victim's AUTHORED bounty value and is gated
    // by the same gates the runtime applies, so a victim that pays nothing
    // never gets the AI's attention.
    const bountyBonus = aresBountyWeighting(aresContext, target);
    if (bountyBonus > 0) {
        bonus += bountyBonus;
    }

    // Ares Ivan bomb: a unit carrying an unreleased bomb is a threat worth
    // removing — it will take everything around it with it.
    const bombThreat = aresIvanBombThreat(target as AresIvanBombTarget);
    if (bombThreat === "death") {
        // A death bomb detonates with its victim, so killing the victim
        // detonates the bomb as well. It is worth far more attention.
        bonus += 12;
    } else if (bombThreat === "time") {
        // A time bomb has a countdown: it can be disarmed or dodged, but it
        // is still worth clearing before the timer runs out.
        bonus += 6;
    }

    // Ares PoweredBy: a building that is the LAST online provider of some
    // enemy unit is worth more than an ordinary structure, because killing
    // it shuts that unit down. The AI must know that, so it spends its
    // units on the provider instead of on the units it powers.
    const poweredByBonus = aresPoweredByTargetBonus(aresContext, target);
    if (poweredByBonus > 0) {
        bonus += poweredByBonus;
    }

    // Ares PoweredBy, the other side: a unit whose providers are ALL gone is
    // already shut down, so it is not shooting back. The AI reads the
    // authored list and the live provider state, so a content with no
    // `PoweredBy` list keeps the plain weighting.
    const dependentValue = aresContext?.poweredByDependentValue?.(target) ?? 0;
    if (dependentValue !== 0) {
        bonus += dependentValue;
    }

    return 1000000 - distance + bonus;
}

/**
 * The Ares data the AI needs to weight a target.
 *
 * Every field is optional and every one of them is absent for a vanilla
 * ruleset, which is what keeps the vanilla target weighting unchanged.
 */
export interface AresAttackWeightingContext {
    /** The game the weighting reads the world from. */
    game?: any;
    /** The AI's own hunter type's authored bounty payload. */
    hunterBounty?: AresBountyHunterContext["hunterBounty"];
    /** The global bounty gates and the AI's owned building names. */
    bounty?: AresBountyWeightingContext;
    /**
     * Per-target bounty gates. The victim's country `GivesBounty` flag and
     * its allied status differ per enemy house, so the caller resolves them
     * for the target at hand.
     */
    resolveVictimBountyGates?(target: UnitData): { victimGivesBounty?: boolean; victimIsAllied?: boolean };
    /**
     * Ares PoweredBy: resolves whether the given target is the last online
     * provider of some enemy unit. Undefined when the content authors no
     * `PoweredBy` list.
     */
    isCriticalPoweredByProvider?(target: UnitData): boolean;
    /**
     * Ares PoweredBy, the other side: resolves what a dependent unit is
     * worth while its power is cut. Undefined when the content authors no
     * `PoweredBy` list.
     */
    poweredByDependentValue?(target: UnitData): number;
}

/**
 * The bonus for a building that is the last online provider of an enemy
 * `PoweredBy` unit.
 *
 * Killing the provider shuts the dependent unit down, so the provider is
 * worth more than an ordinary structure. Zero when the content authors no
 * `PoweredBy` list, which keeps the vanilla weighting untouched.
 */
export function aresPoweredByTargetBonus(
    context: AresAttackWeightingContext | undefined,
    target: UnitData,
): number {
    if (!context?.isCriticalPoweredByProvider) {
        return 0;
    }
    return context.isCriticalPoweredByProvider(target) ? 8 : 0;
}

/**
 * The bounty bonus for the given target.
 *
 * Zero when the content authors none of the bounty data, so the vanilla
 * weighting is untouched.
 */
export function aresBountyWeighting(
    context: AresAttackWeightingContext | undefined,
    target: UnitData,
): number {
    if (!context) {
        return 0;
    }
    if (!aresBountyHunterEnabled(context.hunterBounty)) {
        return 0;
    }
    const weighting = context.bounty;
    if (!weighting) {
        return 0;
    }
    const gates = context.resolveVictimBountyGates?.(target) ?? {};
    const eligible = aresBountyEligibleFor(
        { hunterBounty: context.hunterBounty },
        {
            bountyEnablers: weighting.bountyEnablers,
            ownedBuildingNames: weighting.ownedBuildingNames,
            victimGivesBounty: gates.victimGivesBounty,
            victimIsAllied: gates.victimIsAllied,
        },
        target as AresBountyTarget,
    );
    if (!eligible) {
        return 0;
    }
    return aresBountyTargetBonus(weighting, target as AresBountyTarget);
}

/**
 * The authored Ares Abductor payload of a unit's weapon, when it has one.
 *
 * The AI reaches weapon rules through `UnitData.primaryWeapon.rules`, which
 * the API exposes alongside the parsed `aresChronoPrison` payload.
 */
export function aresAbductorWeaponOf(attacker: UnitData): AresAbductorWeapon | null {
    const weaponRules: any = attacker.primaryWeapon?.rules;
    const chronoPrison = weaponRules?.aresChronoPrison;
    if (!chronoPrison?.abductor) {
        return null;
    }
    return {
        abductor: true,
        temporal: chronoPrison.temporal,
        changeOwner: chronoPrison.changeOwner,
        abductBelowPercent: chronoPrison.abductBelowPercent,
        maxHealth: chronoPrison.maxHealth,
    };
}

/**
 * Whether the abduction attempt actually captures the target.
 *
 * Antares rejects the abduction when the victim is bigger than the
 * transport's size limit or than the room left in the hold, and the victim
 * is then killed by the ordinary damage path. The AI has to see that: a
 * full hold turns the shot into a plain kill, so the bot must not pay the
 * "prisoner" bonus for it.
 *
 * The hold state comes from the API snapshot, which reports it for every
 * unit that has a transport hold.
 */
export function aresAbductionCaptures(attacker: UnitData, target: UnitData): boolean {
    const hold = (attacker as any)?.abductionHold;
    if (!hold) {
        // Without a hold snapshot the bot cannot tell; the runtime's own
        // eligibility gates already decided the shot is worth taking.
        return true;
    }
    const victimSize = Number((target.rules as any)?.size ?? 0);
    return aresAbductionHoldAccepts(
        {
            capacity: hold.capacity,
            occupied: hold.occupied,
            available: hold.available,
            sizeLimit: hold.sizeLimit,
            passengerCount: 0,
        },
        victimSize,
    );
}

/**
 * The threat a unit's Ares veterancy represents.
 *
 * `veteranLevel` is the retail rank (None/Veteran/Elite). The Ares
 * `VeteranAbilities` / `EliteAbilities` lists decide what that rank actually
 * does for a given TechnoType, so a unit that heals itself is a more
 * dangerous wounded target than one that cannot.
 */
export function veteranThreatOf(unit: UnitData): "none" | "veteran" | "elite" {
    const level = unit.veteranLevel;
    if (level >= VeteranLevel.Elite) return "elite";
    if (level >= VeteranLevel.Veteran) return "veteran";
    return "none";
}

/**
 * True when the unit's authored Ares veterancy gives it an ability.
 *
 * The `VeteranAbilities` and `EliteAbilities` lists decide what a rank
 * actually does for a given TechnoType, so the AI has to read them rather
 * than assume what a rank means.
 */
export function hasAresVeteranAbility(unit: UnitData, ability: VeteranAbility): boolean {
    const rules: any = unit.rules;
    const veteran = rules?.veteranAbilities;
    const elite = rules?.eliteAbilities;
    const has = (set: unknown) => !!set && typeof (set as Set<number>).has === "function"
        && (set as Set<number>).has(ability);
    if (unit.veteranLevel >= VeteranLevel.Elite && has(elite)) return true;
    if (unit.veteranLevel >= VeteranLevel.Veteran && has(veteran)) return true;
    return false;
}

/**
 * True when the unit's authored Ares veterancy lets it recover on its own.
 *
 * A self-healing target must not be treated as nearly finished just because
 * it is currently hurt.
 */
export function hasAresSelfHealingVeterancy(unit: UnitData): boolean {
    const rules: any = unit.rules;
    const veteran = rules?.veteranAbilities;
    const elite = rules?.eliteAbilities;
    const selfHeal = VeteranAbility.SELF_HEAL;
    const has = (set: unknown) => !!set && typeof (set as Set<number>).has === "function"
        && (set as Set<number>).has(selfHeal);
    if (unit.veteranLevel >= VeteranLevel.Elite && has(elite)) return true;
    if (unit.veteranLevel >= VeteranLevel.Veteran && has(veteran)) return true;
    return false;
}
