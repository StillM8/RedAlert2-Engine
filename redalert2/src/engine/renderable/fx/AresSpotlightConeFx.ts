import * as THREE from "three";
import { Coords } from "@/game/Coords";
import type { AresSpotlightRules } from "@/extensions/ares/AresSpotlightRules";

/**
 * The cone of light a spotlight throws.
 *
 * Antares builds the cone from three points: the top of the cone at
 * `Spotlight.StartHeight`, and two lower points 30 and 180 below it, which
 * may not fall below the vanilla heights they replace.
 *
 * The colour's channels can each be turned off, so a spotlight may throw a
 * red cone or a white one.
 */
export class AresSpotlightConeFx {
    /** The lowest the upper point may fall. */
    private static readonly MIN_UPPER_HEIGHT = 400;
    /** The lowest the lower point may fall. */
    private static readonly MIN_LOWER_HEIGHT = 250;
    /** How far the cone's mouth reaches, in world units. */
    private static readonly MOUTH_SCALE = 0.55;

    private readonly rules: AresSpotlightRules;
    private readonly origin: THREE.Vector3;
    private direction: THREE.Vector3;
    private readonly color: THREE.Color;
    private readonly camera: THREE.Camera;
    private container?: Container;
    private wrapper?: THREE.Object3D;
    private cone?: THREE.Mesh;
    private removed = false;

    constructor(
        rules: AresSpotlightRules,
        origin: THREE.Vector3,
        direction: THREE.Vector3,
        camera: THREE.Camera,
    ) {
        this.rules = rules;
        this.origin = origin;
        this.direction = direction;
        this.camera = camera;
        this.color = new THREE.Color(
            (rules.disableRed ? 0 : 0xff) | 0x00,
            (rules.disableGreen ? 0 : 0xff) | 0x00,
            (rules.disableBlue ? 0 : 0xff) | 0x00,
        );
    }

    /** The three heights the cone is built from. */
    public getConeHeights(): { upper: number; middle: number; lower: number } {
        const start = Math.max(this.rules.startHeight, 0);
        return {
            upper: start,
            middle: Math.max(start - 30, AresSpotlightConeFx.MIN_UPPER_HEIGHT),
            lower: Math.max(start - 180, AresSpotlightConeFx.MIN_LOWER_HEIGHT),
        };
    }

    /** Point the cone somewhere else, as the unit turns. */
    setDirection(direction: THREE.Vector3): void {
        this.direction = direction;
    }

    setContainer(container: Container): void {
        this.container = container;
    }

    get3DObject(): THREE.Object3D | undefined {
        return this.wrapper;
    }

    /** Build the cone's mesh and attach it to the scene. */
    create3DObject(): THREE.Object3D | undefined {
        if (this.wrapper) {
            return this.wrapper;
        }
        const heights = this.getConeHeights();
        // The cone's mouth is at the light's distance, at the lower height.
        const reach = this.rules.distance * AresSpotlightConeFx.MOUTH_SCALE;
        const mouth = this.origin.clone().add(
            this.direction.clone().multiplyScalar(reach),
        );
        mouth.z = this.origin.z + heights.lower;

        const apex = this.origin.clone();
        apex.z = this.origin.z + heights.upper;

        const geometry = new THREE.ConeGeometry(reach, heights.upper - heights.lower, 16, 1, true);
        const material = new THREE.MeshBasicMaterial({
            color: this.color,
            transparent: true,
            opacity: 0.25,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        this.cone = new THREE.Mesh(geometry, material);

        // The cone's axis runs along the unit's facing.
        const direction = mouth.clone().sub(apex);
        const length = direction.length();
        if (length > 0) {
            direction.normalize();
            const quaternion = new THREE.Quaternion().setFromUnitVectors(
                new THREE.Vector3(0, -1, 0),
                direction,
            );
            this.cone.quaternion.copy(quaternion);
        }
        this.cone.position.copy(apex.clone().add(mouth).multiplyScalar(0.5));
        this.cone.renderOrder = 5;

        this.wrapper = new THREE.Object3D();
        this.wrapper.add(this.cone);
        return this.wrapper;
    }

    /** Keep the cone in step with the camera and the unit. */
    update(): void {
        if (this.removed) {
            return;
        }
        if (!this.wrapper) {
            return;
        }
        // The cone is drawn for the local player, because it is what the
        // player sees the enemy through.
        this.wrapper.visible = true;
    }

    dispose(): void {
        if (this.removed) {
            return;
        }
        this.removed = true;
        this.cone?.geometry?.dispose?.();
        (this.cone?.material as THREE.Material | undefined)?.dispose?.();
        this.container?.remove(this);
    }
}

interface Container {
    remove(item: AresSpotlightConeFx): void;
}

/**
 * The world position of a unit's spotlight origin.
 */
export function aresSpotlightOrigin(tile: { rx: number; ry: number; z?: number }): THREE.Vector3 {
    return Coords.tile3dToWorld(tile.rx + 0.5, tile.ry + 0.5, tile.z ?? 0);
}
