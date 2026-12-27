import { Coords } from "@/game/Coords";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import * as THREE from "three";

interface Shroud {
    isShrouded(tile: any, elevation: number): boolean;
}

/** #169 B75: expose the existing live suspension relationship to the
 * presentation while both ordinary endpoints can be seen. The transient
 * traveling wave remains independent; this synthetic link neither extends
 * the hold nor imitates original beam art or flight physics. */
export class NpatchTractionLinkPlugin {
    private link?: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;

    constructor(private readonly subject: any,
        private readonly renderable: {get3DObject(): THREE.Object3D | undefined},
        private readonly viewer: any,
        private readonly getShroud: () => Shroud | undefined) {}

    onCreate(): void {}

    update(): void {
        const subject = this.subject;
        const source = subject.magnetizedTrait?.getLifter();
        // Most vehicles have a dormant trait. Do not query shroud or
        // allocate presentation geometry for any of them.
        if (!source) {
            this.clear();
            return;
        }
        const root = this.renderable.get3DObject();
        if (!root || source === subject || !this.isOrdinaryMagBeamSource(source) ||
            !this.visibleEndpoint(subject) || !this.visibleEndpoint(source)) {
            this.clear();
            return;
        }
        // The vehicle root is translated to its current world position, not
        // its animated turret/body. Coordinates here are relative to that
        // root, so visual movement of either endpoint cannot leave a stale
        // link. A small existing tile-based presentation height clears the
        // ground; it does not set the victim's simulated altitude.
        const a = source.position.worldPosition, b = subject.position.worldPosition;
        const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
        if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(dz)) {
            this.clear();
            return;
        }
        const height = Coords.LEPTONS_PER_TILE / 4;
        if (!this.link) {
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3)
                .setUsage(THREE.DynamicDrawUsage));
            // Use the renderer's existing magnetic-wave cyan as a simple
            // authored visual, not a claim of native style equivalence.
            this.link = new THREE.Line(geometry, new THREE.LineBasicMaterial({color: 0x00bcbc, depthWrite: false}));
            this.link.name = "fx_npatch_traction";
            this.link.raycast = () => {}; // a visual relationship cannot be selected
            root.add(this.link);
        }
        const positions = this.link.geometry.getAttribute("position");
        if (positions.getX(0) !== Math.fround(dx) || positions.getY(0) !== Math.fround(dy + height) ||
            positions.getZ(0) !== Math.fround(dz) || positions.getY(1) !== height) {
            positions.setXYZ(0, dx, dy + height, dz);
            positions.setXYZ(1, 0, height, 0);
            positions.needsUpdate = true;
            this.link.geometry.computeBoundingSphere();
        }
    }

    private visibleEndpoint(obj: any): boolean {
        if (!obj?.isVehicle?.() || !obj.isSpawned || obj.isDestroyed || obj.isDisposed ||
            obj.isCrashing || obj.zone !== ZoneType.Ground || obj.onBridge || obj.rules?.naval ||
            obj.rules?.consideredAircraft || obj.warpedOutTrait?.isActive() ||
            obj.cloakableTrait?.isCloaked() || obj.submergibleTrait?.isSubmerged() ||
            !obj.position?.worldPosition || !obj.tile) return false;
        // Fail closed for combatant views without a current map shroud.
        return !this.viewer || this.viewer.isObserver === true ||
            this.getShroud()?.isShrouded(obj.tile, obj.tileElevation ?? 0) === false;
    }

    private isOrdinaryMagBeamSource(source: any): boolean {
        const weapon = source.primaryWeapon, rules = weapon?.rules;
        return rules?.isMagBeam === true && weapon.warhead?.rules?.isLocomotor === true &&
            !source.secondaryWeapon && !source.armedTrait?.deathWeapon &&
            !source.rules?.secondary && !source.rules?.elitePrimary && !source.rules?.eliteSecondary &&
            !rules.isSonic && !rules.isLaser && !rules.isRadBeam && !rules.isElectricBolt &&
            !rules.aresWeaponVisuals?.waveIsLaser && !rules.aresWeaponVisuals?.waveIsBigLaser;
    }

    private clear(): void {
        if (!this.link) return;
        this.link.removeFromParent();
        this.link.geometry.dispose();
        this.link.material.dispose();
        this.link = undefined;
    }
    onRemove(): void { this.clear(); }
    dispose(): void { this.clear(); }
}
