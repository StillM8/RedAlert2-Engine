import type { IniFile } from "@/data/IniFile";

const BOUNTY_VETERANCY_VALUE_KEYS = [
    "Bounty.RookieValue",
    "Bounty.VeteranValue",
    "Bounty.EliteValue",
] as const;

/**
 * Merge one later rules layer while preserving Ares' Bounty.Value reset
 * semantics. A new base value clears rank values inherited from earlier
 * layers; rank values authored alongside that base value are then applied by
 * the ordinary INI merge and remain explicit overrides.
 */
export function mergeAresBountyRuleLayer<T extends IniFile>(target: T, overlay: IniFile): T {
    for (const overlaySection of overlay.getOrderedSections()) {
        if (!overlaySection.has("Bounty.Value")) continue;
        const targetSection = target.getSection(overlaySection.name);
        for (const key of BOUNTY_VETERANCY_VALUE_KEYS) {
            targetSection?.delete(key);
        }
    }
    target.mergeWith(overlay);
    return target;
}

/**
 * Merge a game-profile rules layer. Profile country catalogs describe the
 * complete playable country table, unlike the additive numeric lists used by
 * ordinary INI merging. Keep the generic merge behavior unchanged elsewhere.
 */
export function mergeAresProfileRuleLayer<T extends IniFile>(
    target: T,
    overlay: IniFile,
    replaceSections: readonly string[] = [],
): T {
    for (const sectionName of replaceSections) {
        if (!overlay.getSection(sectionName)) continue;
        const section = target.getSection(sectionName);
        section?.entries.forEach((_value, key) => section.delete(key));
    }
    return mergeAresBountyRuleLayer(target, overlay);
}
