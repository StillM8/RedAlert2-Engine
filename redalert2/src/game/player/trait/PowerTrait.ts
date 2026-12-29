import { collectPowerPlantModifiers, enhancedOutput } from "@/extensions/phobos/PowerPlantEnhancer";
import { PowerLowEvent } from '../../event/PowerLowEvent';
import { PowerRestoreEvent } from '../../event/PowerRestoreEvent';
import { PowerChangeEvent } from '../../event/PowerChangeEvent';
import { NotifyPower } from '../../trait/interface/NotifyPower';
import { fnv32aStrings } from '@/util/math';
import type { AresBatteryDefinitionLike } from '@/extensions/ares/AresBattery';
import { aresBatteryMatchesBuildingType } from '@/extensions/ares/AresBattery';
export enum PowerLevel {
    Low = 0,
    Normal = 1
}
export class PowerTrait {
    readonly deterministicStateKey: string = "PowerTrait";
    private player: any;
    private power: number;
    private drain: number;
    private level: PowerLevel;
    private blackoutFrames: number;
    private powerByObject: Map<any, number>;
    /** Installed upgrades are not objects on the map. Their fixed drain is
     * a derived part of the house ledger, tracked to reconcile each tick. */
    private upgradeDrain=0;
    /** Auxiliary output/drain from active Ares Battery superweapons. */
    private auxiliaryPower: number;
    private activeAresBatteries: number;
    private batteryKeepOnline: Map<string, number>;
    private batteryOverpower: Map<string, number>;
    /** The Ares drain each building applies to the house. */
    private aresDrains = new Map<any, number>();
    /** The Ares drains a restored state carries, keyed by the object's id. */
    private aresDrainsById = new Map<number, number>();
    constructor(player: any) {
        this.player = player;
        this.power = 0;
        this.drain = 0;
        this.level = PowerLevel.Normal;
        this.blackoutFrames = 0;
        this.powerByObject = new Map();
        this.auxiliaryPower = 0;
        this.activeAresBatteries = 0;
        this.batteryKeepOnline = new Map();
        this.batteryOverpower = new Map();
    }
    isLowPower(): boolean {
        return this.level === PowerLevel.Low;
    }
    setBlackoutFor(frames: number, world: any) {
        const wasBlackedOut = this.blackoutFrames > 0;
        this.blackoutFrames = frames;
        if (!wasBlackedOut) {
            this.updateLevel(world);
        }
    }
    updateBlackout(world: any) {
        if (this.blackoutFrames > 0) {
            this.blackoutFrames--;
            if (this.blackoutFrames <= 0) {
                this.updateLevel(world);
            }
        }
    }
    getBlackoutDuration(): number {
        return this.blackoutFrames;
    }

    /** Adds one active Battery's auxiliary power and building-type effects. */
    activateAresBattery(definition: AresBatteryDefinitionLike, world?: any): void {
        const power = Number.isFinite(definition.batteryPower)
            ? Math.trunc(definition.batteryPower as number)
            : 0;
        this.activeAresBatteries++;
        this.auxiliaryPower += power;
        if (power >= 0) {
            this.power += power;
        }
        else {
            this.drain += -power;
        }
        this.addBatteryTypes(this.batteryKeepOnline, definition.batteryKeepOnline);
        this.addBatteryTypes(this.batteryOverpower, definition.batteryOverpower);
        this.notifyPowerChanged(world);
    }

    /** Removes one active Battery using Antares' duplicate-preserving semantics. */
    deactivateAresBattery(definition: AresBatteryDefinitionLike, world?: any): void {
        if (this.activeAresBatteries <= 0) return;
        const power = Number.isFinite(definition.batteryPower)
            ? Math.trunc(definition.batteryPower as number)
            : 0;
        this.activeAresBatteries--;
        this.auxiliaryPower -= power;
        if (power >= 0) {
            this.power -= power;
        }
        else {
            this.drain -= -power;
        }
        this.removeBatteryTypes(this.batteryKeepOnline, definition.batteryKeepOnline);
        this.removeBatteryTypes(this.batteryOverpower, definition.batteryOverpower);
        this.notifyPowerChanged(world);
    }

    isAresBatteryActive(): boolean {
        return this.activeAresBatteries > 0;
    }

    isAresBatteryKeepingOnline(building: any): boolean {
        return this.isAresBatteryActive() && this.hasBatteryBuildingType(this.batteryKeepOnline, building);
    }

