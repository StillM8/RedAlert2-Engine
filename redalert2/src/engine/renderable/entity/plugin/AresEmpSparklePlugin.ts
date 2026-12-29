import { Coords } from "@/game/Coords";

/**
 * The sparkle animation that plays over a unit while it is under the
 * effects of an EMP.
 *
 * Antares plays the animation the type names in `EMP.Sparkles`, and falls
 * back to the global `EMPulseSparkles` setting when the type names none.
 * The sparkle starts when the unit comes under the effects of an EMP and
 * finishes when they wear off.
 */
export class AresEmpSparklePlugin {
    private readonly gameObject: any;
    private readonly sparkleAnimName: string | undefined;
    private readonly empTrait: any;
    private renderableManager?: any;
    private sparkleAnim?: any;
    private wasUnderEmp = false;

    constructor(gameObject: any, sparkleAnimName: string | undefined) {
        this.gameObject = gameObject;
        this.sparkleAnimName = sparkleAnimName;
        this.empTrait = gameObject.empTrait;
    }

    onCreate(renderableManager: any): void {
        this.renderableManager = renderableManager;
    }

    update(): void {
        if (!this.renderableManager) {
            return;
        }
        if (this.gameObject.isDestroyed || this.gameObject.isCrashing) {
            this.endSparkle();
            return;
        }
        // The EMP counter can already be running during construction or
        // unloading without actual paralysis. The documented sparkle
        // follows the applied deactivation, not that pending counter.
        const isUnderEmp = this.empTrait?.isDeactivated?.() === true;
        if (isUnderEmp === this.wasUnderEmp) {
            return;
        }
        this.wasUnderEmp = isUnderEmp;
        if (isUnderEmp) {
            this.startSparkle();
        }
        else {
            // The sparkle finishes its loop and then goes away, so the unit
            // does not disappear the instant the effects wear off.
            this.endSparkle();
        }
    }

    private startSparkle(): void {
        if (!this.sparkleAnimName) {
            // Neither the type nor the general rules name a sparkle, so the
            // unit shows none, exactly as the retail game does.
            return;
        }
        this.sparkleAnim?.endAnimationLoop();
        this.sparkleAnim = this.renderableManager.createTransientAnim(this.sparkleAnimName, (anim: any) => {
            anim.extraOffset = {
                x: 0,
                y: Coords.ISO_TILE_SIZE / 2,
            };
            anim.setPosition(this.gameObject.position.worldPosition.clone());
            anim.create3DObject();
            // The sparkle loops for as long as the unit is under the effects
            // of an EMP.
            anim.getAnimProps().loopCount = -1;
        });
    }

    private endSparkle(): void {
        this.sparkleAnim?.endAnimationLoop();
        this.sparkleAnim = undefined;
    }

    onRemove(): void {
        this.renderableManager = undefined;
        this.endSparkle();
    }

    dispose(): void { }
}
