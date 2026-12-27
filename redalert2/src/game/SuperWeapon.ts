import { SuperWeaponReadyEvent } from './event/SuperWeaponReadyEvent';
import { AresSuperWeaponDeactivateEvent } from './event/AresSuperWeaponDeactivateEvent';
import { GameSpeed } from './GameSpeed';
import {
    isAresChargeDrainMoneyDue,
    normalizeAresChargeToDrainRatio,
    startAresChargeDrain,
    stopAresChargeDrain,
} from '@/extensions/ares/AresSuperWeaponChargeDrain';
import {
    applyAresSuperWeaponMoney,
    canAresSuperWeaponTransactMoney,
} from '@/extensions/ares/AresSuperWeaponMoney';
import { setAresFirestormActive } from '@/extensions/ares/AresFirestorm';
import { setAresBatteryActiveForWeapon } from '@/extensions/ares/AresBattery';
import { fnv32aStrings } from '@/util/math';
import {
    restoreAresSuperWeaponExtensionState,
    serializeAresSuperWeaponExtensionState,
    type AresSuperWeaponStateTarget,
    type AresSuperWeaponExtensionState,
} from '@/extensions/ares/AresSuperWeaponState';
export enum SuperWeaponStatus {
    Charging = 0,
    Paused = 1,
    Ready = 2,
    Draining = 3,
}
export class SuperWeapon {
    public name: string;
    public rules: any;
    public owner: any;
    public oneTimeOnly: boolean;
    private _status = SuperWeaponStatus.Charging;
    // Local targeting continuity only. It is neither serialized nor part of
    // the deterministic game hash. A completed recharge or a fast power
    // restore must not revive an already selected, stale #169 source.
    private readyGeneration = 0;
    get targetingReadinessGeneration(): number { return this.readyGeneration; }
    get status(): SuperWeaponStatus { return this._status; }
    set status(value: SuperWeaponStatus) {
        if (this._status === SuperWeaponStatus.Ready && value !== SuperWeaponStatus.Ready) {
            this.readyGeneration++;
        }
        this._status = value;
    }
    public isGift: boolean;
    public rechargeTicks: number;
    public chargeTicks: number;
    private chargeDrainRatio = 1;
    /** First tick at which a VirtualCharge superweapon became unavailable. */
    private virtualChargeSinceTick?: number;
    /** Active Battery house effects are paired with the charge-drain state. */
    public aresBatteryActive = false;
    constructor(
        name: string,
        rules: any,
        owner: any,
        oneTimeOnly: boolean = false,
        private readonly events?: { dispatch(event: any): void },
    ) {
        this.name = name;
        this.rules = rules;
        this.owner = owner;
        this.oneTimeOnly = oneTimeOnly;
        this.status = SuperWeaponStatus.Charging;
        this.isGift = false;
        this.shotsFired = owner?.superWeaponsTrait?.getAresShotsFired?.(name, owner) ?? 0;
        this.rechargeTicks = rechargeFrameBudget(rules.rechargeTime);
        this.chargeTicks = this.rechargeTicks;
        // Antares grants a newly acquired SW.InitialReady superweapon its
        // first ready state without waiting through RechargeTime.  Re-grant
        // shot-history/persistence is a separate player-state capability;
        // this constructor covers the deterministic initial grant path.
        if (oneTimeOnly || rules.ares?.swInitialReady === true) {
            this.status = SuperWeaponStatus.Ready;
            this.chargeTicks = 0;
        }
    }
    /** Ares SW.Shots history, retained when a temporary grant disappears. */
    public shotsFired: number;
    update(game: any): void {
        if (this.status === SuperWeaponStatus.Draining) {
            this.updateChargeDrain(game);
            return;
        }
        if (this.chargeTicks > 0 && this.status !== SuperWeaponStatus.Paused) {
            this.chargeTicks--;
            if (this.chargeTicks === 0) {
                this.status = SuperWeaponStatus.Ready;
                game.events.dispatch(new SuperWeaponReadyEvent(this));
            }
        }
    }
    pauseTimer(currentTick?: number, world?: any): void {
        if (this.status === SuperWeaponStatus.Draining) {
            this.deactivateChargeDrain(world);
        }
        if (this.rules.ares?.swVirtualCharge === true &&
            currentTick !== undefined &&
            this.virtualChargeSinceTick === undefined) {
            this.virtualChargeSinceTick = currentTick;
        }
        this.status = SuperWeaponStatus.Paused;
    }
    resumeTimer(currentTick?: number): void {
        // Providers recheck availability every tick and on power-ledger updates.
        // A live drain is already running; its countdown is remaining active time,
        // not time left to recharge. Only an actual loss of service may interrupt it.
        if (this.status === SuperWeaponStatus.Draining) return;
        if (this.rules.ares?.swVirtualCharge === true &&
            currentTick !== undefined &&
            this.virtualChargeSinceTick !== undefined) {
            const elapsed = Math.max(0, currentTick - this.virtualChargeSinceTick);
            this.chargeTicks = Math.max(0, this.chargeTicks - elapsed);
            this.virtualChargeSinceTick = undefined;
        }
        this.status = this.chargeTicks > 0 ? SuperWeaponStatus.Charging : SuperWeaponStatus.Ready;
    }
    resetTimer(world?: any): void {
        setAresSuperWeaponActiveForWeapon(this, false, world);
        this.chargeTicks = this.rechargeTicks;
        this.virtualChargeSinceTick = undefined;
        if (this.status === SuperWeaponStatus.Ready) {
            this.status = SuperWeaponStatus.Charging;
        }
    }
    getTimerSeconds(): number {
        return this.chargeTicks / GameSpeed.BASE_TICKS_PER_SECOND;
    }
    getChargeProgress(): number {
        if (this.status === SuperWeaponStatus.Draining) {
            const duration = Math.max(1, this.rechargeTicks * this.chargeDrainRatio);
            return Math.max(0, Math.min(1, 1 - this.chargeTicks / duration));
        }
        return (this.rechargeTicks - this.chargeTicks) / this.rechargeTicks;
    }

