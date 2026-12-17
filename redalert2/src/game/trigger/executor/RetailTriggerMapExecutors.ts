import { Coords } from "@/game/Coords";
import { CollisionType } from "@/game/gameobject/unit/CollisionType";
import { TriggerExecutor } from "@/game/trigger/TriggerExecutor";
import { Warhead } from "@/game/Warhead";
import { getTriggerWorldState } from "@/game/trigger/executor/RetailTriggerWorldState";

/**
 * The retail Yuri's Revenge trigger actions that act on a place on the map.
 *
 * The waypoint is the seventh parameter for the actions that strike a place,
 * and the second parameter for the ones that name their target. That split
 * follows the retail action table, where the waypoint column is P7 for the
 * strike actions and P2 for the rest.
 */

/**
 * Ion Storm Start (44) / Ion Storm Stop (45).
 *
 * The ion storm runs for a number of frames and dims the whole map with the
 * map's ion lighting. Stopping it ends the sequence early.
 */
export class IonStormExecutor extends TriggerExecutor {
    constructor(action: any, trigger: any, private readonly start: boolean) {
        super(action, trigger);
    }

    execute(context: any): void {
        const state = getTriggerWorldState(context).worldState;
        if (this.start) {
            const frames = Number(this.action?.params?.[1]);
            if (!Number.isFinite(frames) || frames <= 0) {
                return;
            }
            state.ionStormFrames = Math.floor(frames);
            context.startIonStorm?.(state.ionStormFrames);
            return;
        }
        state.ionStormFrames = 0;
        context.stopIonStorm?.();
    }
}

/**
 * Ion Cannon Strike (94).
 *
 * Fires an ion-cannon strike at a waypoint. The warhead and the damage come
 * from the `[CombatDamage]` section.
 */
export class IonCannonStrikeExecutor extends TriggerExecutor {
    execute(context: any): void {
        const tile = context.map.getTileAtWaypoint(this.action.params[6]);
        if (!tile) {
            console.warn(`No valid location found for waypoint ${this.action.params[6]}. ` +
                `Skipping action ${this.getDebugName()}.`);
            return;
        }
        const combatDamage = context.rules?.combatDamage;
        const warheadName = combatDamage?.ionCannonWarhead ?? "Ion";
        const damage = Number(combatDamage?.ionCannonDamage ?? 0);
        if (!Number.isFinite(damage) || damage <= 0) {
            return;
        }
        detonate(context, tile, warheadName, damage);
    }
}

/**
 * Chem Missile Strike (96).
 *
 * Fires a chemical missile strike at a waypoint.
 */
export class ChemMissileStrikeExecutor extends TriggerExecutor {
    execute(context: any): void {
        const tile = context.map.getTileAtWaypoint(this.action.params[6]);
        if (!tile) {
            console.warn(`No valid location found for waypoint ${this.action.params[6]}. ` +
                `Skipping action ${this.getDebugName()}.`);
            return;
        }
        const combatDamage = context.rules?.combatDamage;
        const warheadName = combatDamage?.chemWarhead ?? "Chem";
        const damage = Number(combatDamage?.chemDamage ?? 0);
        if (!Number.isFinite(damage) || damage <= 0) {
            return;
        }
        detonate(context, tile, warheadName, damage);
    }
}

/**
 * Remove Particle Anim (89).
 *
 * Removes the persistent particles at a waypoint. A particle that is not
 * persistent would end by itself, so only the persistent ones are removed.
 */
export class RemoveParticleAnimExecutor extends TriggerExecutor {
    execute(context: any): void {
        const tile = context.map.getTileAtWaypoint(this.action.params[6]);
        if (!tile) {
            return;
        }
        context.removeParticlesAt?.(tile);
    }
}

/**
 * Create Voxel Anim (43).
 *
 * Creates a voxel animation at a waypoint.
 */
export class CreateVoxelAnimExecutor extends TriggerExecutor {
    execute(context: any): void {
        const tile = context.map.getTileAtWaypoint(this.action.params[6]);
        const animation = this.action?.params?.[1];
        if (!tile || !animation) {
            return;
        }
        context.createVoxelAnimAt?.(String(animation), tile);
    }
}

