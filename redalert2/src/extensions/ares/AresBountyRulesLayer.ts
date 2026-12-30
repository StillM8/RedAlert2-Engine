import type { IniFile } from "@/data/IniFile";
import type { IniSection } from "@/data/IniSection";
import { LocomotorType, resolveLocomotorType } from "@/game/type/LocomotorType";
import { hasSpecialOrdinaryCrushTypeRules } from "./AresCrushScope";

const BOUNTY_VETERANCY_VALUE_KEYS = [
    "Bounty.RookieValue",
    "Bounty.VeteranValue",
    "Bounty.EliteValue",
] as const;

const CRUSH_VETERANCY_VALUE_KEYS = [
    "CrushDamage.Rookie",
    "CrushDamage.Veteran",
    "CrushDamage.Elite",
] as const;

function nonnegativeInteger(value: unknown): boolean {
    return typeof value === "string" && /^\d+$/.test(value.trim()) && Number.isSafeInteger(Number(value));
}

function explicitBool(value: unknown, expected: boolean): boolean {
    return typeof value === "string" && (expected ? /^(yes|1|true|on)$/i : /^(no|0|false|off)$/i).test(value.trim());
}

/** Read the same effective numeric catalog that ordinary INI merging uses.
 * Numeric lists append rather than replace matching indexes. */
function effectiveTypeCatalog(target: IniFile, overlay: IniFile, key: string): Set<string> {
    const earlier = target.getSection(key);
    const later = overlay.getSection(key);
    const section = earlier?.clone() ?? later?.clone();
    if (earlier && later) section!.mergeWith(later);
    const result = new Set<string>();
    section?.entries.forEach((value, index) => {
        if (typeof value === "string" && !Number.isNaN(Number(index))) {
            result.add(value.toLocaleLowerCase("en-US"));
        }
    });
    return result;
}

function ordinaryCrushVictim(earlier: IniSection, later: IniSection): boolean {
    const effective = (key: string) => later.has(key) ? later.get(key) : earlier.get(key);
    const scalar = (key: string) => {
        const value = effective(key);
        return typeof value === "string" ? value.trim() : undefined;
    };
    const speed = effective("SpeedType");
    const passengers = effective("Passengers");
    // Hold inherited/special and malformed authored configurations rather
    // than change their old effective rank values.
    return !earlier.has("$Inherits") && !later.has("$Inherits") &&
        !hasSpecialOrdinaryCrushTypeRules(earlier) && !hasSpecialOrdinaryCrushTypeRules(later) &&
        resolveLocomotorType(scalar("Locomotor")) === LocomotorType.Infantry &&
        scalar("MovementZone") === "Infantry" &&
        (speed === undefined || scalar("SpeedType")?.toLowerCase() === "foot") &&
        explicitBool(effective("Crushable"), true) &&
        ["Naval", "ConsideredAircraft", "BalloonHover"].every(key => {
            const value = effective(key);
            return value === undefined || explicitBool(value, false);
        }) && (passengers === undefined || (nonnegativeInteger(passengers) && Number(passengers) === 0));
}

/** A new valid base in an ordinary walking infantry layer clears all earlier
 * explicit ranks. The ordinary merge then applies any ranks in this same
 * later layer. Other data profiles keep the historical additive merge. */
function resetOrdinaryCrushRankValues(target: IniFile, overlay: IniFile): void {
    const candidates = overlay.getOrderedSections().filter(section => nonnegativeInteger(section.get("CrushDamage")));
    if (!candidates.length) return;
    const infantry = effectiveTypeCatalog(target, overlay, "InfantryTypes");
    const otherTypes = new Set(["VehicleTypes", "AircraftTypes", "BuildingTypes"]
        .flatMap(key => [...effectiveTypeCatalog(target, overlay, key)]));
    for (const later of candidates) {
        const name = later.name.toLocaleLowerCase("en-US");
        const earlier = target.getSection(later.name);
        if (!earlier || !infantry.has(name) || otherTypes.has(name) || !ordinaryCrushVictim(earlier, later)) continue;
        const tags = ["CrushDamage", ...CRUSH_VETERANCY_VALUE_KEYS];
        if (![earlier, later].every(section => tags.every(key => !section.has(key) || nonnegativeInteger(section.get(key))))) continue;
        for (const key of CRUSH_VETERANCY_VALUE_KEYS) earlier.delete(key);
    }
}

/**
 * Merge one later rules layer while preserving Ares' Bounty.Value reset
 * semantics. A new base value clears rank values inherited from earlier
 * layers; rank values authored alongside that base value are then applied by
 * the ordinary INI merge and remain explicit overrides.
 */
export function mergeAresBountyRuleLayer<T extends IniFile>(
    target: T,
    overlay: IniFile,
    ordinaryCrushRankReset = false,
): T {
    if (ordinaryCrushRankReset) resetOrdinaryCrushRankValues(target, overlay);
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
    ordinaryCrushRankReset = false,
): T {
    for (const sectionName of replaceSections) {
        if (!overlay.getSection(sectionName)) continue;
        const section = target.getSection(sectionName);
        section?.entries.forEach((_value, key) => section.delete(key));
    }
    return mergeAresBountyRuleLayer(target, overlay, ordinaryCrushRankReset);
}
