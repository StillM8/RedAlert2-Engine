/**
 * AI-side Chronoshift eligibility.
 *
 * The runtime Chronosphere path already honours the Ares Chronoshift rules
 * (`Chronoshift.Allow`, `Chronoshift.IsVehicle`, `SW.AffectsTarget`, ...).
 * The built-in AI, however, decided whether to chronoshift its own push with a
 * hard-coded "majority of the squad are vehicles" heuristic, so it would
 * happily teleport a push that the rules forbid from being chronoshifted, and
 * would refuse to teleport a push the rules explicitly allow.
 *
 * This module derives the AI's squad eligibility from the same authored data
 * the runtime uses, so both agree. It is deliberately generic: it reads the
 * parsed Ares payloads rather than looking for a particular mod's unit names.
 */
import {
    decideAresChronoshiftEligibility,
    type AresChronosphereEligibilityRules,
    type AresChronoshiftRules,
} from "./AresChronoshift";

/**
 * Build the Chronosphere eligibility rules from a parsed Ares superweapon
 * definition.
 *
 * The runtime Chronosphere effect reads the same fields (see
 * `SuperWeaponsTrait`), so the AI and the runtime agree on which categories a
 * Chronosphere may affect.
 */
export function aresChronosphereRulesFromSuperweapon(
    ares: { swAffectsTarget?: string } & Record<string, unknown> | null | undefined,
): AresChronosphereEligibilityRules | undefined {
    if (!ares) return undefined;
    return {
        affectedTargets: ares.swAffectsTarget,
        reconsiderBuildings: ares.chronosphereReconsiderBuildings as boolean | undefined,
        killOrganic: ares.chronosphereKillOrganic as boolean | undefined,
        killTeleporters: ares.chronosphereKillTeleporters as boolean | undefined,
        affectsIronCurtain: ares.chronosphereAffectsIronCurtain as boolean | undefined,
        affectsUnwarpable: ares.chronosphereAffectsUnwarpable as boolean | undefined,
        affectsUndeployable: ares.chronosphereAffectsUndeployable as boolean | undefined,
        blowUnplaceable: ares.chronosphereBlowUnplaceable as boolean | undefined,
        killCargo: ares.chronosphereKillCargo as boolean | undefined,
    };
}

export type AresChronoshiftSquadCategory = "infantry" | "unit" | "building";

export interface AresChronoshiftCandidate {
    /** The candidate's authored Ares Chronoshift payload, if it has one. */
    chronoshift?: Partial<AresChronoshiftRules> | null;
    /** The candidate's object category. */
    category: AresChronoshiftSquadCategory;
}

export interface AresChronoshiftSquadEvaluation {
    /** True when every member of the squad may be chronoshifted. */
    eligible: boolean;
    /** How many members are eligible. */
    eligibleCount: number;
    /** How many members were considered. */
    totalCount: number;
    /** The category the squad was evaluated as. */
    effectiveCategory?: AresChronoshiftSquadCategory;
    /** Why the squad was rejected, when it was. */
    reason?: string;
}

/**
 * Evaluate whether a whole squad may be chronoshifted.
 *
 * A chronoshift moves the squad as one unit, so a single ineligible member
 * makes the whole push ineligible: teleporting the rest would strand the
 * ineligible unit, which is exactly what `Chronoshift.Allow=no` is meant to
 * prevent.
 */
export function evaluateAresChronoshiftSquad(
    candidates: readonly AresChronoshiftCandidate[],
    chronosphere: AresChronosphereEligibilityRules | null | undefined,
): AresChronoshiftSquadEvaluation {
    if (candidates.length === 0) {
        return { eligible: false, eligibleCount: 0, totalCount: 0, reason: "empty-squad" };
    }

    let eligibleCount = 0;
    let effectiveCategory: AresChronoshiftSquadCategory | undefined;
    let firstRejection: string | undefined;

    for (const candidate of candidates) {
        const decision = decideAresChronoshiftEligibility({
            objectCategory: candidate.category,
            techno: candidate.chronoshift ?? undefined,
            chronosphere: chronosphere ?? undefined,
        });
        if (decision.eligible) {
            eligibleCount++;
            // A mixed squad lands as the weakest common category.
            effectiveCategory = mergeCategories(effectiveCategory, decision.effectiveCategory);
        }
        else if (firstRejection === undefined) {
            firstRejection = decision.reason;
        }
    }

    if (eligibleCount !== candidates.length) {
        return {
            eligible: false,
            eligibleCount,
            totalCount: candidates.length,
            effectiveCategory,
            reason: firstRejection ?? "ineligible-member",
        };
    }

    return {
        eligible: true,
        eligibleCount,
        totalCount: candidates.length,
        effectiveCategory,
    };
}

function mergeCategories(
    current: AresChronoshiftSquadCategory | undefined,
    next: AresChronoshiftSquadCategory | undefined,
): AresChronoshiftSquadCategory | undefined {
    if (current === undefined) return next;
    if (next === undefined) return current;
    // "unit" is the broader category, so it wins over "infantry".
    if (current === "unit" || next === "unit") return "unit";
    if (current === "building" || next === "building") return "building";
    return current;
}
