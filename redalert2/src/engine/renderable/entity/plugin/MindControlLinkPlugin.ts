import { MindControlLinkFx } from "@/engine/renderable/fx/MindControlLinkFx";
import * as THREE from "three";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";

export function needsMindControlLinkPlugin(source: any, edition: NpatchEdition | undefined): boolean {
    return !!source.mindControllerTrait || (edition === "extended-169" &&
        source.isVehicle?.() === true && !!source.transportTrait);
}

function alive(object: any): boolean {
    return object && !object.isDisposed && !object.isDestroyed && !object.isCrashing;
}

function usesParasiteWeapon(object: any): boolean {
    return [object.primaryWeapon, object.secondaryWeapon]
        .some(weapon => weapon?.warhead?.rules?.parasite === true);
}

export class MindControlLinkPlugin {
    private source: any;
    private selectionModel: any;
    private alliances: any;
    private viewer: any;
    private links: Map<any, MindControlLinkFx>;
    /** Carrier effects are separate from its own controller weapon links. */
    private heldLinks = new Map<any, { controller: any; effect: MindControlLinkFx }>();
    private renderableManager?: any;
    constructor(source: any, selectionModel: any, alliances: any, viewer: any, private readonly edition?: NpatchEdition) {
        this.source = source;
        this.selectionModel = selectionModel;
        this.alliances = alliances;
        this.viewer = viewer;
        this.links = new Map();
    }
    onCreate(renderableManager: any): void {
        this.renderableManager = renderableManager;
    }
    update(): void {
        this.updateOwnLinks();
        this.updateHeldLinks();
    }
    private updateOwnLinks(): void {
        if (usesParasiteWeapon(this.source)) {
            this.disposeLinks();
            return;
        }
        if (!this.source.isDestroyed &&
            !this.source.isCrashing &&
            this.source.mindControllerTrait) {
            if (!this.selectionModel.isSelected() ||
                (this.viewer.value &&
                    !this.alliances.haveSharedIntel(this.source.owner, this.viewer.value))) {
                this.disposeLinks();
            }
            else {
                const targets = this.source.mindControllerTrait.getTargets();
                for (const [target, link] of this.links.entries()) {
                    if (!targets.includes(target)) {
                        link.removeAndDispose();
                        this.links.delete(target);
                    }
                }
                const color = new THREE.Color(this.source.owner.color.asHex());
                const sourcePos = this.source.position.worldPosition.clone();
                for (const target of targets) {
                    const targetPos = target.position.worldPosition.clone();
                    let link = this.links.get(target);
                    if (!link) {
                        link = new MindControlLinkFx(sourcePos, targetPos, color, 2);
                        this.links.set(target, link);
                        this.renderableManager?.addEffect(link);
                    }
                    link.updateEndpoints(sourcePos, targetPos);
                }
            }
        }
    }
    private updateHeldLinks(): void {
        const source = this.source;
        const hasIntel = (owner: any) => !this.viewer.value ||
            this.alliances.haveSharedIntel(owner, this.viewer.value);
        if (this.edition !== "extended-169" || !source.isVehicle?.() || !source.transportTrait ||
            !alive(source) || !source.isSpawned || source.zone === ZoneType.Air ||
            source.onBridge || !this.selectionModel.isSelected() || !hasIntel(source.owner)) {
            this.disposeHeldLinks();
            return;
        }
        // The visible host owns the presentation. Derive links from its current
        // direct hold, never from the invisible object's stale tile coordinate.
        // #169's nested case is a ground transport inside an amphibious hover
        // landing craft, not arbitrary-depth containment or a new admission rule.
        const heldBy = (host: any, passenger: any) => alive(passenger) &&
            passenger !== host && !passenger.isSpawned && passenger.limboData?.inTransport === true &&
            passenger.owner === host.owner &&
            host.transportTrait.units.filter((unit: any) => unit === passenger).length === 1;
        const controllers: any[] = [];
        const seen = new Set<any>();
        const repeated = new Set<any>();
        const addController = (host: any, passenger: any) => {
            if (passenger?.isInfantry?.() !== true || !heldBy(host, passenger) ||
                !passenger.mindControllerTrait?.isActive() || usesParasiteWeapon(passenger) ||
                !hasIntel(passenger.owner)) return;
            if (seen.has(passenger)) repeated.add(passenger);
            else { seen.add(passenger); controllers.push(passenger); }
        };
        const landingCraft = source.rules.speedType === SpeedType.Hover &&
            (source.rules.movementZone === MovementZone.Amphibious ||
             source.rules.movementZone === MovementZone.AmphibiousCrusher ||
             source.rules.movementZone === MovementZone.AmphibiousDestroyer);
        for (const passenger of source.transportTrait.units) {
            addController(source, passenger);
            if (landingCraft && passenger?.isVehicle?.() === true &&
                passenger.transportTrait && heldBy(source, passenger) &&
                passenger.zone === ZoneType.Ground && !passenger.onBridge) {
                for (const rider of passenger.transportTrait.units) addController(passenger, rider);
            }
        }
        const targets = new Map<any, any>();
        for (const controller of controllers) {
            if (repeated.has(controller)) continue;
            for (const target of controller.mindControllerTrait.getTargets()) {
                if (alive(target) && target.isSpawned && target.owner === controller.owner &&
                    target.mindControllableTrait?.getController() === controller &&
                    !target.mindControllableTrait.isPermanent()) targets.set(target, controller);
            }
        }
        for (const [target, entry] of this.heldLinks) {
            if (targets.get(target) !== entry.controller) {
                entry.effect.removeAndDispose();
                this.heldLinks.delete(target);
            }
        }
        const sourcePos = source.position.worldPosition.clone();
        for (const [target, controller] of targets) {
            const targetPos = target.position.worldPosition.clone();
            let entry = this.heldLinks.get(target);
            if (!entry) {
                const color = new THREE.Color(controller.owner.color.asHex());
                const effect = new MindControlLinkFx(sourcePos, targetPos, color, 2);
                entry = { controller, effect };
                this.heldLinks.set(target, entry);
                this.renderableManager?.addEffect(effect);
            }
            entry.effect.updateEndpoints(sourcePos, targetPos);
        }
    }
    private disposeHeldLinks(): void {
        this.heldLinks.forEach(entry => entry.effect.removeAndDispose());
        this.heldLinks.clear();
    }
    onRemove(): void {
        this.renderableManager = undefined;
        this.disposeLinks();
        this.disposeHeldLinks();
    }
    dispose(): void {
        this.disposeLinks();
        this.disposeHeldLinks();
    }
    private disposeLinks(): void {
        this.links.forEach((link) => link.removeAndDispose());
        this.links.clear();
    }
}

