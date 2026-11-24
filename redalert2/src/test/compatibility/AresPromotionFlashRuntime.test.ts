import { describe, expect, test } from "bun:test";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { advanceAresPromotionFlash, isAresPromotionFlashActive, startAresPromotionFlash } from "@/extensions/ares/AresPromotionFlashRuntime";

describe("Ares promotion flash runtime", () => {
    test("prefers per-type flash frames and falls back to global timers", () => {
        const state = startAresPromotionFlash({ level: VeteranLevel.None, ticksRemaining: 0 }, VeteranLevel.Veteran, { veteranFlash: 7, veteranFlashTimer: 3 });
        expect(state.ticksRemaining).toBe(7);
        const elite = startAresPromotionFlash(state, VeteranLevel.Elite, { eliteFlashTimer: 4 });
        expect(elite.ticksRemaining).toBe(4);
    });
    test("counts down deterministically and never goes negative", () => {
        let state = startAresPromotionFlash({ level: VeteranLevel.None, ticksRemaining: 0 }, VeteranLevel.Veteran, { veteranFlash: 2 });
        expect(isAresPromotionFlashActive(state)).toBe(true);
        state = advanceAresPromotionFlash(state);
        state = advanceAresPromotionFlash(state);
        state = advanceAresPromotionFlash(state);
        expect(state.ticksRemaining).toBe(0);
        expect(isAresPromotionFlashActive(state)).toBe(false);
    });
});
