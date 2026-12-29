import { TriggerExecutor } from "@/game/trigger/TriggerExecutor";
import { resolveHousePlayer } from "@/game/trigger/HouseReference";
import { applyAresKillDriver } from "@/extensions/ares/AresKillingDrivers";

/**
 * The Ares trigger actions that are documented in the Ares 3.0p1 trigger
 * action reference.
 *
 * They are additive: they only exist when the map authored them, and they
 * only change the behaviour of a house or object the map explicitly named.
 */

/**
 * Auxiliary Power (146).
 *
 * Permanently adds an amount to the specified house's auxiliary power. The
 * amount may be negative to create a drain or to remove auxiliary power that
 * was given earlier. Applying it multiple times is cumulative.
 *
 * The documented parameter order is `146,11,<house id>,0,0,0,0,<power>`, so
 * the house is parameter 2 and the amount is parameter 7.
 */
export class AuxiliaryPowerExecutor extends TriggerExecutor {
    execute(context: any, targets: any[]): void {
        const houseReference = this.action?.params?.[2];
        const amount = this.action?.params?.[7];
        const target = resolveHousePlayer(context, houseReference);
        if (!target || !Number.isFinite(amount)) {
            return;
        }
        target.powerTrait?.applyAresAuxiliaryPower?.(Number(amount));
    }
}

/**
 * Kill Drivers Of (147).
 *
 * Kills all drivers of the units that have the trigger attached. The action
 * respects Protected Drivers, Iron Curtain, and the other mechanisms that
 * prevent drivers from being killed. All affected units change to the
 * country specified by the house index; -1 means the Special house.
 *
 * The documented parameter order is `147,0,<house id>,0,0,0,0,A`.
 */
export class KillDriversOfExecutor extends TriggerExecutor {
    execute(context: any, targets: any[]): void {
        const houseReference = this.action?.params?.[2];
        const target = resolveHousePlayer(context, houseReference) ?? context?.specialPlayer;
        if (!target) {
            return;
        }
        // The units that carry this trigger are the ones the action names.
        for (const object of targets ?? []) {
            if (!object?.isTechno?.()) {
                continue;
            }
            applyAresKillDriver(object, target, context, {
                killDriver: true,
                killDriverBelowPercent: 1,
                killDriverChance: 1,
                killDriverOwner: target,
                killDriverRemoveVeterancy: false,
                affectsAllies: true,
                affectsEnemies: true,
            });
        }
    }
}

/**
 * Set EVA Voice (148).
 *
 * Sets the player's EVA voice. The built-in EVAs are 0, 1, and 2 for Allied,
 * Russian and Yuri respectively; higher numbers are custom EVAs, and -1
 * disables EVA.
 *
 * The documented parameter order is `148,0,<eva index>,0,0,0,0,A`.
 */
export class SetEvaVoiceExecutor extends TriggerExecutor {
    execute(context: any, targets: any[]): void {
        const value = this.action?.params?.[2];
        if (!Number.isSafeInteger(value)) {
            return;
        }
        // The house owns the EVA voice; without an EVA service on the house the
        // action is a no-op rather than a crash.
        const house = resolveHousePlayer(context, this.trigger?.houseName);
        house?.evaTrait?.setEvaVoice?.(value);
        if (house) {
            house.evaVoice = value;
        }
    }
}

/**
 * Set Group (149).
 *
 * Sets the group number of the object that triggered this action. The group
 * makes units available for recruitment through the AI's TeamTypes and
 * TaskForces.
 *
 * The documented parameter order is `149,0,<group number>,0,0,0,0,A`.
 */
export class SetGroupExecutor extends TriggerExecutor {
    execute(context: any, targets: any[]): void {
        const value = this.action?.params?.[2];
        if (!Number.isSafeInteger(value)) {
            return;
        }
        // The object that triggered the action is the one whose group changes.
        const object = (targets ?? [])[0];
        if (!object) {
            return;
        }
        object.group = value;
        // Group membership drives AI recruitment, so the world has to be told
        // that this object is now available.
        context?.triggers?.onGroupChanged?.(object, value);
    }
}
