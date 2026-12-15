import { AresPreferredCellMarkerFx } from "@/engine/renderable/fx/AresPreferredCellMarkerFx";
import {
    getAresPreferredTargetingCell,
    onAresPreferredTargetingCellChanged,
} from "@/extensions/ares/AresSuperWeaponTargetingCell";
import {
    getAresPlannedTarget,
    onAresPlannedTargetChanged,
} from "@/extensions/ares/AresSuperWeaponPlannedTarget";
import { resolveAresAIMarker } from "@/extensions/ares/AresSuperWeaponTargetPresentation";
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
 *
 * The marker shows the cell the AI has actually planned to strike, which is
 * not always the cell the map stored. The plan is what the weapon will land
 * on, so it is the one the player needs to see; the stored cell is the
 * fallback when there is no plan yet.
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
        this.refreshMarker(player, kind);
    };

    private handlePlannedTargetChanged = (
        player: object,
        target: { kind: "offensive" | "defensive"; cell: { x: number; y: number } } | undefined,
    ): void => {
        if (!this.game.localPlayer || player !== this.game.localPlayer) {
            return;
        }
        this.refreshMarker(player, target?.kind ?? "offensive");
    };

    /**
     * Draw the marker for one kind.
     *
     * The planned cell wins over the stored one, because the plan is what
     * the weapon will do.
     */
    private refreshMarker(player: object, kind: "offensive" | "defensive"): void {
        const key = kind;
        const planned = getAresPlannedTarget(player);
        const stored = getAresPreferredTargetingCell(player, kind);
        const marker = resolveAresAIMarker(
            // The kind comes from the preference the marker belongs to, so
            // an offensive and a defensive marker are told apart by their
            // colour even when no weapon profile is at hand.
            { preference: kind, supported: true },
            planned?.kind === kind ? planned.cell : undefined,
            stored,
        );
        const existing = this.markers.get(key);
        if (!marker) {
            existing?.remove();
            this.markers.delete(key);
            return;
        }
        // A change of cell replaces the marker rather than stacking a second
        // one, so only the current preference is ever visible.
        existing?.remove();
        this.markers.delete(key);
        const fx = new AresPreferredCellMarkerFx(
            { rx: marker.cell.x, ry: marker.cell.y },
            marker.kind,
            this.camera,
        );
        this.markers.set(key, fx);
        this.renderableManager.addEffect(fx);
    }

    init(): void {
        this.disposables.add(onAresPreferredTargetingCellChanged(this.handleCellChanged));
        this.disposables.add(onAresPlannedTargetChanged(this.handlePlannedTargetChanged));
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
            const planned = getAresPlannedTarget(localPlayer);
            if (planned) {
                this.handlePlannedTargetChanged(localPlayer, planned);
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
