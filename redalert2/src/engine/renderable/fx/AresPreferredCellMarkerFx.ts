import { Coords } from "@/game/Coords";
import * as THREE from "three";

interface Container {
    remove(item: AresPreferredCellMarkerFx): void;
}

/**
 * The marker that shows where the AI will strike.
 *
 * Ares lets a map set the cell the built-in AI aims its superweapons at.
 * The cell is invisible to the player in the original game, but a marker
 * makes the behaviour legible: the player can see the area the AI is
 * targeting and can react to it.
 *
 * The marker is a ring on the ground. It is drawn for the local player
 * only, because the preference belongs to one house and the player only
 * needs to see their own.
 */
export class AresPreferredCellMarkerFx {
    /** The radius of the ring, in tiles. */
    private static readonly RADIUS_TILES = 1.5;
    /** The colour of an offensive preference. */
    private static readonly OFFENSIVE_COLOR = 0xff4020;
    /** The colour of a defensive preference. */
    private static readonly DEFENSIVE_COLOR = 0x2080ff;

    private readonly position: THREE.Vector3;
    private readonly color: number;
    private readonly camera: THREE.Camera;
    private container?: Container;
    private wrapper?: THREE.Object3D;
    private ring?: THREE.Mesh;
    private removed = false;

    constructor(tile: { rx: number; ry: number; z?: number }, kind: "offensive" | "defensive", camera: THREE.Camera) {
        this.position = Coords.tile3dToWorld(tile.rx + 0.5, tile.ry + 0.5, tile.z ?? 0);
        this.color = kind === "offensive"
            ? AresPreferredCellMarkerFx.OFFENSIVE_COLOR
            : AresPreferredCellMarkerFx.DEFENSIVE_COLOR;
        this.camera = camera;
    }

    setContainer(container: Container): void {
        this.container = container;
    }

    get3DObject(): THREE.Object3D | undefined {
        return this.wrapper;
    }

    create3DObject(): void {
        if (this.wrapper) {
            return;
        }
        this.wrapper = new THREE.Object3D();
        this.wrapper.name = "fx_ares_preferred_cell";
        this.wrapper.position.copy(this.position);
        this.wrapper.renderOrder = 6;

        // The world unit is a tile, so the ring's radius follows directly.
        const radius = AresPreferredCellMarkerFx.RADIUS_TILES / 2;
        const geometry = new THREE.RingGeometry(radius * 0.78, radius, 32);
        // The ring lies flat on the ground rather than standing up in it.
        geometry.rotateX(-Math.PI / 2);
        const material = new THREE.MeshBasicMaterial({
            color: this.color,
            transparent: true,
            opacity: 0.75,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        this.ring = new THREE.Mesh(geometry, material);
        this.ring.name = "fx_ares_preferred_cell_ring";
        this.ring.matrixAutoUpdate = false;
        this.wrapper.add(this.ring);
    }

    update(): void {
        if (this.removed) {
            return;
        }
        // The marker turns slowly, so it reads as an active aim point rather
        // than a static decoration.
        if (this.wrapper) {
            this.wrapper.rotation.y += 0.01;
        }
    }

    /** Remove the marker from the world. */
    remove(): void {
        if (this.removed) {
            return;
        }
        this.removed = true;
        this.ring?.geometry.dispose();
        (this.ring?.material as THREE.Material | undefined)?.dispose();
        this.container?.remove(this);
    }

    /** The colour the marker is drawn in, for the tests and the tooltip. */
    get markerColor(): number {
        return this.color;
    }
}
