import { resolveHousePlayer } from "@/game/trigger/HouseReference";
import { TriggerExecutor } from "@/game/trigger/TriggerExecutor";
import {
    TriggerCameraToEvent,
    TriggerFlashCameoEvent,
    TriggerParticleAnimEvent,
    TriggerSoundFxAtEvent,
    TriggerTalkBubbleEvent,
} from "@/game/event/TriggerRetailActionEvents";

/**
 * The retail Yuri's Revenge trigger actions that the engine had not
 * implemented.
 *
 * A map trigger whose actions include an id the engine does not know is
 * skipped in its entirety, so a single unsupported action id disabled every
 * other action on that trigger. Across the Mental Omega map set these ids
 * disabled 164 whole triggers in 349 of 778 maps.
 *
 * The action ids and their meanings come from the retail trigger action
 * table; the parameter layout is the map format the engine's trigger reader
 * already parses (`mode, p1..p6`).
 *
 * Actions that change the simulation act on the world directly. Actions that
 * only affect what the player sees dispatch an event, following the same
 * pattern the existing sound and animation actions use.
 */

/**
 * Particle Anim (88).
 *
 * Plays a particle animation at a waypoint.
 */
export class ParticleAnimExecutor extends TriggerExecutor {
    execute(context: any): void {
        const tile = context.map.getTileAtWaypoint(this.action.params[1]);
        if (!tile) {
            return;
        }
        context.events.dispatch(new TriggerParticleAnimEvent(
            tile,
            String(this.action.params[2] ?? ""),
            this.action.params[6],
        ));
    }
}

/**
 * Play Sound Effect Random (98).
 *
 * Plays a sound at a randomly chosen defined waypoint.
 */
export class PlaySoundEffectRandomExecutor extends TriggerExecutor {
    execute(context: any): void {
        const sound = this.action.params[1];
        const waypoints = context.map?.getDefinedWaypoints?.() ?? [];
        if (!sound || waypoints.length === 0) {
            return;
        }
        // Pick deterministically: the map's own PRNG, so both lockstep
        // clients choose the same waypoint.
        const index = Math.floor((context.generateRandom?.() ?? 0) * waypoints.length);
        const tile = context.map.getTileAtWaypoint(waypoints[Math.min(index, waypoints.length - 1)]);
        if (!tile) {
            return;
        }
        context.events.dispatch(new TriggerSoundFxAtEvent(String(sound), tile));
    }
}

/**
 * Flash Team (104).
 *
 * Flashes the sidebar cameo of every unit in a team.
 */
export class FlashTeamExecutor extends TriggerExecutor {
    execute(context: any): void {
        const teamType = context.teamRuntime?.resolveTeamType?.(String(this.action.params[1] ?? ""));
        if (!teamType) {
            return;
        }
        context.events.dispatch(new TriggerFlashCameoEvent(String(teamType.id), this.action.params[6]));
    }
}

/**
 * Talk Bubble (105).
 *
 * Shows a talk bubble over the units carrying the trigger.
 */
export class TalkBubbleExecutor extends TriggerExecutor {
    execute(context: any, targets: any[]): void {
        const text = this.action.params[1];
        if (!text) {
            return;
        }
        for (const object of targets ?? []) {
            context.events.dispatch(new TriggerTalkBubbleEvent(object, String(text)));
        }
    }
}

/**
 * Reinforcement By Chrono (107).
 *
 * Delivers a reinforcement to the chronosphere's destination.
 */
export class ReinforcementByChronoExecutor extends TriggerExecutor {
    execute(context: any): void {
        const teamType = context.teamRuntime?.resolveTeamType?.(String(this.action.params[1] ?? ""));
        if (!teamType) {
            return;
        }
        const owner = resolveHousePlayer(context, this.action.params[2]);
        if (!owner) {
            return;
        }
        context.deliverReinforcementByChrono?.(teamType.id, owner, this.action.params[6]);
    }
}

/**
 * Center Camera At Waypoint (112).
 *
 * Moves the camera to a waypoint. The waypoint id is the second parameter,
 * which is where retail puts it for this action (the separate
 * "Move Camera To Waypoint" action at id 48 uses the last parameter).
 */