    /** Hashes the same mutable fields emitted by the Ares state codec. */
    getHash(): number {
        const state = this.serializeAresState();
        return fnv32aStrings([
            "superweapon-state",
            this.name,
            state.status,
            state.chargeTicks,
            state.shotsFired,
            state.chargeDrainRatio,
            state.virtualChargeSinceTick === undefined ? "none" : "present",
            state.virtualChargeSinceTick ?? -1,
            state.aresBatteryActive ? 1 : 0,
        ]);
    }

    /** Returns the Ares-owned state required by a save, replay, or snapshot host. */
    serializeAresState(): AresSuperWeaponExtensionState {
        return serializeAresSuperWeaponExtensionState({
            status: this.status,
            chargeTicks: this.chargeTicks,
            shotsFired: this.shotsFired,
            chargeDrainRatio: this.chargeDrainRatio,
            virtualChargeSinceTick: this.virtualChargeSinceTick,
            aresBatteryActive: this.aresBatteryActive,
        });
    }

    validateAresState(state: unknown): void {
        restoreAresSuperWeaponExtensionState({
            status: this.status,
            chargeTicks: this.chargeTicks,
            shotsFired: this.shotsFired,
            chargeDrainRatio: this.chargeDrainRatio,
            virtualChargeSinceTick: this.virtualChargeSinceTick,
            aresBatteryActive: this.aresBatteryActive,
        }, state);
    }

    /**
     * Restores only extension-owned state.  Battery/Firestorm house hooks are
     * reconciled after validation so a rejected payload cannot half-apply a
     * power or wall-state transition.
     */
    restoreAresState(state: unknown, world?: any): void {
        const restored: AresSuperWeaponStateTarget = {
            status: this.status,
            chargeTicks: this.chargeTicks,
            shotsFired: this.shotsFired,
            chargeDrainRatio: this.chargeDrainRatio,
            virtualChargeSinceTick: this.virtualChargeSinceTick,
            aresBatteryActive: this.aresBatteryActive,
        };
        restoreAresSuperWeaponExtensionState(restored, state);

        const previousBatteryActive = this.aresBatteryActive;
        this.status = restored.status as SuperWeaponStatus;
        this.chargeTicks = restored.chargeTicks;
        this.shotsFired = restored.shotsFired;
        this.chargeDrainRatio = restored.chargeDrainRatio;
        this.virtualChargeSinceTick = restored.virtualChargeSinceTick;
        this.aresBatteryActive = restored.aresBatteryActive;

        if (this.rules.ares?.extensionType === "Battery") {
            const desiredBatteryActive = restored.aresBatteryActive &&
                restored.status === SuperWeaponStatus.Draining;
            if (previousBatteryActive !== desiredBatteryActive) {
                this.aresBatteryActive = previousBatteryActive;
                setAresBatteryActiveForWeapon(this, desiredBatteryActive, world);
            }
            else {
                this.aresBatteryActive = desiredBatteryActive;
            }
        }
        else if (this.rules.ares?.extensionType === "Firestorm") {
            setAresFirestormActive(this.owner, restored.status === SuperWeaponStatus.Draining);
        }
    }

