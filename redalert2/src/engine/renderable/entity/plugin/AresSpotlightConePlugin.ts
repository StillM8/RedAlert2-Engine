import * as THREE from "three";
import { AresSpotlightConeFx, aresSpotlightOrigin } from "@/engine/renderable/fx/AresSpotlightConeFx";
import { FacingUtil } from "@/game/gameobject/unit/FacingUtil";

/**
 * The cone of light a spotlight throws.
 *
 * The cone is mounted on the body or the turret, so it turns with whichever
 * of them the type names. It is drawn for the local player, because it is
 * what the player sees the enemy through.
 */
export class AresSpotlightConePlugin {
    private readonly gameObject: any;
    private renderableManager?: any;
    private cone?: AresSpotlightConeFx;

    constructor(gameObject: any) {
        this.gameObject = gameObject;
    }

    onCreate(renderableManager: any): void {
        this.renderableManager = renderableManager;
    }

    update(): void {
        const rules = this.gameObject?.rules?.aresSpotlight;
        if (!rules?.enabled) {
            this.removeCone();
            return;
        }
        if (this.gameObject.isDestroyed || this.gameObject.isCrashing) {
            this.removeCone();
            return;
        }
        if (this.gameObject.cloakableTrait?.isCloaked?.() === true) {
            // A cloaked unit shows no light.
            this.removeCone();
            return;
        }
        if (!this.cone) {
            this.cone = new AresSpotlightConeFx(
                rules,
                aresSpotlightOrigin(this.gameObject.tile),
                this.coneDirection(rules),
                undefined as any,
            );
            this.cone.create3DObject();
            this.renderableManager?.addEffect?.(this.cone);
            return;
        }
        // The cone turns with the unit, so its direction is refreshed.
        this.cone.setDirection(this.coneDirection(rules));
    }

    /** The direction the cone points, in world space. */
    private coneDirection(rules: { attachedTo: "body" | "turret" }): THREE.Vector3 {
        const facing = rules.attachedTo === "turret"
            ? (this.gameObject.turretTrait?.facing ?? this.gameObject.direction)
            : this.gameObject.direction;
        const map = FacingUtil.toMapCoords(facing);
        return new THREE.Vector3(map.x, map.y, 0).normalize();
    }

    private removeCone(): void {
        this.cone?.dispose();
        this.cone = undefined;
    }

    onRemove(): void {
        this.renderableManager = undefined;
        this.removeCone();
    }

    dispose(): void {
        this.removeCone();
    }
}
