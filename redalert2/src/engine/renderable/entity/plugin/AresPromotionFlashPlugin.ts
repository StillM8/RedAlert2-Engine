import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import {
    advanceAresPromotionFlash,
    isAresPromotionFlashActive,
    startAresPromotionFlash,
    type AresPromotionFlashState,
} from "@/extensions/ares/AresPromotionFlashRuntime";
import { resolveAresPromotionFlourish } from "@/extensions/ares/AresPromotionFlourish";

/**
 * Bridges deterministic promotion flash timing to whichever renderer is active.
 *
 * Antares flashes the promoted unit for `Promote.VeteranFlash`/
 * `Promote.EliteFlash` frames, falling back to the `[AudioVisual]`
 * `VeteranFlashTimer`/`EliteFlashTimer`. The rules live in the shared
 * `AresPromotionFlourish` module, so the renderer and the audio path decide
 * the same flourish.
 */
export class AresPromotionFlashPlugin {
    private renderableManager?: any;
    private lastLevel: VeteranLevel = VeteranLevel.None;
    private state: AresPromotionFlashState = { level: VeteranLevel.None, ticksRemaining: 0 };
    constructor(private readonly gameObject: any, private readonly audioVisualRules?: any) {}
    onCreate(renderableManager: any): void { this.renderableManager = renderableManager; }
    update(): void {
        const level = this.gameObject.veteranTrait?.veteranLevel ?? VeteranLevel.None;
        if (level > this.lastLevel) {
            const promotion = this.gameObject.veteranTrait?.getPromotionPresentation?.();
            // Ares promotes the passengers of a transport without the
            // flourish: they change rank, but they do not flash.
            const mayFlash = promotion?.flash !== false;
            const flourish = resolveAresPromotionFlourish(level, {
                veteranFlash: this.gameObject.rules?.promoteVeteranFlash,
                eliteFlash: this.gameObject.rules?.promoteEliteFlash,
                veteranFlashTimer: this.audioVisualRules?.veteranFlashTimer,
                eliteFlashTimer: this.audioVisualRules?.eliteFlashTimer,
            }, { flash: mayFlash });
            this.state = startAresPromotionFlash(this.state, level, {
                veteranFlash: flourish.flashFrames,
                eliteFlash: flourish.flashFrames,
            });
            this.gameObject.aresPromotionFlashState = this.state;
            if (flourish.flash) {
                this.renderableManager?.flashPromotion?.(this.gameObject, this.state.ticksRemaining, level);
            }
        }
        if (isAresPromotionFlashActive(this.state)) {
            this.renderableManager?.flashPromotion?.(this.gameObject, this.state.ticksRemaining, this.state.level);
        }
        this.lastLevel = level;
        this.state = advanceAresPromotionFlash(this.state);
        this.gameObject.aresPromotionFlashState = this.state;
    }
    isActive(): boolean { return isAresPromotionFlashActive(this.state); }
    onRemove(): void { this.renderableManager = undefined; }
    dispose(): void {}
}
