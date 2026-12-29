import { NotifyTick } from "./interface/NotifyTick";

/**
 * The retail damage flash.
 *
 * An object that takes damage flashes white for a few frames, so the player
 * sees that the hit landed. The retail game uses seven frames, and Ares lets
 * a warhead name its own `Flash.Duration`, which only ever raises the
 * remaining time.
 *
 * The flash is part of the object's canonical state: two clients that
 * disagree about whether an object is flashing draw different pictures.
 */
export class FlashTrait implements NotifyTick {
    readonly deterministicStateKey: string = "FlashTrait";
    /** The retail flash's length, in frames. */
    public static readonly DEFAULT_DURATION = 7;

    private remainingFrames: number = 0;

    constructor(private readonly gameObject?: any) {}

    /**
     * Flash the object for the given number of frames.
     *
     * The duration only ever raises the remaining time, so a shorter flash
     * that lands later does not shorten a longer one already running.
     */
    flash(durationFrames: number): void {
        if (!Number.isFinite(durationFrames) || durationFrames <= 0) {
            return;
        }
        this.remainingFrames = Math.max(this.remainingFrames, Math.floor(durationFrames));
    }

    /** Whether the object is flashing. */
    isFlashing(): boolean {
        return this.remainingFrames > 0;
    }

    /** The frames the flash has left. */
    getRemainingFrames(): number {
        return this.remainingFrames;
    }

    [NotifyTick.onTick](): void {
        if (this.remainingFrames > 0) {
            this.remainingFrames--;
        }
    }

    getHash(): number {
        let hash = 0x811c9dc5;
        hash ^= this.remainingFrames & 0xff;
        hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
        return hash >>> 0;
    }

    captureState(): { version: 1; remainingFrames: number } {
        return { version: 1, remainingFrames: this.remainingFrames };
    }

    restoreState(state: unknown): void {
        if (!state || typeof state !== "object" || (state as any).version !== 1 ||
            !Number.isSafeInteger((state as any).remainingFrames) || (state as any).remainingFrames < 0) {
            throw new Error("Invalid flash state");
        }
        this.remainingFrames = (state as any).remainingFrames;
    }
}
