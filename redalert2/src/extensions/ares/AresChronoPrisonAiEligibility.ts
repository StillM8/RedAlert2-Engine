/**
 * AI-side Ares Chronosphere Prison (abduction) eligibility.
 *
 * Ares lets a weapon abduct enemy units into its transport instead of killing
 * them. The runtime path supports this, but the built-in AI never used it:
 * it had no notion of an abductor weapon, so an Ares mission that relies on
 * abduction would be fought the wrong way.
 *
 * This module keeps the decision generic and data-driven. It reads the
 * authored Ares payloads rather than looking for a particular mod's unit or
 * weapon names, so it works for any content that uses the feature.
 */
import type { AresChronoPrisonTechnoRules } from "./AresChronoPrisons";

export interface AresAbductorWeapon {
    /** Weapon.Abductor; the weapon abducts instead of killing. */
    abductor: boolean;
    /** Weapon.Abductor.Temporal; the abductee is time-warped. */
    temporal?: boolean;
    /** Weapon.Abductor.ChangeOwner; the abductee changes house. */
    changeOwner?: boolean;
    /** Weapon.Abductor.AbductBelowPercent, normalized to 0..1. */
    abductBelowPercent?: number;
    /** Weapon.Abductor.MaxHealth; 0 disables the health ceiling. */
    maxHealth?: number;
}

export interface AresAbductorUnit {
    /** The unit's authored Ares chrono-prison payload, if it has one. */
    chronoPrison?: Partial<AresChronoPrisonTechnoRules> | null;
    /** The unit's own health fraction, 0..1, when known. */
    healthFraction?: number;
    /** The unit's maximum hit points, when known. */
    maxHitPoints?: number;
    /** The unit's current hit points, when known. */
    hitPoints?: number;
    /** True when the unit is a vehicle that can hold abductees. */
    canCarry?: boolean;
}

export interface AresAbductionEvaluation {
    /** True when the unit may be abducted by this weapon. */
    eligible: boolean;
    /** Why the unit was rejected, when it was. */
    reason?: "immune-to-abduction" | "above-health-gate" | "no-capacity";
}

/**
 * Decide whether a specific target may be abducted.
 *
 * The rules are:
 *  - `ImmuneToAbduction=yes` excludes the unit outright.
 *  - `Abductor.AbductBelowPercent` only abducts a unit whose health is at or
 *    below that fraction (0..1). A unit at full health is not abductable.
 *  - `Abductor.MaxHealth` excludes units above an absolute health ceiling.
 */
export function evaluateAresAbductionTarget(
    weapon: AresAbductorWeapon | null | undefined,
    target: AresAbductorUnit,
): AresAbductionEvaluation {
    if (!weapon?.abductor) {
        return { eligible: false, reason: "no-capacity" };
    }
    if (target.chronoPrison?.immuneToAbduction) {
        return { eligible: false, reason: "immune-to-abduction" };
    }

    const healthFraction = resolveHealthFraction(target);
    const belowPercent = weapon.abductBelowPercent ?? 1;
    if (healthFraction !== undefined && healthFraction > belowPercent) {
        return { eligible: false, reason: "above-health-gate" };
    }

    const maxHealth = weapon.maxHealth ?? 0;
    if (maxHealth > 0 && target.hitPoints !== undefined && target.hitPoints > maxHealth) {
        return { eligible: false, reason: "above-health-gate" };
    }

    return { eligible: true };
}

/** True when the weapon can abduct at all, regardless of the target. */
export function isAresAbductorWeapon(
    weapon: AresAbductorWeapon | null | undefined,
): boolean {
    return !!weapon?.abductor;
}

function resolveHealthFraction(target: AresAbductorUnit): number | undefined {
    if (target.healthFraction !== undefined) return target.healthFraction;
    if (target.maxHitPoints !== undefined && target.maxHitPoints > 0 && target.hitPoints !== undefined) {
        return target.hitPoints / target.maxHitPoints;
    }
    return undefined;
}
