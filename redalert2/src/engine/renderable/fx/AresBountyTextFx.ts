import { DebugLabel } from "@/engine/renderable/entity/unit/DebugLabel";
import { Coords } from "@/game/Coords";
import {
    ARES_BOUNTY_TEXT_HOLD_FRAMES,
    ARES_BOUNTY_TEXT_RISE_PER_FRAME,
    resolveAresBountyTextPresentation,
    type AresBountyTextOptions,
} from "@/extensions/ares/AresBountyPresentation";
import * as THREE from "three";

interface Container {
    remove(item: AresBountyTextFx): void;
}

interface GameSpeed {
    value: number;
}

/**
 * The shared world text used by Ares credit displays.
 *
 * Ares uses a signed amount with green positive and red negative text; the
 * text holds still above the affected object for a moment, then rises a pixel
 * a frame until it fades away. The anchor sits a fixed distance above a unit
 * and above the roof of a building.
 */
export class AresBountyTextFx {
    private readonly position: THREE.Vector3;
    private readonly startHeight: number;
    private readonly text: string;
    private readonly color: string;
    private readonly camera: THREE.Camera;
    private readonly gameSpeed: GameSpeed;
    private readonly holdFrames: number;
    private readonly totalFrames: number;
    private container?: Container;
    private label?: DebugLabel;
    private firstUpdateMillis?: number;
    private removed = false;

    constructor(position: THREE.Vector3, amount: number, camera: THREE.Camera, gameSpeed: GameSpeed) {
        this.position = position.clone();
        const presentation = resolveAresBountyTextPresentation({ amount });
        // Antares measures the offset in leptons of Z; one tile height in the
        // engine is 128 of those leptons.
        this.startHeight = Coords.tileHeightToWorld(presentation.heightLeptons / 128);
        this.text = presentation.text;
        this.color = presentation.color;
        this.holdFrames = presentation.holdFrames;
        this.totalFrames = presentation.frames;
        this.camera = camera;
        this.gameSpeed = gameSpeed;
    }

    /**
     * Build the string for a bounty over a victim that has a shape.
     *
     * A building's string sits above its roof, a unit's above the unit, and
     * a string that the player could not see anyway is not drawn at all.
     */
    static createForVictim(
        position: THREE.Vector3,
        options: AresBountyTextOptions,
        camera: THREE.Camera,
        gameSpeed: GameSpeed,
    ): AresBountyTextFx | undefined {
        const presentation = resolveAresBountyTextPresentation(options);
        if (!presentation.visible) {
            return undefined;
        }
        const fx = new AresBountyTextFx(position, options.amount, camera, gameSpeed);
        return fx;
    }

    setContainer(container: Container): void {
        this.container = container;
    }

    create3DObject(): void {
        if (this.label) {
            return;
        }
        this.label = new DebugLabel(this.text, this.color, this.camera);
        this.label.create3DObject();
        const object = this.label.get3DObject();
        if (!object) {
            return;
        }
        object.renderOrder = 999999;
        object.position.copy(this.position);
        object.position.y += this.startHeight;
        object.updateMatrix();
    }

    get3DObject(): THREE.Object3D | undefined {
        return this.label?.get3DObject();
    }

    update(timeMillis: number): void {
        if (this.firstUpdateMillis === undefined) {
            this.firstUpdateMillis = timeMillis;
        }
        const speed = Math.max(0.01, this.gameSpeed.value || 1);
        // Antares counts the string's life in logic frames at 15 per second.
        const durationMillis = (this.totalFrames / 15) * 1000 / speed;
        const elapsed = timeMillis - this.firstUpdateMillis;
        const progress = Math.min(1, Math.max(0, elapsed / durationMillis));
        const object = this.label?.get3DObject();
        if (object) {
            // The string holds still for the first frames and then rises a
            // pixel a frame, exactly like Antares' flying strings.
            const elapsedFrames = (elapsed / 1000) * speed * 15;
            const riseFrames = Math.max(0, elapsedFrames - this.holdFrames);
            const rise = Coords.screenDistanceToWorld(0, riseFrames * ARES_BOUNTY_TEXT_RISE_PER_FRAME).y;
            object.position.y = this.position.y + this.startHeight + rise;
            object.updateMatrix();
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            materials.forEach((material: THREE.Material | undefined) => {
                if (material) {
                    material.transparent = true;
                    material.opacity = 1 - progress;
                }
            });
        }
        if (progress >= 1 && !this.removed) {
            this.removed = true;
            this.container?.remove(this);
            this.dispose();
        }
    }

    dispose(): void {
        this.label?.dispose();
    }
}
