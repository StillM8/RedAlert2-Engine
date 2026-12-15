/**
 * The Ares promotion flourish: what a unit shows when it is promoted.
 *
 * Antares' `TechnoExt::HandlePromotion` does three things at once: it plays a
 * sound, it announces the promotion over EVA, and it starts the unit's
 * "flashing" timer for `Promote.VeteranFlash`/`Promote.EliteFlash` frames.
 * The three are governed by one rule set, so they are decided together here
 * rather than in three separate places.
 *
 * The rule also decides who *gets* a flourish. Antares promotes the
 * passengers of a transport with `HandlePromotion(passenger, true, false)`:
 * the passengers change rank, but they stay silent and they do not flash,
 * because the transport's owner is the one who earned the promotion. The
 * engine used to announce and flash every passenger as well, which is what
 * this module exists to stop.
 *
 * Everything here is a pure function of authored data plus the rank that was
 * reached. No randomness is involved, so two lockstep clients always agree.
 */

import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";

export type AresPromotionFlourishStage = "veteran" | "elite";

export interface AresPromotionFlourishRules {
    /** Per-type Promote.VeteranSound; falls back to the global sound. */
    veteranSound?: string;
    /** Per-type Promote.EliteSound; falls back to the global sound. */
    eliteSound?: string;
    /** Per-type Promote.VeteranFlash, in frames; falls back to the global timer. */
    veteranFlash?: number;
    /** Per-type Promote.EliteFlash, in frames; falls back to the global timer. */
    eliteFlash?: number;
    /** [AudioVisual] VeteranFlashTimer, in frames. */
    veteranFlashTimer?: number;
    /** [AudioVisual] EliteFlashTimer, in frames. */
    eliteFlashTimer?: number;
    /** Per-type EVA.VeteranPromoted; falls back to EVA_UnitPromoted. */
    evaVeteranPromoted?: string;
    /** Per-type EVA.ElitePromoted; falls back to EVA_UnitPromoted. */
    evaElitePromoted?: string;
    /** Promote.IncludePassengers: the passengers of a transport change rank too. */
    includePassengers?: boolean;
}

export interface AresPromotionFlourishDecision {
    /** The rank the flourish belongs to. */
    readonly stage: AresPromotionFlourishStage;
    /** The rank that was reached, for the consumer that needs the number. */
    readonly level: VeteranLevel;
    /** The authored sound, or undefined when neither the type nor the globals name one. */
    readonly sound?: string;
    /** The authored EVA announcement, or undefined when none is named. */
    readonly eva?: string;
    /** How many frames the unit flashes for. Zero means it does not flash. */
    readonly flashFrames: number;
    /** Whether the promotion is announced over EVA at all. */
    readonly announce: boolean;
    /** Whether the unit flashes. */
    readonly flash: boolean;
}

/** The stage a rank belongs to. Veteran and Elite are the only two Ares has. */
export function resolveAresPromotionStage(level: VeteranLevel | number): AresPromotionFlourishStage {
    return level >= VeteranLevel.Elite ? "elite" : "veteran";
}

function resolveFlashFrames(
    stage: AresPromotionFlourishStage,
    rules: AresPromotionFlourishRules,
): number {
    const authored = stage === "elite"
        ? rules.eliteFlash ?? rules.eliteFlashTimer
        : rules.veteranFlash ?? rules.veteranFlashTimer;
    if (!Number.isFinite(authored)) {
        return 0;
    }
    // Antares stores the flash duration in a signed integer, and a negative
    // duration means "no flash" rather than "flash for a very long time".
    return Math.max(0, Math.trunc(authored as number));
}

/**
 * Decide the promotion flourish.
 *
 * `silent` is Antares' own flag: it suppresses the sound and the EVA
 * announcement. `flash` is a separate flag that suppresses the flashing
 * timer. Antares uses `HandlePromotion(passenger, true, false)` for the
 * passengers of a transport, so they are silent *and* unflashed, but the two
 * flags are independent: a silent promotion may still flash.
 */
export function resolveAresPromotionFlourish(
    level: VeteranLevel | number,
    rules: AresPromotionFlourishRules = {},
    options: { silent?: boolean; flash?: boolean } = {},
): AresPromotionFlourishDecision {
    const stage = resolveAresPromotionStage(level);
    const silent = options.silent === true;
    const wantsFlash = options.flash !== false;
    const flashFrames = wantsFlash ? resolveFlashFrames(stage, rules) : 0;
    const sound = stage === "elite" ? rules.eliteSound : rules.veteranSound;
    const eva = stage === "elite" ? rules.evaElitePromoted : rules.evaVeteranPromoted;
    return {
        stage,
        level: level as VeteranLevel,
        sound,
        eva,
        flashFrames,
        announce: !silent,
        flash: flashFrames > 0,
    };
}

/**
 * Whether the passengers of a promoted transport change rank with it.
 *
 * Antares reads `Promote.IncludePassengers` from the *type* of the promoted
 * unit, so the decision belongs to the transport, not to the passenger.
 */
export function shouldAresPromotionIncludePassengers(rules: AresPromotionFlourishRules): boolean {
    return rules.includePassengers === true;
}
