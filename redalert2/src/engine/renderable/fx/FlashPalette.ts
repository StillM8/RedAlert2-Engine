import { Palette } from "@/data/Palette";

/**
 * The retail damage flash.
 *
 * An object that takes damage flashes white for a few frames, so the player
 * sees that the hit landed. The retail game uses seven frames, and Ares lets
 * a warhead name its own `Flash.Duration`.
 *
 * The flash is drawn by whiteing the object's palette, which is the
 * cheapest way to make every colour of it read as white.
 */

/** The frames the retail flash lasts. */
export const ARES_FLASH_DEFAULT_DURATION = 7;

/**
 * A palette with every colour whited out.
 *
 * The palette is cloned rather than changed in place, so the original
 * survives and the object goes back to its own colours when the flash is
 * over.
 */
export function flashPalette(palette: Palette): Palette {
    const flashed = palette.clone();
    for (const color of flashed.colors) {
        const peak = Math.max(color.r, color.g, color.b);
        if (peak <= 0) {
            continue;
        }
        // The colour keeps its brightness but loses its hue, so the object
        // reads as white rather than as a different colour.
        color.r = peak;
        color.g = peak;
        color.b = peak;
    }
    return flashed;
}