    isAresBatteryOverpowering(building: any): boolean {
        return this.isAresBatteryActive() && this.hasBatteryBuildingType(this.batteryOverpower, building);
    }

    getAresAuxiliaryPower(): number {
        return this.auxiliaryPower;
    }

    /**
     * Applies a permanent change to a house's auxiliary power.
     *
     * The Ares Auxiliary Power trigger action (146) adds an amount to the
     * target house, and may be negative to create a drain or to remove
     * auxiliary power that was given earlier. The change is cumulative, and
     * it persists across save/load because the auxiliary power is part of
     * the player's own state.
     */
    applyAresAuxiliaryPower(amount: number): number {
        if (!Number.isFinite(amount) || amount === 0) {
            return this.auxiliaryPower;
        }
        const delta = Math.trunc(amount);
        this.auxiliaryPower += delta;
        if (delta >= 0) {
            this.power += delta;
        }
        else {
            this.drain += -delta;
        }
        return this.auxiliaryPower;
    }
    /**
     * The Ares drain a building applies to its house.
     *
     * Antares lets a type name `Drain.Amount` and `Drain.Local`. The amount
     * is taken off the house's power output, and `Drain.Local=yes` restricts
     * the drain to the power plant that is drained rather than the house's
     * whole output. A negative amount creates power instead.
     */
    private aresDrainOf(object: any): number {
        const drain = object?.rules?.aresDrain;
        if (!drain || !Number.isFinite(drain.amount)) {
            return 0;
        }
        return drain.amount;
    }

    updateFrom(object: any, action: 'add' | 'update' | 'remove', world: any, notifyUnchanged = true) {
        const power = object.rules.power;
        if (!power) {
            // A building that only drains still changes the house's power.
            this.updateAresDrain(object, action, world);
            return;
        }
        if (power < 0) {
            if (action === 'add' || action === 'remove') {
                this.drain += action === 'add' ? -power : power;
            }
            // The building leaves, so its Ares drain leaves with it.
            if (action === 'remove') {
                this.updateAresDrain(object, "remove", world);
            }
        }
        else {
            // A building may produce power and drain it at the same time.
            this.updateAresDrain(object, action, world);
            const modifiers = collectPowerPlantModifiers(this.player, world);
            const output = (value: number) => this.getEffectivePowerOutput(object, enhancedOutput(object, value, modifiers));
            let powerDelta = 0;
            if (action === 'add') {
                const powerValue = this.computeObjectPowerOutput(object);
                this.powerByObject.set(object, powerValue);
                powerDelta = output(powerValue);
            }
            else if (action === 'update' || action === 'remove') {
                const oldPowerValue = this.powerByObject.get(object);
                if (oldPowerValue === undefined) {
                    throw new Error("Cannot update power before add.");
                }
                if (action === 'update') {
                    const newPowerValue = this.computeObjectPowerOutput(object);
                    this.powerByObject.set(object, newPowerValue);
                    powerDelta = output(newPowerValue) -
                        output(oldPowerValue);
                }
                else {
                    this.powerByObject.delete(object);
                    powerDelta = -output(oldPowerValue);
                }
            }
            this.power += powerDelta;
            if (powerDelta || notifyUnchanged) this.notifyPowerChanged(world);
            return;
        }
        this.notifyPowerChanged(world);
    }
    /** Register a positive generator exactly once on release, at its then
     * current health/occupants, or remove its registered entry on warp.
     * The normal EMP gate applies to either delta without a redundant event
     * if the resulting effective contribution is already zero. */
    updateWarpOutput(object: any, isWarping: boolean, world: any): void {
        if (object.owner !== this.player || object.rules.power <= 0 ||
            this.powerByObject.has(object) !== isWarping) return;
        this.updateFrom(object, isWarping ? "remove" : "add", world, false);
    }
    /** Refresh only the nominal health-sensitive output of an already
     * registered positive generator. While EMP suppresses the output the
     * nominal cache still needs the new health value, so expiry restores
     * the damaged output. Do not emit an unchanged effective-power event
     * or reapply the independent Ares drain on a health update. */
    refreshHealthOutput(object: any, world: any): void {
        if (object.owner !== this.player || object.rules.power <= 0) return;
        const oldPowerValue = this.powerByObject.get(object);
        if (oldPowerValue === undefined) return;
        const newPowerValue = this.computeObjectPowerOutput(object);
        if (newPowerValue === oldPowerValue) return;
        this.powerByObject.set(object, newPowerValue);
        const modifiers = collectPowerPlantModifiers(this.player, world);
        const output = (value: number) => this.getEffectivePowerOutput(object, enhancedOutput(object, value, modifiers));
        const powerDelta = output(newPowerValue) - output(oldPowerValue);
        if (!powerDelta) return;
        this.power += powerDelta;
        this.notifyPowerChanged(world);
    }
    /**
     * Apply the Ares drain of one building.
     *
     * The drain takes power away from the house, and it is released again
     * when the building goes away.
     */
    private updateAresDrain(object: any, action: 'add' | 'update' | 'remove', world: any): void {
        const amount = this.aresDrainOf(object);
        if (amount === 0) {
            return;
        }
        // Antares applies the limit twice: once for the draining building and
        // once for the drained one, and each takes the smaller of the two.
        // A limit of zero means no change, so the amount stands.
        const limit = (value: number, cap: number): number => {
            if (cap <= 0) {
                return Math.max(value, -cap);
            }
            return Math.min(value, cap);
        };
        const drained = object.rules?.aresDrain;
        const local = drained?.local === true;
        const effective = local ? limit(amount, drained?.amount ?? 0) : amount;
        const previous = this.aresDrains.get(object) ?? 0;
        if (action === "remove") {
            // The building goes away, so its drain is released.
            this.aresDrains.delete(object);
            const released = previous;
            if (released === 0) {
                return;
            }
            this.power += released;
            this.notifyPowerChanged(world);
            return;
        }
        this.aresDrains.set(object, effective);
        const delta = effective - previous;
        if (delta === 0) {
            return;
        }
        // A drain takes power away from the house and a negative drain gives
        // power back.
        this.power -= delta;
        this.notifyPowerChanged(world);
    }

