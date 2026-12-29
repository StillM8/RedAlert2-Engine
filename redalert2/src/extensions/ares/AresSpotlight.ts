import { Vector2 } from "@/game/math/Vector2";
import { Coords } from "@/game/Coords";
import { FacingUtil } from "@/game/gameobject/unit/FacingUtil";
import type { AresSpotlightRules } from "@/extensions/ares/AresSpotlightRules";

/**
 * The Ares spotlight.
 *
 * A TechnoType that authors `HasSpotlight=yes` carries a light cone. The
 * cone is mounted on the body or on the turret, reaches
 * `Spotlight.Distance` in front of the unit, and starts
 * `Spotlight.StartHeight` above the ground.
 *
 * The cone is what reveals the enemy: an enemy that falls inside it is
 * uncovered for the owner, and the owner's triggers are told about it, so
 * the trigger events 35 and 66 fire.
 *
 * The Antares source draws the cone from the unit's facing. A cone mounted
 * on the turret takes the turret's facing, and one mounted on the body
 * takes the body's.
 */

/** How wide the cone is, in tiles, at its far end. */
export const ARES_SPOTLIGHT_CONE_HALF_WIDTH = 2;

/** What the spotlight needs to know about its owner. */
export interface AresSpotlightOwner {
    tile?: { rx: number; ry: number };
    position?: { worldPosition?: { x: number; z: number } };
    direction?: number;
    rules?: { aresSpotlight?: AresSpotlightRules };
    turretTrait?: { getFacing?(): number; facing?: number };
    isCloaked?(): boolean;
    isDestroyed?: boolean;
    isSpawned?: boolean;
}

/** An enemy the spotlight may uncover. */
export interface AresSpotlightTarget {
    id?: number;
    tile?: { rx: number; ry: number };
    position?: { worldPosition?: { x: number; z: number } };
    owner?: any;
    isBuilding?(): boolean;
}

/** What the spotlight found this tick. */
export interface AresSpotlightDetection {
    /** The owner whose spotlight found the enemy. */
    owner: any;
    /** The enemy that was found. */
    enemy: any;
}

/**
 * Whether the spotlight's cone covers a tile.
 *
 * The cone is a wedge in front of the unit: it reaches
 * `Spotlight.Distance` in front and is `ARES_SPOTLIGHT_CONE_HALF_WIDTH`
 * tiles wide at its far end, widening with the distance.
 */
export function aresSpotlightCovers(
    rules: AresSpotlightRules,
    ownerTile: { rx: number; ry: number },
    facingDegrees: number,
    targetTile: { rx: number; ry: number },
): boolean {
    // The engine's own facing conversion, so the cone agrees with the way
    // the unit is drawn and the way it moves.
    const forward = FacingUtil.toMapCoords(facingDegrees);
    const offset = new Vector2(
        targetTile.rx - ownerTile.rx,
        targetTile.ry - ownerTile.ry,
    );
    const distance = offset.length();
    // INI distance is a lepton count, not a tile count. Convert exactly
    // once into the coordinate space of the existing angular mask.
    const reach = rules.distance / Coords.LEPTONS_PER_TILE;
    if (!Number.isFinite(reach) || reach < 0 || distance > reach) {
        return false;
    }
    if (distance === 0) {
        return true;
    }
    // The cone widens with the distance, so a target far ahead is easier to
    // cover than one right in front of the unit.
    const halfWidth = ARES_SPOTLIGHT_CONE_HALF_WIDTH * (distance / Math.max(1, reach));
    const along = (offset.x * forward.x + offset.y * forward.y) / distance;
    const across = Math.abs((offset.x * forward.y - offset.y * forward.x) / distance);
    return along >= 0 && across <= Math.max(0.5, halfWidth);
}

/**
 * The facing the spotlight's cone takes.
 *
 * A cone mounted on the turret takes the turret's facing, and one mounted
 * on the body takes the body's.
 */
export function aresSpotlightFacing(owner: AresSpotlightOwner): number {
    const rules = owner.rules?.aresSpotlight;
    if (rules?.attachedTo === "turret") {
        const turretFacing = owner.turretTrait?.getFacing?.();
        if (typeof turretFacing === "number" && Number.isFinite(turretFacing)) {
            return turretFacing;
        }
    }
    return typeof owner.direction === "number" ? owner.direction : 0;
}

/** Ground coordinate in fractional cells, from the object's actual lepton
 * position when available. A tile-only caller (e.g. a targeting predicate)
 * retains tile-center semantics. Vertical elevation does not alter ground
 * reach. */
function spotlightGroundPoint(object:AresSpotlightOwner|AresSpotlightTarget):{rx:number;ry:number}|undefined {
    const position=object.position?.worldPosition;
    if(position&&Number.isFinite(position.x)&&Number.isFinite(position.z)){
        return {rx:position.x/Coords.LEPTONS_PER_TILE,ry:position.z/Coords.LEPTONS_PER_TILE};
    }
    return object.tile?{rx:object.tile.rx+0.5,ry:object.tile.ry+0.5}:undefined;
}

/**
 * The enemies the spotlight uncovers this tick.
 *
 * An enemy is uncovered when it is inside the cone, it is not the owner's,
 * and it was not uncovered by the same spotlight a moment ago. The last
 * part is what makes the discovery a discrete occurrence rather than a
 * per-tick state, which is what the trigger events need.
 */
export function aresSpotlightDetections(
    owner: AresSpotlightOwner,
    enemies: readonly AresSpotlightTarget[],
    alreadyFound: ReadonlySet<number>,
): AresSpotlightDetection[] {
    const rules = owner.rules?.aresSpotlight;
    if (!rules?.enabled || !owner.tile) {
        return [];
    }
    if (owner.isCloaked?.() === true || owner.isDestroyed === true) {
        return [];
    }
    const facing = aresSpotlightFacing(owner);
    const origin=spotlightGroundPoint(owner);
    if(!origin)return [];
    const detections: AresSpotlightDetection[] = [];
    for (const enemy of enemies) {
        if (!enemy?.tile || enemy.owner === owner) {
            continue;
        }
        const id = enemy.id ?? 0;
        if (alreadyFound.has(id)) {
            continue;
        }
        const point=spotlightGroundPoint(enemy);
        if (!point || !aresSpotlightCovers(rules, origin, facing, point)) {
            continue;
        }
        detections.push({ owner, enemy });
    }
    return detections;
}