export class CenterCameraAtWaypointExecutor extends TriggerExecutor {
    execute(context: any): void {
        const tile = context.map.getTileAtWaypoint(this.action.params[1]);
        if (!tile) {
            return;
        }
        context.events.dispatch(new TriggerCameraToEvent(tile));
    }
}

/**
 * Destroy All Buildings (120).
 *
 * Destroys every building owned by a house (uncredited scripted loss).
 */
export class DestroyAllBuildingsExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveHousePlayer(context, this.action.params[1]);
        if (!player) {
            return;
        }
        for (const object of [...(player.getOwnedObjects?.(true) ?? [])]) {
            if (object.isBuilding?.() && !object.isDestroyed && !object.isDisposed) {
                context.destroyObject(object, undefined, true);
            }
        }
    }
}

/**
 * Destroy All Land Units (121).
 *
 * Scripted uncredited loss; retain the existing target predicate.
 */
export class DestroyAllLandUnitsExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveHousePlayer(context, this.action.params[1]);
        if (!player) {
            return;
        }
        for (const object of [...(player.getOwnedObjects?.(true) ?? [])]) {
            if (object.isDestroyed || object.isDisposed) {
                continue;
            }
            if (!object.isBuilding?.() && !object.isAircraft?.()) {
                context.destroyObject(object, undefined, true);
            }
        }
    }
}

/**
 * Mind Control Base (123).
 *
 * Takes control of the buildings owned by a house.
 */
export class MindControlBaseExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveHousePlayer(context, this.action.params[1]);
        if (!player) {
            return;
        }
        context.mindControlBase?.(player, this.action.params[6]);
    }
}

/**
 * Flash Buildings Of Type (131).
 *
 * Flashes the sidebar cameo of every building of a given type.
 */
export class FlashBuildingsOfTypeExecutor extends TriggerExecutor {
    execute(context: any): void {
        const buildingType = this.action.params[1];
        if (!buildingType) {
            return;
        }
        context.events.dispatch(new TriggerFlashCameoEvent(String(buildingType), this.action.params[6]));
    }
}

/**
 * Retint Red / Retint Green / Retint Blue (142, 143, 144).
 *
 * Retints the map's radar and shroud colours. The three actions differ only
 * in which colour channel they change.
 */
export class RetintExecutor extends TriggerExecutor {
    constructor(action: any, trigger: any, private readonly channel: "red" | "green" | "blue") {
        super(action, trigger);
    }

    execute(context: any): void {
        const value = this.action.params[1];
        if (!Number.isFinite(value)) {
            return;
        }
        context.retint?.(this.channel, Number(value));
    }
}

/**
 * Jump Camera Home (145).
 *
 * Returns the camera to the player's home position.
 */
export class JumpCameraHomeExecutor extends TriggerExecutor {
    execute(context: any): void {
        context.jumpCameraHome?.();
    }
}

/**
 * Lightning Strike (90).
 *
 * Calls a single lightning strike at a waypoint. This is the retail
 * single-strike action, distinct from the Lightning Storm action.
 */
export class LightningStrikeAtExecutor extends TriggerExecutor {
    execute(context: any): void {
        const tile = context.map.getTileAtWaypoint(this.action.params[6]);
        if (!tile) {
            return;
        }
        context.lightningStrike?.(tile, this.action.params[1]);
    }
}

/**
 * Wakeup All Sleepers (82).
 *
 * Wakes every sleeping unit on the map.
 */
export class WakeupAllSleepersExecutor extends TriggerExecutor {
    execute(context: any): void {
        context.wakeupAllSleepers?.();
    }
}

/**
 * Auto Base Building (30).
 *
 * Turns the automatic base-building behaviour on or off for a house.
 */
export class AutoBaseBuildingExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveHousePlayer(context, this.action.params[1]);
        if (!player) {
            return;
        }
        context.setAutoBaseBuilding?.(player, !!this.action.params[6]);
    }
}

/**
 * Meteor Shower (58).
 *
 * Rains meteors onto a waypoint.
 */
export class MeteorShowerExecutor extends TriggerExecutor {
    execute(context: any): void {
        const tile = context.map.getTileAtWaypoint(this.action.params[6]);
        if (!tile) {
            return;
        }
        context.meteorShower?.(tile, this.action.params[1]);
    }
}