export class DominatorControlAnimationPlugin {
    private readonly gameObject: any;
    private readonly renderable: any;
    private renderableManager?: any;
    private animation?: any;
    private animationName?: string;

    constructor(gameObject: any, renderable: any,
        private readonly edition?: NpatchEdition, private readonly controlledAnimation?: string) {
        this.gameObject = gameObject;
        this.renderable = renderable;
    }

    onCreate(renderableManager: any): void {
        this.renderableManager = renderableManager;
    }

    update(time?: number): void {
        const permanent = this.gameObject.mindControllableTrait?.isPermanent?.() === true;
        const name = permanent ? animationName(this.gameObject.dominatorControlAnimation) :
            this.temporaryAnimationName();
        if (name !== this.animationName) {
            this.animationName = name;
            this.disposeAnimation();
        }
        if (name && !this.animation) this.createAnimation(name);
        if (Number.isFinite(time)) this.animation?.update?.(time);
    }

    private temporaryAnimationName(): string | undefined {
        // #169 B64 concerns the ordinary controller's ring only. A cloaked
        // subject has no ring, including when visible to the controlling
        // house. Do not suppress the unit/link itself or the distinct
        // permanent Dominator animation.
        const subject = this.gameObject;
        if (this.edition !== "extended-169" || !alive(subject) || !subject.isSpawned ||
            subject.cloakableTrait?.isCloaked() === true) return undefined;
        const controller = subject.mindControllableTrait?.getController();
        if (!alive(controller) || controller.owner !== subject.owner ||
            !controller.mindControllerTrait?.getTargets().includes(subject)) return undefined;
        return animationName(this.controlledAnimation);
    }

    onRemove(): void {
        this.disposeAnimation();
        this.renderableManager = undefined;
    }

    dispose(): void {
        this.disposeAnimation();
    }

    private createAnimation(name: string): void {
        const parent = this.renderable?.get3DObject?.();
        if (!parent || !this.renderableManager) return;
        const animation = this.renderableManager.createAnim(name, undefined, true);
        animation.create3DObject();
        const props = animation.getAnimProps?.();
        const object = animation.get3DObject?.();
        if (!props || !object) {
            animation.dispose?.();
            return;
        }
        props.loopCount = -1;
        parent.add(object);
        this.animation = animation;
    }

    private disposeAnimation(): void {
        const parent = this.renderable?.get3DObject?.();
        const object = this.animation?.get3DObject?.();
        if (object && parent) parent.remove(object);
        this.animation?.dispose?.();
        this.animation = undefined;
    }
}

function animationName(value: any): string | undefined {
    const name = typeof value === "string" ? value.trim() : "";
    return name && !/^(?:none|null)$/i.test(name) ? name : undefined;
}
