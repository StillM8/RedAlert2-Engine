import { fnv32aStrings } from "@/util/math";
import { NotifyTick } from './interface/NotifyTick';
import { AttackTask } from '../task/AttackTask';
import { GameObject } from '@/game/gameobject/GameObject';
export class OverpoweredTrait {
    private obj: GameObject;
    private chargers: Set<GameObject>;
    /**
     * The trait's contribution to the lockstep fingerprint.
     *
     * the chargers decide whether the structure is overpowered, so two clients that disagree about them treat it differently.
     */
    getHash(): number {
        return fnv32aStrings([
            "OverpoweredTrait",
            this.chargers.size,
        ]);
    }
    constructor(obj: GameObject) {
        this.obj = obj;
        this.chargers = new Set();
    }
    isOverpowered(): boolean {
        if (this.obj?.owner?.powerTrait?.isAresBatteryOverpowering?.(this.obj)) {
            return true;
        }
        let requiredChargers = 1;
        if (!this.obj?.poweredTrait?.isPoweredOn(true)) {
            requiredChargers += 2;
        }
        return this.chargers.size >= requiredChargers;
    }
    hasChargersToPowerOn(): boolean {
        return this.chargers.size >= 2;
    }
    chargeFrom(charger: GameObject): void {
        this.chargers.add(charger);
        this.swapAttackTaskWeapon();
    }
    [NotifyTick.onTick](gameObject: GameObject): void {
        if (this.chargers.size > 0) {
            let needsUpdate = false;
            this.chargers.forEach((charger) => {
                if (charger.isDestroyed ||
                    charger.isCrashing ||
                    charger.owner !== gameObject.owner ||
                    charger.attackTrait?.currentTarget?.obj !== gameObject) {
                    this.chargers.delete(charger);
                    needsUpdate = true;
                }
            });
            if (needsUpdate) {
                this.swapAttackTaskWeapon();
            }
        }
    }
    private swapAttackTaskWeapon(): void {
        const currentTask = this.obj?.unitOrderTrait.getCurrentTask();
        if (currentTask instanceof AttackTask) {
            const weapon = this.getWeapon();
            if (weapon) {
                currentTask.setWeapon(weapon);
            }
            else {
                currentTask.cancel();
            }
        }
    }
    public getWeapon(): any {
        return this.isOverpowered()
            ? this.obj?.secondaryWeapon
            : this.obj?.primaryWeapon;
    }
    dispose(): void {
        this.obj = undefined as any;
        this.chargers.clear();
    }
}
