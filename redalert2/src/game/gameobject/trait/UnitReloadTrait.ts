import { GameSpeed } from '@/game/GameSpeed';
import { ZoneType } from '@/game/gameobject/unit/ZoneType';
import { NotifyTick } from './interface/NotifyTick';
import { GameObject } from '@/game/gameobject/GameObject';
import { World } from '@/game/World';
import { fnv32aStrings } from "@/util/math";
import { NotifyOwnerChange } from "./interface/NotifyOwnerChange";
import { NotifyUnspawn } from "./interface/NotifyUnspawn";

export class UnitReloadTrait {
    readonly deterministicStateKey: string = "UnitReloadTrait";
    // Aircraft reload independently. Keep elapsed ticks by engine object ID,
    // not type or pad index (a different plane can occupy the same pad).
    private aircraftElapsed = new Map<number, number>();
    forgetAircraft(id: number): void { this.aircraftElapsed.delete(id); }
    [NotifyOwnerChange.onChange](): void { this.aircraftElapsed.clear(); this.cooldownTicks = undefined; }
    [NotifyUnspawn.onUnspawn](): void { this.aircraftElapsed.clear(); this.cooldownTicks = undefined; }
    captureState() {
        return { version: 1, aircraft: [...this.aircraftElapsed].sort((a,b) => a[0] - b[0]), groundCooldown: this.cooldownTicks ?? null };
    }
    restoreState(state: unknown): void {
        const s = state as ReturnType<UnitReloadTrait["captureState"]>;
        if (s?.version !== 1 || !Array.isArray(s.aircraft) ||
            (s.groundCooldown !== null && !Number.isFinite(s.groundCooldown))) throw new Error("Invalid reload state");
        const elapsed = new Map<number, number>();
        for (const item of s.aircraft) {
            if (!Array.isArray(item) || item.length !== 2 || !item.every(n => Number.isSafeInteger(n) && n >= 0) || elapsed.has(item[0]))
                throw new Error("Invalid aircraft reload timer");
            elapsed.set(item[0], item[1]);
        }
        this.cooldownTicks = s.groundCooldown ?? undefined;
        this.aircraftElapsed = elapsed;
    }
    getHash(): number {
        const s = this.captureState();
        return fnv32aStrings(["UnitReloadTrait", s.groundCooldown ?? "-", ...s.aircraft.flat()]);
    }
    private cooldownTicks?: number;
    [NotifyTick.onTick](gameObject: GameObject, world: World): void {
        const docked = gameObject.dockTrait?.getDockedUnits() ?? [];
        const eligibleIds = new Set<number>();
        for (const unit of docked) {
            if (!unit.isAircraft() || !this.canReloadUnit(unit)) continue;
            const own = unit.rules?.aresUnit?.reload?.rate;
            const rate = Number.isFinite(own) ? own : world.rules.general.repair.reloadRate;
            const interval = Math.max(1, Math.ceil(rate * (60 * GameSpeed.BASE_TICKS_PER_SECOND)));
            const elapsed = (this.aircraftElapsed.get(unit.id) ?? 0) + 1;
            if (elapsed >= interval) {
                unit.ammoTrait.ammo += 1; // Aircraft do not use ReloadAmount or EmptyReloadAmount.
                this.aircraftElapsed.delete(unit.id);
            } else {
                this.aircraftElapsed.set(unit.id, elapsed);
            }
            eligibleIds.add(unit.id);
        }
        for (const id of this.aircraftElapsed.keys()) {
            if (!eligibleIds.has(id)) this.aircraftElapsed.delete(id);
        }

        // Preserve the legacy manual-reload path for non-aircraft dock users.
        const dockedUnits = docked.filter((unit) => !unit.isAircraft());
        if (dockedUnits.some((unit) => this.canReloadUnit(unit))) {
            const rate = this.resolveReloadRate(dockedUnits, world);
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
    private resolveReloadRate(docked: GameObject[], world: World): number {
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
