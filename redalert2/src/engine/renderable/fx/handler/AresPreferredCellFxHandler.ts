import { AresPreferredCellMarkerFx } from "@/engine/renderable/fx/AresPreferredCellMarkerFx";
import {
    getAresPreferredTargetingCell,
    onAresPreferredTargetingCellChanged,
} from "@/extensions/ares/AresSuperWeaponTargetingCell";
import { CompositeDisposable } from "@/util/disposable/CompositeDisposable";
import * as THREE from "three";

interface Game {
    localPlayer?: any;
}

interface RenderableManager {
    addEffect(effect: any): void;
}

/**
 * Draws the marker that shows where the AI will strike.
 *
 * Ares lets a map set the cell the built-in AI aims its superweapons at.
 * The marker makes that visible: the player sees the area the AI is
 * targeting and can react to it. It is drawn for the local player's own
 * house only, because a preference belongs to one house.
 */
export class AresPreferredCellFxHandler {
    private readonly disposables = new CompositeDisposable();
    private readonly markers = new Map<string, AresPreferredCellMarkerFx>();

    constructor(
        private readonly game: Game,
        private readonly renderableManager: RenderableManager,
        private readonly camera: THREE.Camera,
    ) { }

    private handleCellChanged = (
        player: object,
        kind: "offensive" | "defensive",
        cell: { x: number; y: number } | undefined,
    ): void => {
        // Only the local player's own preference is shown.
        if (!this.game.localPlayer || player !== this.game.localPlayer) {
            return;
        }
        const key = kind;
        const existing = this.markers.get(key);
        if (!cell) {
            existing?.remove();
            this.markers.delete(key);
            return;
        }
        // A change of cell replaces the marker rather than stacking a second
        // one, so only the current preference is ever visible.
        existing?.remove();
        this.markers.delete(key);
        const marker = new AresPreferredCellMarkerFx(
            { rx: cell.x, ry: cell.y },
            kind,
            this.camera,
        );
        this.markers.set(key, marker);
        this.renderableManager.addEffect(marker);
    };

    init(): void {
        this.disposables.add(onAresPreferredTargetingCellChanged(this.handleCellChanged));
        // A preference that was set before the world was opened still has to
        // be shown, so the current one is drawn when the handler starts.
        const localPlayer = this.game.localPlayer;
        if (localPlayer) {
            for (const kind of ["offensive", "defensive"] as const) {
                const cell = getAresPreferredTargetingCell(localPlayer, kind);
                if (cell) {
                    this.handleCellChanged(localPlayer, kind, cell);
                }
            }
        }
    }

    dispose(): void {
        for (const marker of this.markers.values()) {
            marker.remove();
        }
        this.markers.clear();
        this.disposables.dispose();
    }
}
