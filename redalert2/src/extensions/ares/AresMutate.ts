/**
 * Antares 3.0p1 `[SuperWeapon]` keys for the Genetic Mutator.
 *
 * The reference is the Antares 3.0p1 `src/Misc/SWTypes/GeneticMutator.cpp`.
 *
 * The three switches decide which infantry the mutator affects:
 *
 * - `Mutate.IgnoreCyborg` — cyborg infantry are left alone.
 * - `Mutate.IgnoreNotHuman` — non-human infantry are left alone.
 * - `Mutate.KillNatural` — natural infantry are killed instead of mutated.
 *
 * Every helper returns the retail behaviour when the content authors none of
 * the keys, so a vanilla Red Alert 2 or Yuri's Revenge ruleset is unaffected.
 */

export interface AresMutateRules {
    /** Cyborg infantry are not mutated. */
    ignoreCyborg: boolean;
    /** Non-human infantry are not mutated. */
    ignoreNotHuman: boolean;
    /** Natural infantry are killed instead of mutated. */
    killNatural: boolean;
}

export const ARES_DEFAULT_MUTATE_RULES: AresMutateRules = {
    ignoreCyborg: false,
    ignoreNotHuman: false,
    killNatural: false,
};

/**
 * Decide whether the mutator affects one infantry type.
 *
 * `cyborg`, `notHuman` and `natural` describe the victim's TechnoType.
 */
export function isAresMutateAffected(
    rules: AresMutateRules | undefined,
    target: { cyborg?: boolean; isHuman?: boolean; natural?: boolean },
): boolean {
    const effective = rules ?? ARES_DEFAULT_MUTATE_RULES;
    if (effective.ignoreCyborg && target.cyborg === true) {
        return false;
    }
    if (effective.ignoreNotHuman && target.isHuman === false) {
        return false;
    }
    return true;
}

/**
 * Whether the mutator kills the victim instead of mutating it.
 */
export function doesAresMutateKill(
    rules: AresMutateRules | undefined,
    target: { natural?: boolean },
): boolean {
    const effective = rules ?? ARES_DEFAULT_MUTATE_RULES;
    return effective.killNatural && target.natural === true;
}
