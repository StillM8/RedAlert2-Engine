import { setAresFirestormTriggerActive } from "@/extensions/ares/AresFirestorm";
import { hasOperationalAresFirestormProvider } from "@/game/gameobject/trait/SuperWeaponTrait";
import { resolveTriggerHousePlayer } from "@/game/trigger/HouseReference";
import { TriggerExecutor } from "@/game/trigger/TriggerExecutor";

/** Ares actions 92/93 toggle the trigger-owned Firestorm latch for its house. */
export class AresFirestormExecutor extends TriggerExecutor {
    constructor(action: any, trigger: any, private readonly active: boolean) {
        super(action, trigger);
    }

    execute(context: any): void {
        const player = resolveTriggerHousePlayer(context, this.trigger);
        if (!player || player.isAi !== true) return;

        // Action 92 ignores charge readiness, but the house still needs an
        // operational Firestorm generator. Action 93 can always clear its latch.
        if (this.active && !hasOperationalAresFirestormProvider(player)) return;
        setAresFirestormTriggerActive(player, this.active);
    }
}
