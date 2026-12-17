import { describe, expect, test } from "bun:test";
import { FlashTrait } from "@/game/gameobject/trait/FlashTrait";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { Palette } from "@/data/Palette";
import { Color } from "@/util/Color";
import { flashPalette } from "@/engine/renderable/fx/FlashPalette";

/**
 * The retail damage flash.
 *
 * An object that takes damage flashes white for a few frames, so the player
 * sees that the hit landed.
 */
describe("the damage flash", () => {
    test("an object that has not been hit does not flash", () => {
        const trait = new FlashTrait();
        expect(trait.isFlashing()).toBe(false);
        expect(trait.getRemainingFrames()).toBe(0);
    });

    test("a hit makes the object flash", () => {
        const trait = new FlashTrait();
        trait.flash(FlashTrait.DEFAULT_DURATION);
        expect(trait.isFlashing()).toBe(true);
        expect(trait.getRemainingFrames()).toBe(FlashTrait.DEFAULT_DURATION);
    });

    test("a shorter flash does not shorten a longer one", () => {
        const trait = new FlashTrait();
        trait.flash(30);
        trait.flash(5);
        expect(trait.getRemainingFrames()).toBe(30);
    });

    test("the flash runs out", () => {
        const trait = new FlashTrait();
        trait.flash(2);
        trait[NotifyTick.onTick]();
        expect(trait.isFlashing()).toBe(true);
        trait[NotifyTick.onTick]();
        expect(trait.isFlashing()).toBe(false);
    });

    test("the flash is part of the object's fingerprint", () => {
        const first = new FlashTrait();
        const second = new FlashTrait();
        expect(first.getHash()).toBe(second.getHash());
        first.flash(10);
        expect(first.getHash()).not.toBe(second.getHash());
    });

    test("the flash survives the save container round trip", () => {
        const trait = new FlashTrait();
        trait.flash(12);
        const state = trait.captureState();

        const restored = new FlashTrait();
        restored.restoreState(state);
        expect(restored.getRemainingFrames()).toBe(12);
        expect(restored.getHash()).toBe(trait.getHash());
    });

    test("the flashed palette is white", () => {
        const palette = new Palette({
            colors: [new Color(255, 0, 0), new Color(0, 255, 0), new Color(10, 20, 30)],
        });
        const flashed = flashPalette(palette);
        for (const color of flashed.colors) {
            expect(color.r).toBe(color.g);
            expect(color.g).toBe(color.b);
        }
        // The original is untouched.
        expect(palette.colors[0].r).toBe(255);
        expect(palette.colors[0].g).toBe(0);
    });
});
