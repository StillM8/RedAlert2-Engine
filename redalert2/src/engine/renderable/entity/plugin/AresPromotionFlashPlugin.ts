import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import {
    advanceAresPromotionFlash,
    isAresPromotionFlashActive,
    startAresPromotionFlash,
    type AresPromotionFlashState,
} from "@/extensions/ares/AresPromotionFlashRuntime";

/** Bridges deterministic promotion flash timing to whichever renderer is active. */
export class AresPromotionFlashPlugin {
    private renderableManager?: any;
    private lastLevel: VeteranLevel = VeteranLevel.None;
    private state: AresPromotionFlashState = { level: VeteranLevel.None, ticksRemaining: 0 };
    constructor(private readonly gameObject: any, private readonly audioVisualRules?: any) {}
    onCreate(renderableManager: any): void { this.renderableManager = renderableManager; }
    update(): void {
        const level = this.gameObject.veteranTrait?.veteranLevel ?? VeteranLevel.None;
        if (level > this.lastLevel) {
            this.state = startAresPromotionFlash(this.state, level, {
                veteranFlash: this.gameObject.rules?.promoteVeteranFlash,
                eliteFlash: this.gameObject.rules?.promoteEliteFlash,
                veteranFlashTimer: this.audioVisualRules?.veteranFlashTimer,
                eliteFlashTimer: this.audioVisualRules?.eliteFlashTimer,
            });
            this.gameObject.aresPromotionFlashState = this.state;
            this.renderableManager?.flashPromotion?.(this.gameObject, this.state.ticksRemaining, level);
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
