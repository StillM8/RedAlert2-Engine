/**
 * What the player sees about where the AI will strike.
 *
 * Ares lets a map set the cell the built-in AI aims its superweapons at,
 * through the map trigger actions that store an offensive or a defensive
 * cell. The engine draws that cell as a marker.
 *
 * The broader picture is the cell the AI *actually* picks, which is not
 * necessarily the stored one: the AI runs its targeting planner, and the
 * planner's answer is what the superweapon lands on. Showing that cell is
 * what makes the AI's behaviour legible, and it is the difference between
 * "the map set a hint" and "the AI is going to hit this".
 *
 * The colour follows the targeting mode's preference, so an offensive
 * strike and a defensive one are told apart at a glance.
 */

import type { AresSuperWeaponAITargetingProfile } from "@/extensions/ares/AresSuperWeaponAI";

export type AresAIMarkerKind = "offensive" | "defensive";

export interface AresAIMarkerCell {
    x: number;
    y: number;
}

/**
 * The marker kind a targeting profile implies.
 *
 * Ares records the preference for a superweapon: an offensive weapon wants
 * to hit the enemy, a defensive one wants to protect the AI's own base. The
 * two are drawn in different colours so the player can tell them apart.
 *
 * A profile with no preference at all has no colour of its own, so it keeps
 * the offensive colour: the marker still has to be drawn, and the offensive
 * colour is the one that says "the AI is going to hit something".
 */
export function resolveAresAIMarkerKind(
    profile: Pick<AresSuperWeaponAITargetingProfile, "preference"> | undefined,
): AresAIMarkerKind {
    return profile?.preference === "defensive" ? "defensive" : "offensive";
}

/**
 * The cell the marker is drawn on.
 *
 * The planned cell wins over the stored preference, because the plan is
 * what the weapon will do. A plan without a cell falls back to the stored
 * preference so the player still sees the map's intent.
 */
export function resolveAresAIMarkerCell(
    planned: AresAIMarkerCell | undefined,
    stored: AresAIMarkerCell | undefined,
): AresAIMarkerCell | undefined {
    if (planned && Number.isFinite(planned.x) && Number.isFinite(planned.y)) {
        return { x: Math.trunc(planned.x), y: Math.trunc(planned.y) };
    }
    if (stored && Number.isFinite(stored.x) && Number.isFinite(stored.y)) {
        return { x: Math.trunc(stored.x), y: Math.trunc(stored.y) };
    }
    return undefined;
}

/**
 * The whole marker decision.
 *
 * A marker is only drawn when there is a cell to draw it on. A weapon that
 * needs no target at all has no marker, so the map stays clean.
 */
export function resolveAresAIMarker(
    profile: Pick<AresSuperWeaponAITargetingProfile, "preference" | "supported"> | undefined,
    planned: AresAIMarkerCell | undefined,
    stored: AresAIMarkerCell | undefined,
): { kind: AresAIMarkerKind; cell: AresAIMarkerCell } | undefined {
    if (profile && profile.supported === false) {
        return undefined;
    }
    const cell = resolveAresAIMarkerCell(planned, stored);
    if (!cell) {
        return undefined;
    }
    return { kind: resolveAresAIMarkerKind(profile), cell };
}
