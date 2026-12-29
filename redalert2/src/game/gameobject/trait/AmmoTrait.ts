import { clamp, fnv32aStrings } from "@/util/math";
import type { TechnoRules } from "@/game/rules/TechnoRules";
import { NotifyTick } from "./interface/NotifyTick";
import type { DeterministicStateOwner } from "./DeterministicStateOwner";

export interface AmmoTraitState {
    readonly ammo: number;
    readonly elapsedReloadTicks?: number;
}

/**
 * Canonical state: current ammo decides whether a weapon may fire this tick.
 * maxAmmo is authored rules and is deliberately not part of the fingerprint.
 */
export class AmmoTrait implements DeterministicStateOwner<AmmoTraitState> {
    readonly deterministicStateKey: string = "AmmoTrait";
    private _ammo: number;
    private maxAmmo: number;
    private elapsedReloadTicks = 0;
    constructor(maxAmmo: number, ammo: number = maxAmmo,
        private readonly selfReload?: TechnoRules["groundAmmoReload"]) {
        this.maxAmmo = maxAmmo;
        this.ammo = ammo;
    }
    get ammo(): number {
        return this._ammo;
    }
    set ammo(value: number) {
        const amount = clamp(value, 0, this.maxAmmo);
        if (amount !== this._ammo) this.elapsedReloadTicks = 0;
        this._ammo = amount;
    }
    isFull(): boolean {
        return this.ammo === this.maxAmmo;
    }
    [NotifyTick.onTick](): void {
        const rule = this.selfReload;
        if (!rule || this.isFull()) return;
        const empty = this._ammo === 0;
        const interval = empty ? rule.emptyFrames : rule.frames;
        const amount = empty ? rule.emptyAmount : rule.amount;
        // Only positive authored frame intervals are qualified here.
        if (interval <= 0 || amount === 0 || (empty && amount < 0)) return;
        if (++this.elapsedReloadTicks >= interval) {
            this.elapsedReloadTicks = 0;
            this.ammo += amount;
        }
    }
    getHash(): number {
        if (this.elapsedReloadTicks) return fnv32aStrings(["AmmoTrait", this._ammo, this.elapsedReloadTicks]);
        return fnv32aStrings(["AmmoTrait", this._ammo]);
    }
    captureState(): AmmoTraitState {
        return this.elapsedReloadTicks ? { ammo: this._ammo, elapsedReloadTicks: this.elapsedReloadTicks } : { ammo: this._ammo };
    }
    restoreState(state: unknown): void {
        if (typeof state !== "object" || state === null || !Number.isSafeInteger((state as AmmoTraitState).ammo)) {
            throw new Error("Invalid AmmoTrait state");
        }
        const elapsed = (state as AmmoTraitState).elapsedReloadTicks;
        if (elapsed !== undefined && (!Number.isSafeInteger(elapsed) || elapsed < 0 ||
            (elapsed > 0 && !this.selfReload))) throw new Error("Invalid AmmoTrait reload timer");
        // Route through the setter so the max clamp invariant holds.
        this.ammo = (state as AmmoTraitState).ammo;
        this.elapsedReloadTicks = elapsed ?? 0;
    }
}
