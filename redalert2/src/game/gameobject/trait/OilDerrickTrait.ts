import { YR_ORDINARY_INCOME_STARTUP_POLICY } from "@/game/rules/YrOrdinaryIncomeStartupPolicy";
import { fnv32aStrings } from "@/util/math";
import { NotifyOwnerChange } from './interface/NotifyOwnerChange';
import { NotifyTick } from './interface/NotifyTick';
import { NotifySpawn } from './interface/NotifySpawn';
import { GameObject } from '@/game/gameobject/GameObject';
import { World } from '@/game/World';
import { AresProduceCashEvent } from '@/game/event/AresProduceCashEvent';

export class OilDerrickTrait {
    readonly deterministicStateKey = "OilDerrickTrait";
    private initialized = false;
    private produceCashCooldown = 0;

    private interval(gameObject: GameObject): number {
        const delay = gameObject.rules.produceCashDelay;
        return Number.isSafeInteger(Math.trunc(delay)) && delay > 0 ? Math.max(1, Math.trunc(delay)) : 0;
    }
    private canReceiveCash(owner: any): boolean {
        return !!owner && !owner.isObserver &&
            !(owner.country?.isMultiplayerPassive ?? owner.isNeutral);
    }
    private transact(gameObject: GameObject, world: World | undefined, amount: number): void {
        if (!Number.isFinite(amount) || !amount || !this.canReceiveCash(gameObject.owner)) return;
        const before = gameObject.owner.credits;
        gameObject.owner.credits = Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, before + Math.trunc(amount)));
        this.displayCash(gameObject, world, gameObject.owner.credits - before);
    }

    private isOrdinaryNeutralReward(gameObject:GameObject,world?:World):boolean {
        const amount=gameObject.rules.produceCashStartup;
        // Preserve unusual signed/invalid startup authoring and upgrade
        // semantics; only conventional positive stock rewards are qualified.
        return world?.rules?.yrOrdinaryIncomeStartupPolicy===YR_ORDINARY_INCOME_STARTUP_POLICY &&
            Number.isSafeInteger(amount)&&amount>0&&amount<=0x7fffffff&&!gameObject.aresUpgradeTrait;
    }
    payUpgradeStartup(gameObject: GameObject, world: any, amount: number): void {
        this.transact(gameObject, world, amount);
    }
    [NotifySpawn.onSpawn](gameObject: GameObject, world?: World): void {
        // An income structure initializes only once. A limbo/unlimbo cycle
        // cannot grant another startup transaction.
        if (!this.initialized) {
            this.initialized = true;
            this.produceCashCooldown = this.interval(gameObject);
            // Grand opening schedules passive income but does not grant
            // an ordinary stock neutral-capture reward.
            if(!this.isOrdinaryNeutralReward(gameObject,world))
                this.transact(gameObject, world, gameObject.rules.produceCashStartup);
        }
    }
    [NotifyOwnerChange.onChange](gameObject: GameObject, oldOwner: any, world: World): void {
        if (oldOwner === gameObject.owner) return;
        this.initialized = true;
        this.produceCashCooldown = this.interval(gameObject);
        // Ownership changes prime the timer even when startup is zero.
        // A capture by a multiplayer-passive house never transfers cash.
        const startup=this.isOrdinaryNeutralReward(gameObject,world)&&oldOwner?.country?.isMultiplayerPassive===false
            ?0:(gameObject.rules.produceCashStartup??0);
        this.transact(gameObject, world, startup +
            (gameObject.aresUpgradeTrait?.resetIncome() ?? 0));
    }
    [NotifyTick.onTick](gameObject: GameObject, world?: World): void {
        if (gameObject.isDestroyed || gameObject.isDisposed) return;
        const interval = this.interval(gameObject);
        let total = gameObject.aresUpgradeTrait?.takeDueIncome() ?? 0;
        if (interval) {
            if (!this.initialized) {
                // Old snapshots without the base timer do not mint startup cash.
                this.initialized = true;
                this.produceCashCooldown = interval;
            }
            if (this.produceCashCooldown <= 0) {
                this.produceCashCooldown = interval;
            } else if (--this.produceCashCooldown === 0) {
                this.produceCashCooldown = interval;
                total += gameObject.rules.produceCashAmount;
            }
        }
        // Native Ares pays the sum of base and each independent upgrade
        // timer as one transaction. Offline payouts are missed, not banked.
        if (total && !gameObject.warpedOutTrait?.isActive?.() &&
            !gameObject.empTrait?.isUnderEMP?.() &&
            gameObject.poweredTrait?.isPoweredOn?.() !== false) {
            this.transact(gameObject, world, total);
        }
    }
    captureState(): { version: 1; initialized: boolean; cooldown: number } {
        return { version: 1, initialized: this.initialized, cooldown: this.produceCashCooldown };
    }
    validateState(state: unknown): ReturnType<OilDerrickTrait["captureState"]> {
        const value = state as ReturnType<OilDerrickTrait["captureState"]>;
        if (value?.version !== 1 || typeof value.initialized !== "boolean" ||
            !Number.isSafeInteger(value.cooldown) || value.cooldown < 0 ||
            (!value.initialized && value.cooldown !== 0)) {
            throw new Error("Invalid oil derrick timer state");
        }
        return value;
    }
    restoreState(state: unknown): void {
        const value = this.validateState(state);
        this.initialized = value.initialized;
        this.produceCashCooldown = value.cooldown;
    }
    getHash(): number {
        return fnv32aStrings([
            "OilDerrickTrait",
            this.initialized ? 1 : 0,
            this.produceCashCooldown,
        ]);
    }
    private displayCash(gameObject: GameObject, world: World | undefined, amount: number): void {
        if (amount && gameObject.rules?.aresBuilding?.produceCashDisplay) {
            world?.events?.dispatch?.(new AresProduceCashEvent(gameObject, amount));
        }
    }
}
