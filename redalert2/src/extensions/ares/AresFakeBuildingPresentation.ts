import { canRevealAresProduction } from "./AresSpyBehavior";

/** The documented disclosure condition is the existing per-house reveal
 * record, for a building with Reveal Production. Seeing a building on the
 * map, or another house's infiltration, is not evidence of disclosure. */
export function hasAresFakeDisclosure(building: any, viewer: any): boolean {
    return !!building?.isBuilding?.() &&
        building?.rules?.spyEffect?.revealProduction === true &&
        canRevealAresProduction(building, viewer);
}

/** Ares Fake is an authored presentation flag, not a disappearing actor.
 * The manual specifies the selected-building text for its owner, allies and
 * enemy houses that have revealed its production. Observer real names are
 * handled separately under EnemyUIName; no new observer badge is inferred. */
export function resolveAresFakeStatusLabel(building: any, viewer: any, alliances: any): string | undefined {
    if (!building?.isBuilding?.() || !building.rules?.aresBuilding?.fake ||
        !viewer || viewer.isObserver || !building.owner ||
        building.isDestroyed || building.isDisposed || !building.isSpawned) return;
    if (viewer === building.owner || alliances?.areAllied?.(building.owner, viewer) ||
        hasAresFakeDisclosure(building, viewer)) return "TXT_FAKE";
}
