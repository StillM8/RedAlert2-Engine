import { GameSpeed } from '@/game/GameSpeed';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { NotifyTick } from './interface/NotifyTick';
import { GameObject } from '@/game/gameobject/GameObject';
import { World } from '@/game/World';
export class UnitReloadTrait {
    private cooldownTicks?: number;
    [NotifyTick.onTick](gameObject: GameObject, world: World): void {
        if (gameObject.dockTrait &&
            gameObject.dockTrait.hasDockedUnits() &&
            !gameObject.dockTrait.getDockedUnits().every((unit) => !this.canReloadUnit(unit))) {
            // Antares `ReloadRate`: the docked unit's own rate overrides the
            // global `[General] ReloadRate`.
            const rate = this.resolveReloadRate(gameObject, world);
            if (this.cooldownTicks === undefined) {
                this.cooldownTicks =
                    GameSpeed.BASE_TICKS_PER_SECOND *
                        rate *
                        60;
            }
            if (this.cooldownTicks <= 0) {
                this.cooldownTicks =
                    GameSpeed.BASE_TICKS_PER_SECOND *
                        rate *
                        60;
                const dockedUnits = gameObject.dockTrait.getDockedUnits();
                const unitsToReload = dockedUnits[0].ammo === 0 ? dockedUnits.slice(0, 1) : dockedUnits;
                for (const unit of unitsToReload) {
                    if (this.canReloadUnit(unit)) {
                        // Antares `ReloadAmount` / `EmptyReloadAmount`: the
                        // number of ammo points restored per reload step. The
                        // empty variant applies while the unit has no ammo
                        // left at all.
                        const rules = unit.rules?.aresUnit?.reload;
                        const amount = rules
                            ? (unit.ammoTrait.ammo === 0
                                ? (rules.emptyReloadAmount ?? rules.reloadAmount)
                                : rules.reloadAmount)
                            : 1;
                        unit.ammoTrait.ammo += Math.max(1, amount);
                    }
                }
            }
            else {
                this.cooldownTicks--;
            }
        }
    }
    /**
     * Antares `ReloadRate` (src/Ext/TechnoType/Body.h): the reload rate in
     * minutes of the docked unit, overriding the global `ReloadRate`. The
     * unit that is docked supplies the value, not the facility.
     */
    private resolveReloadRate(gameObject: GameObject, world: World): number {
        const docked = gameObject.dockTrait?.getDockedUnits?.() ?? [];
        for (const unit of docked) {
            const authored = unit.rules?.aresUnit?.reload?.rate;
            if (authored !== undefined && Number.isFinite(authored)) {
                return authored;
            }
        }
        return world.rules.general.repair.reloadRate;
    }
    canReloadUnit(unit: GameObject): boolean {
        return !(!unit.ammoTrait ||
            !unit.rules.manualReload ||
            unit.ammoTrait.isFull() ||
            unit.zone === ZoneType.Air);
    }
}
