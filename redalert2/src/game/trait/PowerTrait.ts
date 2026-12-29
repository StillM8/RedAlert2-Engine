import { NotifySpawn } from './interface/NotifySpawn';
import { NotifyHealthChange } from './interface/NotifyHealthChange';
import { NotifyUnspawn } from './interface/NotifyUnspawn';
import { NotifyOwnerChange } from './interface/NotifyOwnerChange';
import { NotifyWarpChange } from './interface/NotifyWarpChange';
import { NotifyTick } from './interface/NotifyTick';
export class PowerTrait {
    [NotifySpawn.onSpawn](entity: any, timestamp: number): void {
        if (entity.isTechno() &&
            entity.rules.power &&
            !this.isCapturablePower(entity, entity.owner)) {
            entity.owner.powerTrait?.updateFrom(entity, "add", timestamp);
        }
        this.refreshEnhancerHouse(entity, entity.owner, timestamp);
    }
    [NotifyUnspawn.onUnspawn](entity: any, timestamp: number): void {
        if (entity.isTechno() &&
            entity.rules.power &&
            !entity.warpedOutTrait.isActive() &&
            !this.isCapturablePower(entity, entity.owner)) {
            entity.owner.powerTrait?.updateFrom(entity, "remove", timestamp);
        }
        this.refreshEnhancerHouse(entity, entity.owner, timestamp);
    }
    [NotifyHealthChange.onChange](entity: any, timestamp: number): void {
        // Health scales surviving positive generators only. A consuming
        // building keeps its authored drain; a lethal hit is settled by the
        // existing unspawn removal, not a second health removal event.
        if (entity.isTechno() && entity.rules.power > 0 && entity.isSpawned &&
            !entity.isDestroyed && !entity.isDisposed && entity.healthTrait.health > 0 &&
            !entity.warpedOutTrait.isActive() &&
            !this.isCapturablePower(entity, entity.owner)) {
            entity.owner.powerTrait?.refreshHealthOutput(entity, timestamp);
        }
    }
    [NotifyOwnerChange.onChange](entity: any, oldOwner: any, timestamp: number): void {
        if (entity.rules.power && !entity.warpedOutTrait.isActive()) {
            if (!this.isCapturablePower(entity, oldOwner)) {
                oldOwner.powerTrait?.updateFrom(entity, "remove", timestamp);
            }
            if (!this.isCapturablePower(entity, entity.owner)) {
                entity.owner.powerTrait?.updateFrom(entity, "add", timestamp);
            }
        }
        this.refreshEnhancerHouse(entity, oldOwner, timestamp);
        this.refreshEnhancerHouse(entity, entity.owner, timestamp);
    }
    [NotifyWarpChange.onChange](entity: any, timestamp: number, isWarping: boolean): void {
        this.updatePositiveWarpPower(entity, timestamp, isWarping);
    }
    updatePositiveWarpPower(entity: any, timestamp: any, isWarping: boolean): void {
        // Positive generators are absent from the ledger while warped;
        // unspawn and owner-change already skip the warped entry. The
        // existing negative-power route is intentionally unchanged.
        if (entity.isTechno() && entity.rules.power > 0 &&
            entity.isSpawned && !entity.isDestroyed && !entity.isDisposed &&
            entity.healthTrait.health > 0 && !this.isCapturablePower(entity, entity.owner)) {
            entity.owner.powerTrait?.updateWarpOutput(entity, isWarping, timestamp);
        }
    }
    [NotifyTick.onTick](game: any): void {
        for (const combatant of game.getCombatants()) {
            combatant.powerTrait.refreshEmpState(game);
            combatant.powerTrait.updateBlackout(game);
        }
    }
    /** The enhancer itself can have zero Power, so the normal ledger delta
     * can be absent. Publish corrected house totals before other observers
     * receive the building spawn, unspawn or owner-change notification. */
    private refreshEnhancerHouse(entity: any, owner: any, game: any): void {
        if (entity.rules?.phobosPowerPlantEnhancer && game?.rules?.phobosEdition === "0.4.0.2") {
            owner?.powerTrait?.refreshEmpState(game);
        }
    }
    private isCapturablePower(entity: any, owner: any): boolean {
        return entity.rules.power > 0 && owner.isNeutral && entity.rules.needsEngineer;
    }
}
