import {selectYrOrdinaryLowPowerRate} from "@/game/rules/YrOrdinaryLowPowerPolicy";
import { isSelectedPhobosBuildLimitGroup } from "@/extensions/phobos/BuildLimitGroup";
import { NotifyTick } from "@/game/trait/interface/NotifyTick";
import { NotifyUnspawn } from "@/game/trait/interface/NotifyUnspawn";
import { NotifyOwnerChange } from "@/game/trait/interface/NotifyOwnerChange";
import { ProductionQueue, QueueStatus, QueueType } from "@/game/player/production/ProductionQueue";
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
            const queues = combatant.production.getAllQueues();
            // A read-only, pass-local witness for incoming B57's unique
            // record guard. No mutable state or checkpoint field is added.
            const pendingAtPassStart = isSelectedPhobosBuildLimitGroup(this.rules, combatant)
                ? queues.flatMap(queue => queue.getAll()) : [];
            for (const queue of queues) {
                this.tickQueue(queue, combatant, gameState, pendingAtPassStart);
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
    /** Ares derives the rate from the actual power ratio, not the already
     * clamped vanilla modifier. A weaker penalty must increase the rate. */
    private authoredPowerRate(player: any, options: {
        lowPowerPenalty?: number; minLowPower?: number; maxLowPower?: number;
    }): number {
        const rules = this.rules.general;
        const power = player.powerTrait?.power;
        const drain = player.powerTrait?.drain;
        if (!Number.isFinite(power) || !Number.isFinite(drain)) {
            return Math.max(0.01, player.production.buildSpeedModifier ?? 1);
        }
        const ratio = drain > 0 ? Math.max(0, Math.min(1, power / drain)) : 1;
        const penalty = options.lowPowerPenalty ?? rules.lowPowerPenaltyModifier ?? 1;
        let rate = 1 - penalty * (1 - ratio);
        rate = Math.max(rate, options.minLowPower ?? rules.minLowPowerProductionSpeed ?? 0.5);
        if (ratio < 1) rate = Math.min(rate, options.maxLowPower ?? rules.maxLowPowerProductionSpeed ?? 1);
        return Math.max(0.01, rate);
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
            // Capacity loss trims the same real queue from its tail. If it
            // removes the already-paid front entirely, refund its committed
            // amount once (prerequisite cancellation may already have removed
            // it before this after-tick callback). A surviving front retains
            // its ordinary paid progress.
            const front = aircraftQueue.getFirst();
            const spent = front?.creditsSpent ?? 0;
            aircraftQueue.maxSize = Math.max(0, helipadCapacity - currentAircraft);
            if (front && spent > 0 && !aircraftQueue.getAll().includes(front)) {
                player.credits += spent;
            }
        });
    }
    private tickQueue(
        queue: ProductionQueue, player: any, gameState: any,
        pendingAtPassStart: readonly { rules: any }[] = queue.getAll(),
    ): void {
        if (player.production?.productionEnabled === false || player.productionEnabled === false) {
            return;
        }
        // Exactly one group policy owns each queue's pre-payment/Ready
        // boundary. Private FactoryTrait delivery recheck remains Vehicle-only.
        if (queue.type === QueueType.Vehicles) {
            player.production?.recheckPhobosBuildLimitGroups?.(queue);
        }
        else if (queue.type === QueueType.Infantry || queue.type === QueueType.Structures) {
            this.trimPhobosOwnedGroupQueue(queue, player, pendingAtPassStart);
        }
        if (queue.status !== QueueStatus.Active)
            return;
        let hasProgress = false;
        const currentItem = queue.getFirst();
        const factoryType = player.production.getFactoryTypeForQueueType(queue.type);
        if (!player.production.hasOperationalFactory(factoryType, currentItem.rules)) {
            return;
        }
        const actualFactoryCount = player.production.getFactoryCount(factoryType);
        // The pinned Phobos house hook subtracts excluded factories per
        // category when calculating the multiple-factory bonus. Do not
        // change actual counts, ownership, primary selection or routing.
        let factoryCount = actualFactoryCount;
        if (this.rules.phobosEdition === "0.4.0.2") {
            for (const building of player.buildings ?? []) {
                if (building.rules?.factory === factoryType && building.rules.phobosExcludeFromMultipleFactoryBonus &&
                    building.isSpawned !== false && !building.isDestroyed && !building.isDisposed)
                    factoryCount--;
            }
            // MultipleFactory is a bonus for extra factories. An exclusively
            // excluded factory roster still permits the single-factory rate.
            if (factoryCount !== actualFactoryCount) factoryCount = Math.max(1, factoryCount);
        }
        const buildSpeedModifier = player.production.buildSpeedModifier;
        const itemRules = currentItem.rules;
        const aresBuildTime = itemRules?.aresAntaresType?.buildTime;
        const authored = aresBuildTime && Object.values(aresBuildTime).some(value => value !== undefined);
        const itemCost = currentItem.creditsEach;
        const general = this.rules.general;
        let buildTime = 54;
        if (!this.speedCheat.value) {
            if (authored) {
                // Compose the settings in the same order as the Ares hook:
                // speed and nominal cost describe a duration, then apply power
                // and all additional factories. Speed overrides only the wall
                // coefficient; it does not override power or factory count.
                const nominalCost = aresBuildTime.cost ?? itemRules.cost ?? itemCost;
                const speed = aresBuildTime.speed ?? general.buildSpeed;
                const duration = speed !== undefined
                    ? speed * nominalCost * 60 * GameSpeed.BASE_TICKS_PER_SECOND / 1000
                    : nominalCost / this.baseBuildSpeed;
                let ticks = duration * itemRules.buildTimeMultiplier / this.authoredPowerRate(player, aresBuildTime);
                const multiple = aresBuildTime.multipleFactory ?? general.multipleFactory;
                if (multiple > 0) ticks *= GameMath.pow(multiple, Math.max(0, factoryCount - 1));
                if (itemRules.wall && aresBuildTime.speed === undefined) ticks *= general.wallBuildSpeedCoefficient;
                buildTime = floorTo(ticks, 54);
            } else if (itemCost) {
                // Preserve the legacy path for rules without authored BuildTime tags.
                const multipleFactoryPenalty = 1 / GameMath.pow(general.multipleFactory, factoryCount - 1);
                const wallSpeedModifier = itemRules.wall ? 1 / general.wallBuildSpeedCoefficient : 1;
                const ordinaryRate = selectYrOrdinaryLowPowerRate(gameState, player, queue, currentItem, factoryType, factoryCount, buildSpeedModifier) ?? buildSpeedModifier;
                const speed = this.baseBuildSpeed * ordinaryRate * multipleFactoryPenalty * wallSpeedModifier;
                buildTime = floorTo((itemCost / speed) * itemRules.buildTimeMultiplier, 54);
            }
        }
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
    /** Incoming ordinary unique-record trim. As in B57, pop from the
     * tail before refunding: onUpdate observers see the old bank, and a
     * surviving partly paid head retains its actual progress. */
    private trimPhobosOwnedGroupQueue(
        queue: ProductionQueue, player: any, pendingAtPassStart: readonly { rules: any }[],
    ): void {
        if (!isSelectedPhobosBuildLimitGroup(this.rules, player) || !queue.currentSize) return;
        for (const item of queue.getAll()) {
            if (!queue.getAll().includes(item)) continue;
            const excess = player.production.getPhobosOwnedGroupQueueExcess?.(item.rules, queue, pendingAtPassStart) ?? 0;
            if (!excess) continue;
            const refund = excess === item.quantity ? item.creditsSpent : 0;
            queue.pop(item.rules, excess);
            player.credits += refund;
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
