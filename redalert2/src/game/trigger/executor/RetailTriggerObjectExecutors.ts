import { TriggerExecutor } from "@/game/trigger/TriggerExecutor";
import { resolveHousePlayer, resolveTriggerHousePlayer } from "@/game/trigger/HouseReference";
import { getTriggerWorldState } from "@/game/trigger/executor/RetailTriggerWorldState";
import { LandTargeting } from "@/game/type/LandTargeting";
import { MovementZone } from "@/game/type/MovementZone";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";

/**
 * The retail Yuri's Revenge trigger actions that act on the objects that
 * carry the trigger.
 *
 * The objects that carry a trigger are the ones the action names. A trigger
 * that is attached to a unit carries that unit; a trigger attached to a
 * building carries that building.
 */

/**
 * Wakeup Self (81).
 *
 * Breaks the attached object out of its sleep or harmless mode so it enters
 * guard mode.
 */
export class WakeupSelfExecutor extends TriggerExecutor {
    execute(context: any, targets: any[]): void {
        for (const object of targets ?? []) {
            wakeupObject(object);
        }
    }
}

/**
 * Wakeup All Sleepers (82) / Wakeup All Harmless (83).
 *
 * Breaks all of a house's units out of sleep or harmless mode so they enter
 * guard mode.
 */
export class WakeupHouseExecutor extends TriggerExecutor {
    constructor(action: any, trigger: any, private readonly harmless: boolean) {
        super(action, trigger);
    }

    execute(context: any): void {
        const player = resolveTriggerHousePlayer(context, this.trigger);
        if (!player) {
            return;
        }
        for (const object of player.getOwnedObjects?.(true) ?? []) {
            wakeupObject(object);
        }
    }
}

/**
 * Wakeup Group (84).
 *
 * Wakes all of the house's units that belong to the group named by the
 * second parameter. The group is the one that a team received from its
 * task force.
 */
export class WakeupGroupExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveTriggerHousePlayer(context, this.trigger);
        if (!player) {
            return;
        }
        const group = Number(this.action?.params?.[1]);
        if (!Number.isSafeInteger(group)) {
            return;
        }
        for (const object of player.getOwnedObjects?.(true) ?? []) {
            if (object?.group === group) {
                wakeupObject(object);
            }
        }
    }
}

/**
 * Go Berzerk (91).
 *
 * Makes the attached object go berserk. Only infantry that the rules allow
 * to go berserk can do so.
 */
export class GoBerzerkExecutor extends TriggerExecutor {
    execute(context: any, targets: any[]): void {
        for (const object of targets ?? []) {
            if (!object?.isInfantry?.()) {
                continue;
            }
            if (!object.berserkTrait) {
                continue;
            }
            // The retail action gives the unit a long berserk. The duration
            // comes from the rules so a map that authors it controls how
            // long the unit stays out of control.
            const duration = Number(context?.rules?.combatDamage?.berserkDuration ?? 0) || 300;
            object.berserkTrait.refresh?.(duration, context);
        }
    }
}

/**
 * Toggle Train Cargo (97).
 *
 * Toggles the `[Basic]TrainCrate` state, which decides whether crates can
 * carry a train.
 */
export class ToggleTrainCargoExecutor extends TriggerExecutor {
    execute(context: any): void {
        const state = getTriggerWorldState(context).worldState;
        state.trainCargo = !state.trainCargo;
    }
}

/**
 * Clear All Smudges (118).
 *
 * Deletes every smudge object from the map.
 */
export class ClearAllSmudgesExecutor extends TriggerExecutor {
    execute(context: any): void {
        const objects = context?.getWorld?.()?.getAllObjects?.() ??
            context?.world?.getAllObjects?.() ?? [];
        for (const object of [...objects]) {
            if (!object?.isSmudge?.()) {
                continue;
            }
            if (object.isDestroyed || object.isDisposed) {
                continue;
            }
            context.destroyObject?.(object, undefined, true);
        }
    }
}

/**
 * Destroy All Naval Units (122).
 *
 * Destroys every naval unit owned by a house. A naval unit is a unit whose
 * movement zone only allows water. The selected house is not the attacker.
 */
export class DestroyAllNavalUnitsExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveHousePlayer(context, this.action.params[1]);
        if (!player) {
            return;
        }
        for (const object of [...(player.getOwnedObjects?.(true) ?? [])]) {
            if (object.isDestroyed || object.isDisposed) {
                continue;
            }
            if (!isNavalUnit(context, object)) {
                continue;
            }
            context.destroyObject(object, undefined, true);
        }
    }
}