    isChargeDrainActive(): boolean {
        return this.status === SuperWeaponStatus.Draining;
    }

    startChargeDrain(ratio: number, world?: any): boolean {
        if (this.status !== SuperWeaponStatus.Ready) return false;
        this.chargeDrainRatio = normalizeAresChargeToDrainRatio(ratio);
        const transition = startAresChargeDrain(this.rechargeTicks, this.chargeDrainRatio);
        this.chargeTicks = transition.timerTicks;
        this.status = SuperWeaponStatus.Draining;
        setAresSuperWeaponActiveForWeapon(this, true, world);
        return true;
    }

    deactivateChargeDrain(world?: any): boolean {
        if (this.status !== SuperWeaponStatus.Draining) return false;
        const transition = stopAresChargeDrain(this.rechargeTicks, this.chargeTicks, this.chargeDrainRatio);
        this.chargeTicks = transition.timerTicks;
        this.status = transition.state === "ready"
            ? SuperWeaponStatus.Ready
            : SuperWeaponStatus.Charging;
        setAresSuperWeaponActiveForWeapon(this, false, world);
        this.emitDeactivated(world);
        return true;
    }

    /** Damage feedback used by Ares Firestorm walls. */
    reduceChargeDrain(amount: number): boolean {
        if (this.status !== SuperWeaponStatus.Draining) return false;
        this.chargeTicks = Math.max(0, this.chargeTicks - Math.max(0, Math.floor(amount)));
        return true;
    }

    private updateChargeDrain(world?: any): void {
        if (this.chargeTicks > 0) this.chargeTicks--;
        const amount = this.rules.ares?.moneyDrainAmount;
        const delay = this.rules.ares?.moneyDrainDelay;
        if (this.chargeTicks > 0 && isAresChargeDrainMoneyDue(this.chargeTicks, delay) && amount) {
            if (!canAresSuperWeaponTransactMoney(this.owner.credits, amount) ||
                !applyAresSuperWeaponMoney(this.owner, amount)) {
                // Antares stops the drain when a scheduled transaction cannot
                // be completed; the already-spent charge remains consumed.
                this.deactivateChargeDrain(world);
                return;
            }
        }
        if (this.chargeTicks <= 0) {
            // Automatic expiry shuts the effect down and starts a normal
            // recharge cycle; the shared helper tears down handler-owned
            // effects (Firestorm wall / Battery) exactly like a manual stop.
            this.chargeTicks = this.rechargeTicks;
            this.status = SuperWeaponStatus.Charging;
            setAresSuperWeaponActiveForWeapon(this, false, world);
            this.emitDeactivated(world);
        }
    }

    private emitDeactivated(world?: any): void {
        const events = world?.events ?? this.events;
        events?.dispatch(new AresSuperWeaponDeactivateEvent(this.name, this.rules, this.owner));
    }
}

/** Convert authored game minutes once, at acquisition. The countdown, hashes
 * and save codec require whole simulation frames. Keep a positive duration
 * at least one frame; do not turn a tiny delay into unlimited instant casts.
 */
function rechargeFrameBudget(minutes: number): number {
    // Do not reinterpret zero, negatives or non-finite legacy values as a grant.
    const rawFrames = 60 * minutes * GameSpeed.BASE_TICKS_PER_SECOND;
    if (!(minutes > 0) || !Number.isFinite(minutes)) return rawFrames;
    const frames = Math.min(Number.MAX_SAFE_INTEGER, rawFrames);
    // A decimal intended to land exactly on a frame may be a float just below
    // it. Snap only floating-point noise; ordinary fractions truncate.
    const nearest = Math.round(frames);
    const rounded = Math.abs(frames - nearest) <= Math.min(1e-7, Number.EPSILON * frames)
        ? nearest : Math.floor(frames);
    return Math.max(1, rounded);
}

function setAresSuperWeaponActiveForWeapon(weapon: SuperWeapon, active: boolean, world?: any): void {
    if (weapon.rules.ares?.extensionType === "Firestorm") {
        setAresFirestormActive(weapon.owner, active);
    }
    if (weapon.rules.ares?.extensionType === "Battery") {
        setAresBatteryActiveForWeapon(weapon, active, world);
    }
}