/**
 * Reduce Tiberium (59).
 *
 * Reduces the amount of tiberium around a waypoint. The waypoint is the
 * second parameter for this action.
 */
export class ReduceTiberiumExecutor extends TriggerExecutor {
    execute(context: any): void {
        const waypointId = Number(this.action?.params?.[1]);
        if (!Number.isSafeInteger(waypointId)) {
            return;
        }
        const tile = context.map.getTileAtWaypoint(waypointId);
        if (!tile) {
            console.warn(`No valid location found for waypoint ${waypointId}. ` +
                `Skipping action ${this.getDebugName()}.`);
            return;
        }
        context.reduceTiberiumAt?.(tile);
    }
}

/**
 * Small Light Flash (64) / Medium Light Flash (65) / Large Light Flash (66).
 *
 * Shows a light flash at a waypoint. The waypoint is the second parameter
 * for these actions.
 */
export class LightFlashExecutor extends TriggerExecutor {
    constructor(
        action: any,
        trigger: any,
        private readonly size: "small" | "medium" | "large",
    ) {
        super(action, trigger);
    }

    execute(context: any): void {
        const waypointId = Number(this.action?.params?.[1]);
        if (!Number.isSafeInteger(waypointId)) {
            return;
        }
        const tile = context.map.getTileAtWaypoint(waypointId);
        if (!tile) {
            console.warn(`No valid location found for waypoint ${waypointId}. ` +
                `Skipping action ${this.getDebugName()}.`);
            return;
        }
        context.lightFlash?.(tile, this.size);
    }
}

/**
 * Grow Shroud (31).
 *
 * Expands the shroud by one cell. The shroud grows inward from the edge of
 * the explored area, so the ring of cells just inside the explored border is
 * put back under the shroud.
 */
export class GrowShroudExecutor extends TriggerExecutor {
    execute(context: any): void {
        const state = getTriggerWorldState(context).worldState;
        state.shroudGrowthSteps = Math.max(0, state.shroudGrowthSteps) + 1;
        context.growShroud?.();
    }
}

/**
 * Zoom In (49) / Zoom Out (50).
 *
 * Zooms the tactical map. The zoom factor comes from the `[AudioVisual]`
 * section and the zoom is adjusted by the "Change Zoom Level" action.
 */
export class ZoomExecutor extends TriggerExecutor {
    constructor(action: any, trigger: any, private readonly zoomIn: boolean) {
        super(action, trigger);
    }

    execute(context: any): void {
        if (this.zoomIn) {
            context.zoomIn?.();
            return;
        }
        context.zoomOut?.();
    }
}

/**
 * Change Zoom Level (39).
 *
 * Changes the zoom out level of the player's radar map: 1 is the normal
 * view and 2 is the zoomed out view.
 */
export class ChangeZoomLevelExecutor extends TriggerExecutor {
    execute(context: any): void {
        const level = Number(this.action?.params?.[1]);
        if (!Number.isSafeInteger(level) || level < 1) {
            return;
        }
        context.changeZoomLevel?.(level);
    }
}

/** Detonates a warhead at a tile. */
function detonate(context: any, tile: any, warheadName: string, damage: number): void {
    let warheadRule;
    try {
        warheadRule = context.rules.getWarhead(warheadName);
    }
    catch {
        console.warn(`Unknown warhead "${warheadName}" for trigger action. Skipping.`);
        return;
    }
    const warhead = new Warhead(warheadRule);
    const bridge = context.map.tileOccupation.getBridgeOnTile(tile);
    const elevation = bridge?.tileElevation ?? 0;
    const zone = context.map.getTileZone(tile);
    warhead.detonate(
        context,
        damage,
        tile,
        elevation,
        Coords.tile3dToWorld(tile.rx + 0.5, tile.ry + 0.5, tile.z + elevation),
        zone,
        bridge ? CollisionType.OnBridge : CollisionType.None,
        context.createTarget(bridge, tile),
        undefined,
        false,
        undefined,
        undefined,
    );
}