/**
 * Restore Mind Controlled Base (124).
 *
 * Returns a mind-controlled base to the house that owned it before the
 * mind control started. A permanently mind-controlled base stays under the
 * controller's control.
 */
export class RestoreMindControlledBaseExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveHousePlayer(context, this.action.params[1]);
        if (!player) {
            return;
        }
        for (const object of [...(player.getOwnedObjects?.(true) ?? [])]) {
            if (!object?.isBuilding?.() || object.isDestroyed || object.isDisposed) {
                continue;
            }
            const trait = object.mindControllableTrait;
            if (!trait?.isActive?.()) {
                continue;
            }
            if (trait.isPermanent?.()) {
                // A permanent mind control is not given back.
                continue;
            }
            trait.restore?.(context);
        }
    }
}

/**
 * Restore Starting Units (126).
 *
 * Recreates the units a house had at the start of the game.
 */
export class RestoreStartingUnitsExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveHousePlayer(context, this.action.params[1]);
        if (!player) {
            return;
        }
        context.restoreStartingUnits?.(player);
    }
}

/**
 * Restore Starting Buildings (130).
 *
 * Restores the buildings a house had at the start of the game to full
 * health. The buildings themselves are not recreated; the ones that still
 * stand are healed.
 */
export class RestoreStartingBuildingsExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveHousePlayer(context, this.action.params[1]);
        if (!player) {
            return;
        }
        for (const object of [...(player.getOwnedObjects?.(true) ?? [])]) {
            if (!object?.isBuilding?.() || object.isDestroyed || object.isDisposed) {
                continue;
            }
            object.healthTrait?.healToFull?.(undefined, context);
        }
    }
}

/**
 * Teleport All (128).
 *
 * Teleports all of the house's units to a waypoint. The house is the one
 * that owns the trigger.
 */
export class TeleportAllExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveTriggerHousePlayer(context, this.trigger);
        const tile = context.map.getTileAtWaypoint(this.action.params[6]);
        if (!player || !tile) {
            return;
        }
        for (const object of [...(player.getOwnedObjects?.(true) ?? [])]) {
            if (!object?.isUnit?.() || object.isDestroyed || object.isDisposed) {
                continue;
            }
            context.teleportUnitToTile?.(object, tile);
        }
    }
}

/**
 * Start Chrono Screen Effect (127).
 *
 * Shows the chrono warp effect over the screen for a number of frames.
 */
export class StartChronoScreenEffectExecutor extends TriggerExecutor {
    execute(context: any): void {
        const frames = Number(this.action?.params?.[1]);
        if (!Number.isFinite(frames) || frames <= 0) {
            return;
        }
        context.startChronoScreenEffect?.(Math.floor(frames));
    }
}

/**
 * Pause Game (110).
 *
 * Pauses the game for a number of seconds.
 */
export class PauseGameExecutor extends TriggerExecutor {
    execute(context: any): void {
        const seconds = Number(this.action?.params?.[1]);
        if (!Number.isFinite(seconds) || seconds <= 0) {
            return;
        }
        const state = getTriggerWorldState(context).worldState;
        state.pausedFrames = Math.max(state.pausedFrames, Math.floor(seconds * 60));
    }
}

/** Breaks an object out of sleep or harmless mode so it enters guard mode. */
function wakeupObject(object: any): void {
    if (!object?.isUnit?.() && !object?.isBuilding?.()) {
        return;
    }
    if (object.isDestroyed || object.isDisposed) {
        return;
    }
    // The engine's guard posture is the object's own `guardMode` flag, so
    // waking an object is setting it and dropping its idle orders.
    object.guardMode = true;
    object.unitOrderTrait?.clearOrders?.();
    object.unitOrderTrait?.cancelAllTasks?.();
}

/** Whether a unit can only move on water. */
function isNavalUnit(context: any, object: any): boolean {
    if (object.isAircraft?.()) {
        return false;
    }
    if (!object.isUnit?.()) {
        return false;
    }
    const rules = object.rules;
    if (!rules) {
        return false;
    }
    // A naval unit's movement zone is "Water"; every other zone also lets
    // it travel over land.
    if (rules.movementZone === MovementZone.Water) {
        return true;
    }
    if (rules.landTargeting === LandTargeting.LandNotOk) {
        return true;
    }
    // Fall back to the tile the unit stands on: a unit that can only be on
    // water is naval.
    const tile = object.tile;
    if (!tile) {
        return false;
    }
    return context.map?.getTileZone?.(tile) === ZoneType.Water;
}
