/**
 * The Ares secret-lab presentation.
 *
 * A secret lab pays the capturing house a bonus. The payout itself is
 * simulation state and lives in `AresSecretLabRuntime`; this module owns the
 * part the player sees: the animation and sound the lab plays when it pays
 * out, and the visual the map-reveal boon leaves behind.
 *
 * Both are presentation only: they never change what the simulation does,
 * and they never consume the shared PRNG, so two lockstep peers always agree
 * about what is on screen.
 */
import { PaletteType } from "@/engine/type/PaletteType";
import { fnv32aStrings } from "@/util/math";

/**
 * The animation a secret lab plays when it pays out.
 *
 * The animation name is the Ares `SECRETLAB` animation. It is only played
 * when the content authors the animation: a ruleset without the art file
 * simply has no flourish.
 */
export const ARES_SECRET_LAB_ANIMATION = "SECRETLAB";

/**
 * The sound a secret lab plays when it pays out.
 *
 * The sound is the retail `EVA_SecretLabCaptured` announcement, which the
 * retail rules reference from the lab's own section. It is optional: a
 * content without the sound file plays nothing.
 */
export const ARES_SECRET_LAB_SOUND = "EVA_SecretLabCaptured";

/**
 * The visual the map-reveal boon leaves on the map.
 *
 * Ares' reveal boon uncovers the whole map for the capturing house. The
 * engine's shroud already does the uncovering; what is left for the
 * presentation layer is the announcement that it happened, so the player can
 * tell a secret-lab reveal from a spy satellite's map view.
 */
export const ARES_SECRET_LAB_REVEAL_VISUAL = "SECRETLAB_REVEAL";

/**
 * The presentation a secret lab emits when it pays out.
 *
 * The state is the selection, not the asset bytes: the assets come from the
 * content and the selection is what a save has to preserve.
 */
export interface AresSecretLabPresentation {
    /** The animation the lab plays. */
    readonly animation?: string;
    /** The sound the lab plays. */
    readonly sound?: string;
    /** The palette the animation uses, when it is palette-specific. */
    readonly paletteType?: PaletteType;
    /** The name of the custom palette, when it is palette-specific. */
    readonly customPaletteName?: string;
}

/**
 * The presentation a payout emits.
 *
 * The animation and the sound are only present when the content authors
 * them, so a vanilla ruleset produces no presentation at all.
 */
export function resolveAresSecretLabPresentation(
    options: {
        animation?: string;
        sound?: string;
        paletteType?: PaletteType;
        customPaletteName?: string;
    } = {},
): AresSecretLabPresentation {
    const animation = typeof options.animation === "string" && options.animation.trim().length > 0
        ? options.animation.trim()
        : ARES_SECRET_LAB_ANIMATION;
    const sound = typeof options.sound === "string" && options.sound.trim().length > 0
        ? options.sound.trim()
        : ARES_SECRET_LAB_SOUND;
    return {
        animation,
        sound,
        ...(options.paletteType !== undefined ? { paletteType: options.paletteType } : {}),
        ...(options.customPaletteName !== undefined ? { customPaletteName: options.customPaletteName } : {}),
    };
}

/**
 * The presentation the map-reveal boon emits.
 *
 * The reveal boon uncovers the map for the capturing house. The visual is
 * the same lab animation, so the player sees the same flourish whether the
 * lab paid money or paid information.
 */
export function resolveAresSecretLabRevealPresentation(
    options: {
        animation?: string;
        paletteType?: PaletteType;
        customPaletteName?: string;
    } = {},
): AresSecretLabPresentation {
    const animation = typeof options.animation === "string" && options.animation.trim().length > 0
        ? options.animation.trim()
        : ARES_SECRET_LAB_ANIMATION;
    return {
        animation,
        sound: ARES_SECRET_LAB_SOUND,
        ...(options.paletteType !== undefined ? { paletteType: options.paletteType } : {}),
        ...(options.customPaletteName !== undefined ? { customPaletteName: options.customPaletteName } : {}),
    };
}

/**
 * The hash of a presentation selection.
 *
 * The selection is part of what a save carries, so it is hashed with the
 * rest of the Ares presentation state.
 */
export function getAresSecretLabPresentationHash(presentation: AresSecretLabPresentation): number {
    return fnv32aStrings([
        "AresSecretLabPresentation",
        presentation.animation ?? "",
        presentation.sound ?? "",
        presentation.paletteType ?? "",
        presentation.customPaletteName ?? "",
    ]);
}
