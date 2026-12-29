/**
 * Applies the Antares `[UISettings]` colours to the engine's web interface.
 *
 * Antares reads `Color.Border1`, `Color.Border2`, `Color.Caret` and
 * `Color.Selection` from the `[UISettings]` section of `uimd.ini`. The engine
 * renders its interface with CSS, so the retail colour values are published
 * as CSS custom properties that the stylesheet can consume.
 *
 * Nothing is published when the content authors none of the keys, so a
 * vanilla Red Alert 2 or Yuri's Revenge install keeps the interface it has
 * today.
 */

import {
    aresColorToCss,
    parseAresUiColorRules,
    type AresUiColorRules,
} from "@/extensions/ares/AresUiSettings";

/** The CSS custom properties the stylesheet reads. */
export const ARES_UI_COLOR_CSS_VARIABLES = {
    border1: "--ra2-ares-ui-border1",
    border2: "--ra2-ares-ui-border2",
    caret: "--ra2-ares-ui-caret",
    selection: "--ra2-ares-ui-selection",
} as const;

interface UiSectionLike {
    entries: ReadonlyMap<string, string | string[]>;
}

/**
 * Parse the Ares `[UISettings]` colours from a UI INI section.
 */
export function parseAresUiColorRulesFromSection(
    section: UiSectionLike | undefined,
): AresUiColorRules | undefined {
    return parseAresUiColorRules(section);
}

/**
 * Apply the Ares interface colours to a document.
 *
 * The document is optional so the function can be used in tests and in
 * headless environments. Returns the properties that were published.
 */
export function applyAresUiColors(
    colors: AresUiColorRules | undefined,
    document?: Document | null,
): Record<string, string> {
    if (!colors) return {};
    const published: Record<string, string> = {
        [ARES_UI_COLOR_CSS_VARIABLES.border1]: aresColorToCss(colors.border1),
        [ARES_UI_COLOR_CSS_VARIABLES.border2]: aresColorToCss(colors.border2),
        [ARES_UI_COLOR_CSS_VARIABLES.caret]: aresColorToCss(colors.caret),
        [ARES_UI_COLOR_CSS_VARIABLES.selection]: aresColorToCss(colors.selection),
    };
    const root = document?.documentElement;
    if (root?.style) {
        for (const [name, value] of Object.entries(published)) {
            root.style.setProperty(name, value);
        }
    }
    return published;
}
