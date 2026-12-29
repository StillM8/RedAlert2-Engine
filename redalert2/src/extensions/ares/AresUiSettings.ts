/**
 * Antares 3.0p1 UI settings that the engine did not read yet.
 *
 * The reference is the Antares 3.0p1 `src/Ares.UISettings.cpp` (which reads
 * the `[UISettings]` section of `uimd.ini`) and `src/Ares.GlobalControls.cpp`
 * (which reads the `[Graphics.Advanced]` section of `Ares.ini`).
 *
 * Every parser returns `undefined` when the authored content omits the key,
 * so a vanilla Red Alert 2 or Yuri's Revenge install keeps exactly the
 * presentation it has today.
 */

export interface AresUiColorRules {
    /** `Color.Border1`: the outer window border. */
    border1: number;
    /** `Color.Border2`: the inner window border. */
    border2: number;
    /** `Color.Caret`: the text caret colour. */
    caret: number;
    /** `Color.Selection`: the selection highlight colour. */
    selection: number;
}

export interface AresGraphicsAdvancedRules {
    /**
     * `Graphics.Advanced`/`DirectX.Force`: the forced renderer.
     *
     * Antares accepts `hardware` and `emulation`. The engine has no
     * DirectX backend, so the value is honoured as an explicit rendering
     * preference rather than as a driver switch.
     */
    directXForce?: "hardware" | "emulation";
}

interface IniSectionLike {
    entries: ReadonlyMap<string, string | string[]>;
}

function normalizeKey(value: string): string {
    return value.trim().toLocaleLowerCase("en-US");
}

/** Read an INI key case-insensitively, because INI key spelling is not significant. */
function findEntry(
    section: IniSectionLike,
    key: string,
): string | string[] | undefined {
    const wanted = normalizeKey(key);
    for (const [entryKey, value] of section.entries) {
        if (normalizeKey(entryKey) === wanted) return value;
    }
    return undefined;
}

function firstValue(value: string | string[] | undefined): string | undefined {
    if (Array.isArray(value)) return value[0];
    return value;
}

/**
 * Parse a colour value.
 *
 * Antares reads a colour as a decimal number in the retail `0xRRGGBB`
 * layout. A value with a leading `#` is accepted as a convenience.
 */
function parseColor(value: string | undefined, fallback: number): number {
    if (value === undefined) return fallback;
    const text = value.trim();
    if (!text) return fallback;
    const body = text.startsWith("#") ? text.slice(1) : text;
    const parsed = Number(body);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.trunc(parsed);
}

/**
 * Parse the Antares `[UISettings]` colour keys.
 *
 * The Antares defaults are the retail ones: `Color.Border1` 0xC5BEA7,
 * `Color.Border2` 0x807A68, `Color.Caret` 0xFFFF and `Color.Selection` 0xFF.
 */
export function parseAresUiColorRules(
    section: IniSectionLike | undefined,
): AresUiColorRules | undefined {
    if (!section) return undefined;
    const border1 = findEntry(section, "Color.Border1");
    const border2 = findEntry(section, "Color.Border2");
    const caret = findEntry(section, "Color.Caret");
    const selection = findEntry(section, "Color.Selection");
    if (border1 === undefined && border2 === undefined && caret === undefined &&
        selection === undefined) {
        return undefined;
    }
    return {
        border1: parseColor(firstValue(border1), 0xC5BEA7),
        border2: parseColor(firstValue(border2), 0x807A68),
        caret: parseColor(firstValue(caret), 0xFFFF),
        selection: parseColor(firstValue(selection), 0xFF),
    };
}

/**
 * Parse the Antares `[Graphics.Advanced]` section.
 *
 * `DirectX.Force` selects `hardware` or `emulation`. Any other value leaves
 * the preference unset.
 */
export function parseAresGraphicsAdvancedRules(
    section: IniSectionLike | undefined,
): AresGraphicsAdvancedRules | undefined {
    if (!section) return undefined;
    const raw = firstValue(findEntry(section, "DirectX.Force"))?.trim().toLocaleLowerCase("en-US");
    if (!raw) return undefined;
    if (raw === "hardware" || raw === "emulation") {
        return { directXForce: raw };
    }
    return undefined;
}

/**
 * Convert a retail colour value into a CSS `rgb()` string.
 *
 * The engine's UI renders with CSS colours, so the Antares `0xRRGGBB` value
 * becomes the matching triple.
 */
export function aresColorToCss(value: number): string {
    const packed = Math.max(0, Math.trunc(value)) & 0xFFFFFF;
    const red = (packed >> 16) & 0xFF;
    const green = (packed >> 8) & 0xFF;
    const blue = packed & 0xFF;
    return `rgb(${red}, ${green}, ${blue})`;
}

/**
 * Resolve the forced renderer path for the Antares `[Graphics.Advanced]`
 * section.
 *
 * Antares switches between the hardware and the emulation DirectX backends.
 * The engine has one renderer, but it does have two model paths: the full
 * hardware path and the reduced "software" path used on low-end devices.
 * `emulation` therefore selects the reduced path and `hardware` selects the
 * full one.
 */
export function resolveAresForcedRendererPath(
    rules: AresGraphicsAdvancedRules | undefined,
): "hardware" | "emulation" | undefined {
    return rules?.directXForce;
}
