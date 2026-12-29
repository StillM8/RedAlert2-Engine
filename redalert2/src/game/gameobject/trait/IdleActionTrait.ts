import { fnv32aStrings } from "@/util/math";
import { NotifyTick } from './interface/NotifyTick';
import { ScatterTask } from '../task/ScatterTask';
import { GameSpeed } from '@/game/GameSpeed';
import { GameObject } from '@/game/gameobject/GameObject';
import { World } from '@/game/World';
interface IdleActionState {
    version: 1;
    cooldownTicks: number | null;
    idle: boolean;
    actionDueThisTick: boolean;
}

export class IdleActionTrait {
    readonly deterministicStateKey = "IdleActionTrait";
    private cooldownTicks: number = Number.POSITIVE_INFINITY;
    private _actionDueThisTick: boolean = false;
    private idle: boolean = false;
    [NotifyTick.onTick](gameObject: GameObject, world: World): void {
        this._actionDueThisTick = false;
        const isIdle = !gameObject.unitOrderTrait.hasTasks();
        if (isIdle && !this.idle) {
            this.resetCooldown(world, gameObject);
        }
        else if (isIdle) {
            if (this.cooldownTicks === 0) {
                this.doIdleAction(gameObject, world);
                this.resetCooldown(world, gameObject);
            }
            else {
                this.cooldownTicks--;
            }
        }
        else {
            this.cooldownTicks = Number.POSITIVE_INFINITY;
        }
        this.idle = isIdle;
    }
    /**
     * The trait's contribution to the lockstep fingerprint.
     *
     * the idle cooldown decides when the unit may act again, so two clients that disagree about it act at different times.
     */
    getHash(): number {
        return fnv32aStrings([
            "IdleActionTrait",
            this.cooldownTicks === Number.POSITIVE_INFINITY ? -1 : this.cooldownTicks,
            this.idle ? 1 : 0,
        ]);
    }
    /** Infinity means no active countdown. Carry an explicit JSON-safe
     * sentinel rather than trusting accidental Infinity-to-null conversion. */
    captureState(): IdleActionState {
        return {
            version: 1,
            idle: this.idle,
            cooldownTicks: this.cooldownTicks === Number.POSITIVE_INFINITY ? null : this.cooldownTicks,
            actionDueThisTick: this._actionDueThisTick,
        };
    }
    restoreState(state: unknown): void {
        if (!state || typeof state !== "object" || Array.isArray(state)) {
            throw new Error("Invalid infantry idle action state");
        }
        const s = state as Partial<IdleActionState>;
        if (s.version !== 1 || typeof s.idle !== "boolean" ||
            typeof s.actionDueThisTick !== "boolean" ||
            (s.idle
                ? !Number.isSafeInteger(s.cooldownTicks) || (s.cooldownTicks as number) < 0
                : s.cooldownTicks !== null)) {
            throw new Error("Invalid infantry idle action phase");
        }
        // Validate first. Loading is not an idle transition: don't consume RNG,
        // reroll, emit the action again, or enqueue a new scatter order here.
        this.cooldownTicks = s.cooldownTicks ?? Number.POSITIVE_INFINITY;
        this.idle = s.idle;
        this._actionDueThisTick = s.actionDueThisTick;
    }
    doIdleAction(gameObject: GameObject, world: World): void {
        if (gameObject.isInfantry()) {
            if (gameObject.rules.fraidycat) {
                if (world.generateRandom() > 0.5) {
                    gameObject.unitOrderTrait.addTask(new ScatterTask(world, undefined, { noSlopes: true }));
                    return;
                }
            }
            this._actionDueThisTick = true;
            if (gameObject.rules.isCow && world.generateRandom() > 0.5) {
                gameObject.unitOrderTrait.addTask(new ScatterTask(world, undefined, { noSlopes: true }));
            }
        }
    }
    actionDueThisTick(): boolean {
        return this._actionDueThisTick;
    }
    private resetCooldown(world: World, gameObject?: GameObject): void {
        const authoredFrequency = world.rules.audioVisual.idleActionFrequency;
        const baseFrequency = gameObject?.rules.isCow
            ? Math.min(authoredFrequency, 1)
            : authoredFrequency;
        const randomOffset = world.generateRandom() * baseFrequency * 0.5;
        const frequency = Math.max(0, baseFrequency - randomOffset);
        this.cooldownTicks = Math.floor(frequency * GameSpeed.BASE_TICKS_PER_SECOND);
    }
}
