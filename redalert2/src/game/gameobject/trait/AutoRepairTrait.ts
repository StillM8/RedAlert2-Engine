import {quoteYrOrdinaryBuildingRepairFee} from "@/game/rules/YrOrdinaryBuildingRepairFeePolicy";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { NotifyOwnerChange } from "@/game/gameobject/trait/interface/NotifyOwnerChange";
import { fnv32aStrings } from "@/util/math";
import { GameSpeed } from "@/game/GameSpeed";
interface GameObject {
    healthTrait: {
        health: number;
        maxHitPoints: number;
        getHitPoints(): number;
        healBy(amount: number, gameObject: GameObject, game: any): void;
    };
    isInfantry(): boolean;
    isBuilding(): boolean;
    owner: {
        credits: number;
        isAi?: boolean;
        isNeutral?: boolean;
        isObserver?: boolean;
    };
    purchaseValue: number;
}
export class AutoRepairTrait implements NotifyTick, NotifyOwnerChange {
    private freeRepair: boolean;
    private disabled: boolean;
    private cooldownTicks: number;
    private healLeftover: number;
    constructor(freeRepair: boolean = false) {
        this.freeRepair = freeRepair;
        this.disabled = true;
        this.cooldownTicks = 0;
        this.healLeftover = 0;
    }
    isDisabled(): boolean {
        return this.disabled;
    }
    setDisabled(disabled: boolean): void {
        this.disabled = disabled;
    }
    [NotifyTick.onTick](gameObject: GameObject, game: any): void {
        if (this.isDisabled())
            return;
        if (gameObject.healthTrait.health === 100) {
            this.setDisabled(true);
            return;
        }
        if (this.cooldownTicks <= 0) {
            const repairRules = game.rules.general.repair;
            const repairRate = gameObject.isInfantry()
                ? repairRules.iRepairRate
                : gameObject.isBuilding()
                    ? repairRules.repairRate
                    : repairRules.uRepairRate;
            this.cooldownTicks += GameSpeed.BASE_TICKS_PER_SECOND * repairRate * 60;
            const repairStep = gameObject.isInfantry() ? repairRules.iRepairStep : repairRules.repairStep;
            const repairPercent = this.freeRepair ? 0 : repairRules.repairPercent;
            const fullFee=!this.freeRepair&&this.healLeftover===0
                ?quoteYrOrdinaryBuildingRepairFee(gameObject,game,repairStep,repairPercent):undefined;
            if(fullFee!==undefined){
                if(gameObject.owner.credits<fullFee){
                    this.setDisabled(true);
                    return;
                }
                gameObject.owner.credits-=fullFee;
                gameObject.healthTrait.healBy(repairStep,gameObject,game);
                if(gameObject.healthTrait.health===100)this.setDisabled(true);
                return;
            }
            let healAmount: number;
            if (repairPercent) {
                const costPerHP = (repairPercent * gameObject.purchaseValue) / gameObject.healthTrait.maxHitPoints;
                const maxAffordable = Math.min(gameObject.owner.credits, Math.max(1, Math.floor(costPerHP * repairStep)));
                if (maxAffordable) {
                    healAmount = costPerHP ? maxAffordable / costPerHP : repairStep;
                    gameObject.owner.credits -= maxAffordable;
                }
                else {
                    healAmount = 0;
                    // Ares: only human-owned structures can retain the
                    // wrench when funds run out, and only with explicit no.
                    // Retry on the existing repair clock, do not accrue free
                    // healing or charge anyone until funds are available.
                    const pause = gameObject.isBuilding() &&
                        !gameObject.owner.isAi && !gameObject.owner.isNeutral && !gameObject.owner.isObserver &&
                        repairRules.repairStopOnInsufficientFunds === false;
                    if (!pause) this.setDisabled(true);
                }
            }
            else {
                healAmount = repairStep;
            }
            if (healAmount) {
                healAmount += this.healLeftover;
                healAmount = Math.min(gameObject.healthTrait.maxHitPoints - gameObject.healthTrait.getHitPoints(), healAmount);
                if (healAmount) {
                    const wholeHeal = Math.floor(healAmount);
                    this.healLeftover = healAmount - wholeHeal;
                    if (wholeHeal) {
                        gameObject.healthTrait.healBy(wholeHeal, gameObject, game);
                    }
                }
            }
        }
        else {
            this.cooldownTicks--;
        }
    }
    readonly deterministicStateKey = "AutoRepairTrait";
    captureState(): { version: 1; disabled: boolean; cooldownTicks: number; healLeftover: number } {
        return {version:1,disabled:this.disabled,cooldownTicks:this.cooldownTicks,healLeftover:this.healLeftover};
    }
    validateState(state:unknown): ReturnType<AutoRepairTrait["captureState"]> {
        const value=state as ReturnType<AutoRepairTrait["captureState"]>;
        // The existing repair-rate clock is fractional when a minute value
        // is not an integral tick count. Preserve that exact remainder.
        if(value?.version!==1 || typeof value.disabled!=="boolean" ||
            !Number.isFinite(value.cooldownTicks) || value.cooldownTicks < -1 ||
            !Number.isFinite(value.healLeftover) || value.healLeftover<0 || value.healLeftover>=1) {
            throw new Error("Invalid auto repair state");
        }
        return value;
    }
    restoreState(state:unknown):void {
        const value=this.validateState(state);
        this.disabled=value.disabled;
        this.cooldownTicks=value.cooldownTicks;
        this.healLeftover=value.healLeftover;
    }
    getHash():number {
        if(this.disabled && this.cooldownTicks===0 && this.healLeftover===0)return 0;
        return fnv32aStrings([this.deterministicStateKey,this.disabled?1:0,this.cooldownTicks,this.healLeftover]);
    }
    [NotifyOwnerChange.onChange](): void {
        this.setDisabled(true);
    }
}
