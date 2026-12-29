import { NotifyTick } from './interface/NotifyTick';
import { NotifyUnspawn } from './interface/NotifyUnspawn';

// The beam (ROF 20) refreshes the hold long before it lapses; once it stops,
// the victim drops after a beat and takes falling damage.
const HOLD_TICKS = 40;
const DROP_DAMAGE_FRACTION = 0.15;

/**
 * Magnetron suspension (IsLocomotor warheads): while the beam holds, the
 * vehicle can neither move nor fight; when the beam ends, it is dropped for
 * a chunk of falling damage.
 */
export class MagnetizedTrait {
    readonly deterministicStateKey: string = "MagnetizedTrait";
    private holdTicks = 0;
    private active = false;
    private gameObject: any;
    private game: any;
    private lifter: any;

    refresh(gameObject: any, game: any, lifter: any): void {
        this.gameObject = gameObject;
        this.holdTicks = HOLD_TICKS;
        this.game = game;
        this.lifter = lifter;
        if (!this.active) {
            this.active = true;
            gameObject.moveTrait?.setDisabled(true);
            gameObject.attackTrait?.setDisabled(true);
        }
    }

    captureState(): Record<string, unknown> {
        return {
            version: 1,
            active: this.active,
            holdTicks: this.holdTicks,
            lifterId: this.lifter?.id ?? null,
        };
    }
    restoreState(state: any, context: { resolveObjectById?: (id: number) => any; strict?: boolean; game?: any; gameObject?: any } = {}): void {
        if (!state || state.version !== 1 || typeof state.active !== "boolean" ||
            !Number.isSafeInteger(state.holdTicks) || state.holdTicks < 0) {
            throw new Error("Invalid magnetized state");
        }
        this.active = state.active;
        this.gameObject = context.gameObject;
        this.game = context.game;
        this.holdTicks = state.holdTicks;
        this.lifter = state.lifterId === null ? undefined : context.resolveObjectById?.(state.lifterId);
        if (state.lifterId !== null && !this.lifter && context.strict) {
            throw new Error("Cannot restore magnetized lifter: unresolved");
        }
        if (state.active) {
            this.gameObject.moveTrait?.setDisabled(true);
            this.gameObject.attackTrait?.setDisabled(true);
        }
    }
    isActive(): boolean {
        return this.active;
    }
    /** Live relationship for presentation; not a new suspension state. */
    getLifter(): any | undefined {
        return this.active ? this.lifter : undefined;
    }

    /** #169 B74: the accepted Stop order can end this exact live hold.
     * Keep the existing damage and movement/attack resumption behavior. */
    releaseFromNpatchStop(gameObject: any, lifter: any, game: any): void {
        if (game?.rules?.npatchEdition !== "extended-169" || !this.active ||
            this.lifter !== lifter || this.gameObject !== gameObject || this.game !== game) return;
        this.holdTicks = 0;
        this.release(gameObject, true);
    }

    [NotifyTick.onTick](gameObject: any): void {
        if (!this.active) {
            return;
        }
        if (--this.holdTicks <= 0) {
            this.release(gameObject, true);
        }
    }

    [NotifyUnspawn.onUnspawn](gameObject: any): void {
        this.release(gameObject, false);
    }

    private release(gameObject: any, applyDropDamage: boolean): void {
        if (!this.active) {
            return;
        }
        this.active = false;
        // Don't wake a robot tank that is shut down (no control center).
        if (!gameObject.robotControlTrait?.isOffline() &&
            !gameObject.operatorTrait?.isOffline()) {
            gameObject.moveTrait?.setDisabled(false);
            gameObject.attackTrait?.setDisabled(false);
        }
        if (applyDropDamage && this.game && !gameObject.isDestroyed) {
            const damage = Math.floor((gameObject.rules.strength ?? 0) * DROP_DAMAGE_FRACTION);
            if (damage > 0) {
                gameObject.healthTrait?.inflictDamage(damage, this.lifter ?? gameObject, this.game);
            }
        }
        this.game = undefined;
        this.lifter = undefined;
    }

    dispose(): void {
        this.game = undefined;
        this.lifter = undefined;
    }
}
