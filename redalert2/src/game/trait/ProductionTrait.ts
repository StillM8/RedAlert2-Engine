import { NotifyTick } from "@/game/trait/interface/NotifyTick";
import { NotifyUnspawn } from "@/game/trait/interface/NotifyUnspawn";
import { NotifyOwnerChange } from "@/game/trait/interface/NotifyOwnerChange";
import { ProductionQueue, QueueStatus } from "@/game/player/production/ProductionQueue";
import { InsufficientFundsEvent } from "@/game/event/InsufficientFundsEvent";
import { TechnoRules, FactoryType } from "@/game/rules/TechnoRules";
import { NotifySpawn } from "@/game/trait/interface/NotifySpawn";
import { NotifyPower } from "@/game/trait/interface/NotifyPower";
import { PowerTrait, PowerLevel } from "@/game/player/trait/PowerTrait";
import { clamp, floorTo } from "@/util/math";
import { GameSpeed } from "@/game/GameSpeed";
import { ObjectType } from "@/engine/type/ObjectType";
import { GameMath } from "@/game/math/GameMath";
export class ProductionTrait implements NotifyTick, NotifySpawn, NotifyUnspawn, NotifyOwnerChange, NotifyPower {
    private rules: any;
    private speedCheat: any;
    private availableObjectRules: Set<any>;
    private baseBuildSpeed: number;
    constructor(rules: any, speedCheat: any) {
        if (!speedCheat || !('value' in speedCheat)) {
            throw new Error('ProductionTrait requires a shared speedCheat BoxedVar');
        }
        this.rules = rules;
        this.speedCheat = speedCheat;
        this.availableObjectRules = new Set();
        const buildSpeedTicks = 60 * rules.general.buildSpeed * GameSpeed.BASE_TICKS_PER_SECOND;
        this.baseBuildSpeed = 1 / (buildSpeedTicks / 1000);
        [
            ...rules.buildingRules.values(),
            ...rules.infantryRules.values(),
            ...rules.vehicleRules.values(),
            ...rules.aircraftRules.values(),
        ].forEach((rule) => {
            if (rule.owner.length) {
                this.availableObjectRules.add(rule);
            }
        });
    }
    [NotifyTick.onTick](gameState: any): void {
        for (const combatant of gameState.getCombatants()) {
            for (const queue of combatant.production.getAllQueues()) {
                this.tickQueue(queue, combatant, gameState);
            }
        }
    }
    [NotifySpawn.onSpawn](entity: any, gameState: any): void {
        if (entity.isBuilding() && entity.owner.production) {
            const factoryType = entity.rules.factory;
            if (factoryType) {
                if (!entity.owner.production.getPrimaryFactory(factoryType)) {
                    entity.owner.production.setPrimaryFactory(entity);
                }
                entity.owner.production.incrementFactoryCount(factoryType);
                if (factoryType === FactoryType.AircraftType) {
                    this.updateAircraftQueueMaxSize(entity.owner, gameState);
                }
            }
        }
        else if (entity.isAircraft() &&
            entity.owner.production &&
            this.rules.general.padAircraft.includes(entity.name)) {
            this.updateAircraftQueueMaxSize(entity.owner, gameState);
        }
    }
    [NotifyUnspawn.onUnspawn](entity: any, gameState: any): void {
        if (entity.isBuilding() && entity.owner.production) {
            this.ensurePrerequisites(entity.owner);
            const factoryType = entity.rules.factory;
            if (factoryType) {
                if (entity.owner.production.getPrimaryFactory(factoryType) === entity) {
                    entity.owner.production.crownPrimaryFactoryHeir(factoryType);
                }
                entity.owner.production.decrementFactoryCount(factoryType);
                if (factoryType === FactoryType.AircraftType) {
                    this.updateAircraftQueueMaxSize(entity.owner, gameState);
                }
            }
        }
        else if (entity.isAircraft() &&
            entity.owner.production &&
            this.rules.general.padAircraft.includes(entity.name)) {
            this.updateAircraftQueueMaxSize(entity.owner, gameState);
        }
    }
    [NotifyOwnerChange.onChange](entity: any, oldOwner: any, gameState: any): void {
        if (entity.isBuilding()) {
            this.ensurePrerequisites(oldOwner);
            const factoryType = entity.rules.factory;
            if (factoryType) {
                if (oldOwner.production?.getPrimaryFactory(factoryType) === entity) {
                    oldOwner.production.crownPrimaryFactoryHeir(factoryType);
                }
                if (entity.owner.production && !entity.owner.production.getPrimaryFactory(factoryType)) {
                    entity.owner.production.setPrimaryFactory(entity);
                }
                oldOwner.production?.decrementFactoryCount(factoryType);
                entity.owner.production?.incrementFactoryCount(factoryType);
                if (factoryType === FactoryType.AircraftType) {
                    this.updateAircraftQueueMaxSize(entity.owner, gameState);
                    this.updateAircraftQueueMaxSize(oldOwner, gameState);
                }
            }
        }
        else if (entity.isAircraft() &&
            this.rules.general.padAircraft.includes(entity.name)) {
            this.updateAircraftQueueMaxSize(entity.owner, gameState);
            this.updateAircraftQueueMaxSize(oldOwner, gameState);
        }
    }
    [NotifyPower.onPowerLow](player: any): void {
        if (player.production) {
            player.production.buildSpeedModifier = this.computeLowPowerBuildSpeedModifier(player.powerTrait.power, player.powerTrait.drain);
        }
    }
    [NotifyPower.onPowerRestore](player: any): void {
        if (player.production) {
            player.production.buildSpeedModifier = 1;
        }
    }
    [NotifyPower.onPowerChange](player: any): void {
        if (player.powerTrait?.level === PowerLevel.Low && player.production) {
            player.production.buildSpeedModifier = this.computeLowPowerBuildSpeedModifier(player.powerTrait.power, player.powerTrait.drain);
        }
    }
    private computeLowPowerBuildSpeedModifier(power: number, drain: number): number {
        const powerRatio = 1 - Math.min(1, power / drain);
        const generalRules = this.rules.general;
        const penaltyModifier = (0.3 * generalRules.lowPowerPenaltyModifier * powerRatio) / 0.15;
        return clamp(1 - penaltyModifier, generalRules.minLowPowerProductionSpeed, generalRules.maxLowPowerProductionSpeed);
    }
    /**
     * The build speed implied by an Ares `BuildTime.Speed` value.
     *
     * Ares expresses that key as the number of minutes it takes to produce
     * an object costing 1000 credits; the engine's own base speed is the
     * same quantity derived from `[General]` BuildSpeed.
     */
    private buildSpeedForSpeed(minutes: number): number {
        const buildSpeedTicks = 60 * minutes * GameSpeed.BASE_TICKS_PER_SECOND;
        return 1 / (buildSpeedTicks / 1000);
    }
    /**
     * Apply Ares' per-type low-power build-time settings.
     *
     * The player-wide modifier already carries the global penalty and the
     * global clamps. A type that overrides them gets the penalty re-scaled
     * against its own multiplier and re-clamped against its own bounds.
     */
    private applyPerTypeLowPower(
        modifier: number,
        aresBuildTime: { lowPowerPenalty?: number; minLowPower?: number; maxLowPower?: number },
    ): number {
        const generalRules = this.rules.general;
        const penaltyOverride = aresBuildTime.lowPowerPenalty;
        const minOverride = aresBuildTime.minLowPower;
        const maxOverride = aresBuildTime.maxLowPower;
        if (penaltyOverride === undefined && minOverride === undefined && maxOverride === undefined) {
            return modifier;
        }
        // A modifier of 1 means the player has full power, so there is no
        // penalty to re-scale.
        if (modifier === 1) {
            return 1;
        }
        const globalPenalty = generalRules.lowPowerPenaltyModifier;
        const penaltyRatio = penaltyOverride === undefined || globalPenalty === 0
            ? 1
            : penaltyOverride / globalPenalty;
        const min = minOverride ?? generalRules.minLowPowerProductionSpeed;
        const max = maxOverride ?? generalRules.maxLowPowerProductionSpeed;
        return clamp(modifier * penaltyRatio, min, max);
    }
    private updateAircraftQueueMaxSize(player: any, gameState: any): void {
        if (!player.production)
            return;
        gameState.afterTick(() => {
            const helipadCapacity = [...player.buildings]
                .filter(building => building.helipadTrait)
                .reduce((total, building) => total + building.dockTrait.numberOfDocks, 0);
            const currentAircraft = player
                .getOwnedObjectsByType(ObjectType.Aircraft, true)
                .filter(aircraft => gameState.rules.general.padAircraft.includes(aircraft.name))
                .length;
            const aircraftQueue = player.production.getQueueForFactory(FactoryType.AircraftType);
            aircraftQueue.maxSize = Math.max(0, helipadCapacity - currentAircraft);
        });
    }
     private tickQueue(queue: ProductionQueue, player: any, gameState: any): void {
        if (player.production?.productionEnabled === false || player.productionEnabled === false) {
            return;
        }
        if (queue.status !== QueueStatus.Active)
            return;
        let hasProgress = false;
        const currentItem = queue.getFirst();
        const factoryType = player.production.getFactoryTypeForQueueType(queue.type);
        if (!player.production.hasOperationalFactory(factoryType)) {
            return;
        }
        const factoryCount = player.production.getFactoryCount(factoryType);
        const buildSpeedModifier = player.production.buildSpeedModifier;
        const itemRules = currentItem.rules;
        const aresBuildTime = itemRules?.aresAntaresType?.buildTime;
        // Antares' per-type build-time overrides. Each one falls back to the
        // [General] value the engine already used, so content that authors
        // none of them behaves exactly like vanilla.
        const multipleFactoryFactor = aresBuildTime?.multipleFactory ?? this.rules.general.multipleFactory;
        const multipleFactoryPenalty = 1 / GameMath.pow(multipleFactoryFactor, factoryCount - 1);
        const wallSpeedModifier = currentItem.rules.wall
            ? 1 / this.rules.general.wallBuildSpeedCoefficient
            : 1;
        // BuildTime.Speed is the time in minutes to produce an object which
        // costs 1000 credits. It replaces the global build speed for this
        // type, and it is a FINAL value: Ares drops the wall speed
        // coefficient for a type that sets it.
        const perTypeSpeed = aresBuildTime?.speed;
        // BuildTime.LowPowerPenalty, BuildTime.MinLowPower and
        // BuildTime.MaxLowPower re-scale the low-power penalty for this type.
        // The player-wide modifier already carries the global values, so the
        // per-type values are applied on top of it.
        const effectiveBuildSpeedModifier = aresBuildTime
            ? this.applyPerTypeLowPower(buildSpeedModifier, aresBuildTime)
            : buildSpeedModifier;
        const effectiveBuildSpeed = perTypeSpeed !== undefined
            ? this.buildSpeedForSpeed(perTypeSpeed)
            : this.baseBuildSpeed * effectiveBuildSpeedModifier * multipleFactoryPenalty * wallSpeedModifier;
        const itemCost = currentItem.creditsEach;
        // BuildTime.Cost makes the build time as if the item cost this much.
        const effectiveCost = aresBuildTime?.cost ?? itemCost;
        const buildTime = effectiveCost && !this.speedCheat.value
            ? floorTo((effectiveCost / effectiveBuildSpeed) * currentItem.rules.buildTimeMultiplier, 54)
            : 54;
        const finalBuildTime = Math.max(54, buildTime);
        const playerCredits = player.credits;
        const remainingCost = currentItem.creditsEach - currentItem.creditsSpent;
        const affordableAmount = Math.min(player.credits, itemCost / finalBuildTime + currentItem.creditsSpentLeftover, remainingCost);
        if (affordableAmount > 0) {
            const spendAmount = Math.floor(affordableAmount);
            currentItem.creditsSpentLeftover = affordableAmount - spendAmount;
            if (spendAmount) {
                currentItem.creditsSpent += spendAmount;
                currentItem.progress = currentItem.creditsSpent / currentItem.creditsEach;
                player.credits -= spendAmount;
                hasProgress = true;
            }
        }
        else if (!currentItem.creditsEach) {
            const progressIncrement = currentItem.progress * finalBuildTime;
            currentItem.progress = Math.min(1, (1 + progressIncrement) / finalBuildTime);
            hasProgress = true;
        }
        if (hasProgress && currentItem.progress === 1) {
            queue.status = QueueStatus.Ready;
        }
        if (playerCredits > 0 && !player.credits) {
            gameState.events.dispatch(new InsufficientFundsEvent(player));
        }
        if (hasProgress) {
            queue.notifyUpdated();
        }
    }
    private ensurePrerequisites(player: any): void {
        if (!player.production)
            return;
        for (const queue of player.production.getAllQueues()) {
            const itemsToRemove = queue.getAll().map(item => ({
                rules: item.rules,
                quantity: item.quantity,
                creditsSpent: item.creditsSpent
            }));
            for (const item of itemsToRemove) {
                if (!player.production.isAvailableForProduction(item.rules)) {
                    queue.pop(item.rules, item.quantity);
                    player.credits += item.creditsSpent;
                }
            }
        }
    }
    getAvailableObjects(): any[] {
        return [...this.availableObjectRules];
    }
}
