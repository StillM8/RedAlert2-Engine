/**
 * The cell the built-in AI has picked for its next superweapon strike.
 *
 * The preferred-cell store (see `AresSuperWeaponTargetingCell`) holds what
 * a *map* asked for. This holds what the AI actually decided, which is what
 * the weapon will land on. The two are usually the same and sometimes not,
 * and the player needs to see the one that matters.
 *
 * The store is keyed by the canonical Player object and kept in a WeakMap,
 * so it never survives world reconstruction. It is presentation state: it
 * does not take part in the canonical fingerprint, because the AI's own
 * planning is already hashed through the simulation.
 */

import type { AresAIMarkerCell, AresAIMarkerKind } from "@/extensions/ares/AresSuperWeaponTargetPresentation";

export interface AresPlannedTarget {
    readonly kind: AresAIMarkerKind;
    readonly cell: AresAIMarkerCell;
}

const plannedTargets = new WeakMap<object, AresPlannedTarget>();

const listeners = new Set<(player: object, target: AresPlannedTarget | undefined) => void>();

/** Observe a change to the AI's planned strike cell. */
export function onAresPlannedTargetChanged(
    listener: (player: object, target: AresPlannedTarget | undefined) => void,
): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/**
 * Record the cell the AI has picked for a strike.
 *
 * Passing undefined clears the marker, so a weapon that has no target left
 * does not leave a stale marker on the map.
 */
export function setAresPlannedTarget(
    player: object,
    target: AresPlannedTarget | undefined,
): void {
    if (target) {
        plannedTargets.set(player, {
            kind: target.kind,
            cell: { x: Math.trunc(target.cell.x), y: Math.trunc(target.cell.y) },
        });
    }
    else {
        plannedTargets.delete(player);
    }
    for (const listener of listeners) {
        listener(player, target);
    }
}

/** The cell the AI has picked for a strike, or undefined while there is none. */
export function getAresPlannedTarget(player: object): AresPlannedTarget | undefined {
    const target = plannedTargets.get(player);
    return target ? { kind: target.kind, cell: { ...target.cell } } : undefined;
}
