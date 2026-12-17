import { fnv32aStrings } from "@/util/math";
import { NotifyOwnerChange } from './interface/NotifyOwnerChange';
import { NotifyTick } from './interface/NotifyTick';
import { NotifySpawn } from './interface/NotifySpawn';
import { GameObject } from '@/game/gameobject/GameObject';
import { World } from '@/game/World';
import { AresProduceCashEvent } from '@/game/event/AresProduceCashEvent';
export class OilDerrickTrait {
    private isActive: boolean = false;
    private produceCashCooldown: number = 0;
    [NotifySpawn.onSpawn](gameObject: GameObject): void {
        if (!gameObject.owner.isNeutral) {
            this.isActive = true;
        }
    }
    [NotifyOwnerChange.onChange](gameObject: GameObject, world: World): void {
        if (world.isNeutral && !gameObject.owner.isNeutral) {
            gameObject.owner.credits = Math.max(0, gameObject.owner.credits + gameObject.rules.produceCashStartup);
            this.isActive = true;
            this.produceCashCooldown = gameObject.rules.produceCashDelay;
            this.displayCash(gameObject, world, gameObject.rules.produceCashStartup);
        }
    }
    [NotifyTick.onTick](gameObject: GameObject, world?: World): void {
        if (this.isActive) {
            this.produceCashCooldown--;
            if (this.produceCashCooldown <= 0) {
                this.produceCashCooldown = gameObject.rules.produceCashDelay;
                gameObject.owner.credits = Math.max(0, gameObject.owner.credits + gameObject.rules.produceCashAmount);
                this.displayCash(gameObject, world, gameObject.rules.produceCashAmount);
            }
        }
    }
    /**
     * Antares `ProduceCashDisplay`: the cash payout shows as a flying string
     * over the building. Only the building's own type contributes the flag.
     */
    /**
     * The trait's contribution to the lockstep fingerprint.
     *
     * the derrick's active state and its cash cooldown decide when the derrick pays out, so two clients that disagree about them pay out at different times.
     */
    getHash(): number {
        return fnv32aStrings([
            "OilDerrickTrait",
            this.isActive ? 1 : 0,
            this.produceCashCooldown,
        ]);
    }
    private displayCash(gameObject: GameObject, world: World | undefined, amount: number): void {
        if (!amount) {
            return;
        }
        if (!gameObject.rules?.aresBuilding?.produceCashDisplay) {
            return;
        }
        world?.events?.dispatch?.(new AresProduceCashEvent(gameObject, amount));
    }
}
