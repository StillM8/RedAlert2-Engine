import { ObjectType } from "@/engine/type/ObjectType";
import { PowerupType } from "@/game/type/PowerupType";
import type { WorldObjectState, WorldStateSnapshot } from "./WorldStateSnapshot";

/** Only the generator sets these, never the map overlay loader or restore. */
export interface CrateOrigin {
    readonly powerupType: PowerupType;
    readonly powerupData: string | null;
}
export interface GeneratedCrateRow extends CrateOrigin { objectId: number; ticksLeft: number }
export interface GeneratedCrateState { version: 2; crates: GeneratedCrateRow[] }

function invalid(why: string): never { throw Error("Invalid generated crate checkpoint: " + why); }
function isOrigin(x: any): x is CrateOrigin {
    return !!x && Number.isInteger(x.powerupType) && typeof PowerupType[x.powerupType] === "string" &&
        (x.powerupData === null || typeof x.powerupData === "string");
}
export function sameOrigin(a: CrateOrigin, b: CrateOrigin): boolean {
    return a.powerupType === b.powerupType && a.powerupData === b.powerupData;
}

/** Structural proof: exactly one active object record for every registry row;
 * static scenery with identical art has no role in this bijection. */
export function validateGeneratedCrates(snap: WorldStateSnapshot): void {
    if (snap.traits.some(t => typeof t?.key === "string" &&
        (t.key === "generated-crates-v2" || /^CrateGeneratorTrait(?:[0-9]+)?$/.test(t.key))))
        invalid("obsolete or duplicate world trait");
    const state = snap.generatedCrates;
    if (state !== undefined && (!state || state.version !== 2 || !Array.isArray(state.crates)))
        invalid("unknown registry version or rows");
    const marked = new Map<number, CrateOrigin>();
    for (const obj of snap.objects) {
        const marker = obj.core.generatedCrateOrigin;
        if (marker === undefined) continue;
        if (!isOrigin(marker) || obj.type !== ObjectType.Overlay || !obj.spawned || !obj.position ||
            obj.limbo !== undefined || obj.ownerIndex !== null || obj.core.isSpawned !== true ||
            obj.core.isDestroyed !== false || obj.core.isDisposed !== false || obj.core.isCrashing !== false ||
            !Number.isSafeInteger(obj.core.overlayId) || (obj.core.overlayId as number) < 0 || obj.core.value !== 0)
            invalid("non-live overlay or malformed origin");
        marked.set(obj.id, marker);
    }
    if (snap.limboObjects.some(obj => obj.core.generatedCrateOrigin !== undefined)) invalid("limbo marker");
    for (const row of state?.crates ?? []) {
        if (!row || !Number.isSafeInteger(row.objectId) || row.objectId < 0 ||
            !isOrigin(row) || !Number.isFinite(row.ticksLeft) || row.ticksLeft < 0) invalid("invalid row");
        const marker = marked.get(row.objectId);
        if (!marker || !sameOrigin(marker, row)) invalid("foreign, duplicate or contradictory row");
        marked.delete(row.objectId);
    }
    if (marked.size) invalid("missing registry row");
}

/** Replay-backed shape only: no guessing an origin or recreating a missing
 * overlay from its artwork. Check target map/rules/identity before any writes. */
export function prepareGeneratedCrateRestore(game: any, snap: WorldStateSnapshot, captureReplayObject: (obj: any) => WorldObjectState,
    worldTraitKey: (trait: any) => string): (() => void) | undefined {
    const generator = game?.crateGeneratorTrait;
    // The registry is restored explicitly, not through the generic world-trait
    // loop. Catch any actual runtime key/constructor name (including bundler
    // renaming) before that loop could fail after unrelated state mutations.
    if (generator && snap.traits.some(t => t?.key === worldTraitKey(generator) || t?.key === generator.constructor?.name))
        invalid("obsolete or duplicate crate world trait");
    const rows = snap.generatedCrates?.crates ?? [];
    if (!generator?.prepareGeneratedCrates) {
        if (rows.length) invalid("no live crate generator");
        return;
    }
    const records = new Map<number, WorldObjectState>(snap.objects.map(obj => [obj.id, obj]));
    return generator.prepareGeneratedCrates(rows, game, records, snap.tick, captureReplayObject);
}

/** Generated overlays remain stationary until pickup/expiry. Compare exactly
 * the position inputs and derived elevation captured from the live replayed
 * object, plus optional zone/bridge flags the core restore would overwrite. */
export function sameGeneratedCrateGeometry(saved: WorldObjectState, live: WorldObjectState): boolean {
    const a = saved.position, b = live.position;
    return !!a && !!b && a.rx === b.rx && a.ry === b.ry &&
        a.subCell === b.subCell && a.desiredSubCell === b.desiredSubCell &&
        a.tileElevation === b.tileElevation && a.worldY === b.worldY &&
        (a.tileOffset === undefined) === (b.tileOffset === undefined) &&
        a.tileOffset?.[0] === b.tileOffset?.[0] && a.tileOffset?.[1] === b.tileOffset?.[1] &&
        saved.core.zone === live.core.zone && saved.core.onBridge === live.core.onBridge;
}
