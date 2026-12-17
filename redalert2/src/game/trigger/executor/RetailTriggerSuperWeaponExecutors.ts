import { TriggerExecutor } from "@/game/trigger/TriggerExecutor";
import { resolveTriggerHousePlayer } from "@/game/trigger/HouseReference";
import { SuperWeaponStatus } from "@/game/SuperWeapon";

/**
 * The retail Yuri's Revenge trigger actions that act on a superweapon.
 *
 * The superweapon is named by the second parameter, and the house that owns
 * it is the house that owns the trigger.
 */

/**
 * Set Superweapon Charge (129).
 *
 * Sets a superweapon's charge to a percentage. Zero percent means the
 * weapon is still charging and 100 percent means it is ready.
 */
export class SetSuperWeaponChargeExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveTriggerHousePlayer(context, this.trigger);
        const weapon = player?.superWeaponsTrait?.get?.(String(this.action.params[1]));
        if (!weapon) {
            return;
        }
        const percent = Number(this.action.params[6]);
        if (!Number.isFinite(percent)) {
            return;
        }
        const clamped = Math.max(0, Math.min(100, percent));
        if (clamped >= 100) {
            weapon.chargeTicks = 0;
            weapon.status = SuperWeaponStatus.Ready;
            return;
        }
        // The charge is a fraction of the weapon's own recharge time, so the
        // weapon becomes ready when the remaining time runs out.
        const elapsed = Math.floor((clamped / 100) * weapon.rechargeTicks);
        weapon.chargeTicks = Math.max(0, weapon.rechargeTicks - elapsed);
        weapon.status = weapon.chargeTicks === 0
            ? SuperWeaponStatus.Ready
            : SuperWeaponStatus.Charging;
    }
}

/**
 * Superweapon Reset Recharge Time (133).
 *
 * Resets a superweapon's charge time to its normal value, the `RechargeTime`
 * of its type.
 */
export class SuperweaponResetRechargeTimeExecutor extends TriggerExecutor {
    execute(context: any): void {
        const player = resolveTriggerHousePlayer(context, this.trigger);
        const weapon = player?.superWeaponsTrait?.get?.(String(this.action.params[1]));
        if (!weapon) {
            return;
        }
        const rechargeTime = Number(weapon.rules?.rechargeTime);
        if (!Number.isFinite(rechargeTime) || rechargeTime <= 0) {
            return;
        }
        // The retail value is in seconds; the engine counts ticks.
        const ticks = Math.floor(rechargeTime * 60);
        weapon.rechargeTicks = ticks;
        weapon.chargeTicks = ticks;
        weapon.status = SuperWeaponStatus.Charging;
    }
}
