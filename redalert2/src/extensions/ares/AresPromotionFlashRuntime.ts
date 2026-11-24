import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";

/** Deterministic state machine for Ares Promote.*Flash presentation. */
export interface AresPromotionFlashState {
    level: VeteranLevel;
    ticksRemaining: number;
}

export interface AresPromotionFlashRules {
    veteranFlash?: number;
    eliteFlash?: number;
    veteranFlashTimer?: number;
    eliteFlashTimer?: number;
}

export function startAresPromotionFlash(
    state: AresPromotionFlashState,
    level: VeteranLevel,
    rules: AresPromotionFlashRules,
): AresPromotionFlashState {
    const authored = level >= VeteranLevel.Elite
        ? rules.eliteFlash ?? rules.eliteFlashTimer ?? 0
        : rules.veteranFlash ?? rules.veteranFlashTimer ?? 0;
    return { level, ticksRemaining: Math.max(0, Math.trunc(Number(authored) || 0)) };
}

export function advanceAresPromotionFlash(state: AresPromotionFlashState): AresPromotionFlashState {
    return state.ticksRemaining > 0
        ? { ...state, ticksRemaining: state.ticksRemaining - 1 }
        : state;
}

export function isAresPromotionFlashActive(state: AresPromotionFlashState): boolean {
    return state.ticksRemaining > 0;
}
