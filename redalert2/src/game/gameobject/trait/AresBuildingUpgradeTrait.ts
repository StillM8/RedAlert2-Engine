import { getInstalledUpgradeSuperWeaponTraits } from "@/game/gameobject/trait/SuperWeaponTrait";
import { NotifySpawn } from "@/game/gameobject/trait/interface/NotifySpawn";
import { NotifyUnspawn } from "@/game/gameobject/trait/interface/NotifyUnspawn";
import { NotifyOwnerChange } from "@/game/gameobject/trait/interface/NotifyOwnerChange";
import { ObjectType } from "@/engine/type/ObjectType";
import { BuildStatus } from "@/game/gameobject/Building";
import { fnv32aStrings } from "@/util/math";

export function buildingUpgradeCapacity(rules: any): number {
    const count = rules?.upgradeSlots;
    return Number.isSafeInteger(count) && count > 0 && count <= 3 ? count : 0;
}
export function isBuildingUpgrade(rules: any): boolean {
    return rules?.type === ObjectType.Building && !!rules.powersUpBuilding;
}
export function isSupportedBuildingUpgrade(rules: any): boolean {
    // This slice covers single-slot incremental attachments. Larger levels
    // have different native art/slot behavior; never place them standalone.
    return isBuildingUpgrade(rules) && [-1,1].includes(rules.powersUpToLevel);
}
const norm = (name: string) => name.trim().toLowerCase();
function interval(rules: any): number {
    const n = Math.trunc(rules.produceCashDelay);
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
}
function amount(value: number): number {
    return Number.isFinite(value) ? Math.trunc(value) : 0;
}

interface Slot {
    rules: any;
    paidPrice: number;
    cashRemaining: number;
}
interface UpgradeState {
    version: 1;
    slots: {name:string; paidPrice:number; cashRemaining:number}[];
}

/** Native Ares/YR building upgrades live in the original building's slots.
 * An installed upgrade has no world footprint or independent owner. */
export class AresBuildingUpgradeTrait {
    readonly deterministicStateKey = "ares-building-upgrades";
    private slots: Slot[] = [];
    constructor(private readonly host: any, private readonly capacity: number) {}

    private matches(rules: any): boolean {
        return isSupportedBuildingUpgrade(rules) && norm(rules.powersUpBuilding) === norm(this.host.name);
    }
    canInstall(rules: any): boolean {
        return this.matches(rules) && this.slots.length < this.capacity &&
            this.host.isSpawned && !this.host.isDestroyed && !this.host.isDisposed &&
            this.host.buildStatus === BuildStatus.Ready && !this.host.warpedOutTrait?.isActive?.();
    }
    install(rules: any, paidPrice: number): boolean {
        if (!this.canInstall(rules) || !Number.isSafeInteger(paidPrice) || paidPrice < 0) return false;
        this.slots.push({rules,paidPrice,cashRemaining:interval(rules)});
        return true;
    }
    grantSuperWeapons(world: any): void {
        for (const trait of getInstalledUpgradeSuperWeaponTraits(this.host)) {
            trait.addSuperWeaponToPlayerIfNeeded(this.host.owner, world);
        }
    }
    [NotifySpawn.onSpawn](_host: any, world: any): void {
        this.grantSuperWeapons(world);
    }
    [NotifyUnspawn.onUnspawn](host: any, world: any): void {
        for (const trait of getInstalledUpgradeSuperWeaponTraits(host)) {
            trait.removeSuperWeaponFromPlayerIfNeeded(host.owner, world);
        }
    }
    [NotifyOwnerChange.onChange](host: any, oldOwner: any, world: any): void {
        for (const trait of getInstalledUpgradeSuperWeaponTraits(host)) {
            trait.removeSuperWeaponFromPlayerIfNeeded(oldOwner, world);
        }
        this.grantSuperWeapons(world);
    }
    getInstalledNames(): string[] {
        return this.slots.map(slot => slot.rules.name);
    }
    getInstalledRules(): any[] { return this.slots.map(slot => slot.rules); }
    getPowerTotals(): { output: number; drain: number } {
        let output=0,drain=0;
        for (const slot of this.slots) {
            const value=amount(slot.rules.power);
            if (value > 0) output+=value; else drain-=value;
        }
        return {output,drain};
    }
    /** Native ownership changes restart each upgrade's independent timer. */
    resetIncome(): number {
        let startup=0;
        for (const slot of this.slots) {
            slot.cashRemaining=interval(slot.rules);
            startup+=amount(slot.rules.produceCashStartup);
        }
        return startup;
    }
    /** Called once per host tick, including offline intervals. */
    takeDueIncome(): number {
        let total=0;
        for (const slot of this.slots) {
            const ticks=interval(slot.rules);
            if (!ticks) continue;
            if (slot.cashRemaining <= 0) {
                slot.cashRemaining=ticks;
            } else if (--slot.cashRemaining === 0) {
                total+=amount(slot.rules.produceCashAmount);
                slot.cashRemaining=ticks;
            }
        }
        return total;
    }
    captureState(): UpgradeState {
        return {version:1,slots:this.slots.map(s=>({name:s.rules.name,paidPrice:s.paidPrice,cashRemaining:s.cashRemaining}))};
    }
    restoreState(state: unknown, context: { resolveRules?(name:string,type:number):any } = {}): void {
        const value=state as UpgradeState;
        if (value?.version !== 1 || !Array.isArray(value.slots) || value.slots.length>this.capacity) {
            throw Error("Invalid building upgrade slots");
        }
        const slots=value.slots.map(slot=>{
            if (!slot || typeof slot.name !== "string" || !Number.isSafeInteger(slot.paidPrice) || slot.paidPrice<0 ||
                !Number.isSafeInteger(slot.cashRemaining) || slot.cashRemaining<0) throw Error("Invalid building upgrade entry");
            const rules=context.resolveRules?.(slot.name,ObjectType.Building);
            if (!rules || !this.matches(rules) || norm(rules.name)!==norm(slot.name) || slot.cashRemaining>interval(rules)) {
                throw Error("Unresolved or invalid installed building upgrade");
            }
            return {rules,paidPrice:slot.paidPrice,cashRemaining:slot.cashRemaining};
        });
        this.slots=slots;
    }
    getHash(): number {
        return fnv32aStrings([this.deterministicStateKey,...this.slots.flatMap(slot=>
            [slot.rules.name,slot.paidPrice,slot.cashRemaining])]);
    }
}