    /**
     * Reconciles positive power output with the current EMP counters. Ares
     * keeps power drain intact while an EMP-disabled power producer contributes
     * no output, so this is intentionally separate from updateFrom's spawn,
     * health and ownership events.
     */
    refreshEmpState(world: any): void {
        let upgradeOutput=0, upgradeDrain=0;
        for (const host of this.player?.buildings ?? []) {
            if (!host.isSpawned || host.isDestroyed || host.isDisposed || host.warpedOutTrait?.isActive?.()) continue;
            const extra=host.aresUpgradeTrait?.getPowerTotals();
            if (!extra) continue;
            upgradeOutput += this.getEffectivePowerOutput(host,this.computePowerOutput(host,extra.output,0));
            upgradeDrain += extra.drain;
        }
        const modifiers = collectPowerPlantModifiers(this.player, world);
        const effectivePower = [...this.powerByObject.entries()]
            .reduce((total, [object, nominal]) => total + this.getEffectivePowerOutput(object, enhancedOutput(object, nominal, modifiers)), 0) + upgradeOutput;
        // Auxiliary positive Battery output is not a physical generator and
        // must survive the per-frame EMP/enhancer recomputation, once only.
        const batteryOutput = this.activeAresBatteries ? this.ownedBatteries()
            .filter(weapon => weapon.aresBatteryActive)
            .reduce((sum, weapon) => {
                const power = weapon.rules.ares.batteryPower;
                return sum + (Number.isFinite(power) && power > 0 ? Math.trunc(power) : 0);
            }, 0) : 0;
        if (effectivePower + batteryOutput === this.power && upgradeDrain === this.upgradeDrain) return;
        this.power = effectivePower + batteryOutput;
        this.drain += upgradeDrain - this.upgradeDrain;
        this.upgradeDrain = upgradeDrain;
        this.notifyPowerChanged(world);
    }
    private computeObjectPowerOutput(object: any): number {
        // The reactor's energy occupants add their full bonus on top of the
        // health-scaled base generator, not subject to that health scaling.
        const occupantBonus = (object.rules.occupantsPowerBonus && object.garrisonTrait?.units.length)
            ? object.rules.occupantsPowerBonus * object.garrisonTrait.units.length
            : 0;
        return this.computePowerOutput(object, object.rules.power, occupantBonus);
    }
    private computePowerOutput(object: any, power: number, occupantBonus: number): number {
        return Math.ceil((power * object.healthTrait.health) / 100) + occupantBonus;
    }
    private ownedBatteries(): any[] {
        return (this.player?.superWeaponsTrait?.getAll?.() ?? [])
            .filter((weapon: any) => weapon.rules?.ares?.extensionType === "Battery");
    }
    private getEffectivePowerOutput(object: any, nominalPower: number): number {
        return object.empTrait?.isUnderEMP?.() ? 0 : nominalPower;
    }
    private notifyPowerChanged(world?: any): void {
        this.updateLevel(world);
        if (!world) return;
        world.traits.filter(NotifyPower).forEach((trait: any) => {
            trait[NotifyPower.onPowerChange](this.player, world);
        });
        world.events.dispatch(new PowerChangeEvent(this.player, this.power, this.drain));
    }
    private updateLevel(world?: any) {
        const oldLevel = this.level;
        this.level = this.power >= this.drain && !this.blackoutFrames
            ? PowerLevel.Normal
            : PowerLevel.Low;
        if (!world) return;
        if (this.level !== oldLevel) {
            if (oldLevel === PowerLevel.Normal && this.level === PowerLevel.Low) {
                world.traits.filter(NotifyPower).forEach((trait: any) => {
                    trait[NotifyPower.onPowerLow](this.player, world);
                });
                world.events.dispatch(new PowerLowEvent(this.player));
            }
            if (oldLevel === PowerLevel.Low && this.level === PowerLevel.Normal) {
                world.traits.filter(NotifyPower).forEach((trait: any) => {
                    trait[NotifyPower.onPowerRestore](this.player, world);
                });
                world.events.dispatch(new PowerRestoreEvent(this.player));
            }
        }
    }
    captureState(): Record<string, unknown> {
        const activeBatteryNames = this.activeAresBatteries ? this.ownedBatteries()
            .filter(weapon => weapon.aresBatteryActive).map(weapon => weapon.name).sort() : [];
        return {
            version: 1,
            power: this.power,
            drain: this.drain,
            level: this.level,
            blackoutFrames: this.blackoutFrames,
            auxiliaryPower: this.auxiliaryPower,
            ...(this.upgradeDrain ? {upgradeDrain:this.upgradeDrain} : {}),
            activeAresBatteries: this.activeAresBatteries,
            // Restore the per-weapon contribution latches before extension
            // timer restoration, without applying the same power twice.
            ...(activeBatteryNames.length && activeBatteryNames.length === this.activeAresBatteries ?
                { activeBatteryNames } : {}),
            batteryKeepOnline: Object.fromEntries([...this.batteryKeepOnline.entries()].sort(([a], [b]) => a.localeCompare(b))),
            batteryOverpower: Object.fromEntries([...this.batteryOverpower.entries()].sort(([a], [b]) => a.localeCompare(b))),
            aresDrains: Object.fromEntries([...this.aresDrains.entries()]
                .map(([object, amount]) => [String(object.id), amount])
                .sort(([a], [b]) => Number(a) - Number(b))),
        };
    }
    restoreState(state: unknown, context: { resolveObjectById?: (id: number) => any } = {}): void {
        if (!state || typeof state !== "object" || (state as any).version !== 1 ||
            !Number.isFinite((state as any).power) || !Number.isFinite((state as any).drain) ||
            !Number.isSafeInteger((state as any).blackoutFrames) || (state as any).blackoutFrames < 0 ||
            !Number.isSafeInteger((state as any).activeAresBatteries) || (state as any).activeAresBatteries < 0) {
            throw new Error("Invalid power state");
        }
        const upgradeDrain=(state as any).upgradeDrain ?? 0;
        if (!Number.isFinite(upgradeDrain) || upgradeDrain < 0) throw Error("Invalid upgrade power drain state");
        const names: unknown = (state as any).activeBatteryNames;
        const batteries = this.ownedBatteries();
        if (names !== undefined && (!Array.isArray(names) || names.length !== (state as any).activeAresBatteries ||
            new Set(names).size !== names.length || names.some(name => typeof name !== "string" ||
                !batteries.some(weapon => weapon.name === name)))) {
            throw new Error("Invalid active Battery source names");
        }
        this.power = (state as any).power;
        this.drain = (state as any).drain;
        this.upgradeDrain=upgradeDrain;
        this.level = (state as any).level;
        this.blackoutFrames = (state as any).blackoutFrames;
        this.auxiliaryPower = Number((state as any).auxiliaryPower ?? 0);
        this.activeAresBatteries = (state as any).activeAresBatteries;
        if (Array.isArray(names) || !this.activeAresBatteries) {
            const active = new Set(Array.isArray(names) ? names : []);
            for (const weapon of batteries) weapon.aresBatteryActive = active.has(weapon.name);
        }
        this.batteryKeepOnline.clear();
        this.batteryOverpower.clear();
        for (const [key, value] of Object.entries((state as any).batteryKeepOnline ?? {})) {
            if (!Number.isSafeInteger(value) || (value as number) < 0) throw new Error("Invalid battery keep-online state");
            this.batteryKeepOnline.set(key, value as number);
        }
        for (const [key, value] of Object.entries((state as any).batteryOverpower ?? {})) {
            if (!Number.isSafeInteger(value) || (value as number) < 0) throw new Error("Invalid battery overpower state");
            this.batteryOverpower.set(key, value as number);
        }
        this.aresDrains.clear();
        this.aresDrainsById.clear();
        for (const [key, value] of Object.entries((state as any).aresDrains ?? {})) {
            if (!Number.isFinite(value)) throw new Error("Invalid Ares drain state");
            // The objects themselves are restored by the world snapshot, so
            // the entry is keyed by the object's id until the object is back.
            this.aresDrainsById.set(Number(key), value as number);
        }
        // The objects are back now, so the entries are keyed by the object
        // again and the house's hash matches the one that was saved.
        for (const [id, amount] of [...this.aresDrainsById.entries()]) {
            const object = context.resolveObjectById?.(id);
            if (object) {
                this.aresDrains.set(object, amount);
                this.aresDrainsById.delete(id);
            }
        }
    }
    getHash(): number {
        const values: (string | number)[] = [
            "power",
            this.power,
            this.drain,
            this.blackoutFrames,
            "ares-battery",
            this.auxiliaryPower,
            this.activeAresBatteries,
        ];
        if (this.upgradeDrain) values.push("upgrade-drain",this.upgradeDrain);
        for (const [name, count] of [...this.batteryKeepOnline.entries()].sort(([a], [b]) => a.localeCompare(b))) {
            values.push("keep", name, count);
        }
        for (const [name, count] of [...this.batteryOverpower.entries()].sort(([a], [b]) => a.localeCompare(b))) {
            values.push("overpower", name, count);
        }
        // The Ares drains are part of the house's power, so two clients that
        // disagree about them are not in the same game.
        for (const [object, amount] of [...this.aresDrains.entries()]
            .sort(([a], [b]) => (a?.id ?? 0) - (b?.id ?? 0))) {
            values.push("ares-drain", object?.id ?? -1, amount);
        }
        return fnv32aStrings(values);
    }
    debugGetState() {
        return {
            power: this.power,
            drain: this.drain,
            auxiliaryPower: this.auxiliaryPower,
            activeAresBatteries: this.activeAresBatteries,
            batteryKeepOnline: Object.fromEntries(this.batteryKeepOnline),
            batteryOverpower: Object.fromEntries(this.batteryOverpower),
        };
    }
    dispose() {
        this.player = undefined;
        this.powerByObject.clear();
        this.upgradeDrain=0;
        this.batteryKeepOnline.clear();
        this.batteryOverpower.clear();
        this.auxiliaryPower = 0;
        this.activeAresBatteries = 0;
    }

    private addBatteryTypes(target: Map<string, number>, types: readonly string[] | undefined): void {
        for (const type of types ?? []) {
            if (typeof type !== "string" || !type.trim()) continue;
            const key = type.trim().toLocaleLowerCase("en-US");
            target.set(key, (target.get(key) ?? 0) + 1);
        }
    }

    private removeBatteryTypes(target: Map<string, number>, types: readonly string[] | undefined): void {
        for (const type of types ?? []) {
            if (typeof type !== "string" || !type.trim()) continue;
            const key = type.trim().toLocaleLowerCase("en-US");
            const count = target.get(key) ?? 0;
            if (count <= 1) target.delete(key);
            else target.set(key, count - 1);
        }
    }

    private hasBatteryBuildingType(target: Map<string, number>, building: any): boolean {
        if (!target.size) return false;
        return aresBatteryMatchesBuildingType(building, target.keys());
    }
}
