import type { AresAttachEffectPresentation } from "@/game/gameobject/trait/AresAttachEffectTrait";

interface AttachedAnimation {
    name: string;
    animation: any;
}

/**
 * Renders Ares AttachEffect animations as children of the affected techno.
 * This keeps them attached while the object moves and removes/recreates them
 * for cloak and temporal visibility transitions as required by Ares.
 */
export class AresAttachEffectPlugin {
    private gameObject: any;
    private renderable: any;
    private renderableManager?: any;
    private attachedAnimations = new Map<string, AttachedAnimation>();
    private lastAnimationRevision?: number;

    constructor(gameObject: any, renderable: any) {
        this.gameObject = gameObject;
        this.renderable = renderable;
    }

    onCreate(renderableManager: any): void {
        this.renderableManager = renderableManager;
    }

    update(time?: number): void {
        const trait = this.gameObject.aresAttachEffectTrait;
        if (!trait) {
            // Warhead-owned effects install the trait lazily.  The plugin is
            // registered up front so an effect can become visible later, but
            // ordinary technos must keep the vanilla idle path allocation-free.
            if (this.attachedAnimations.size) this.disposeAnimations();
            return;
        }
        if (this.gameObject.isDestroyed || this.gameObject.isCrashing) {
            if (this.attachedAnimations.size) this.disposeAnimations();
            return;
        }

        const effects: readonly AresAttachEffectPresentation[] = trait.getPresentationEffects?.() ?? [];
        const hiddenByCloak = this.gameObject.cloakableTrait?.isCloaked?.() === true;
        const warpedOut = this.gameObject.warpedOutTrait?.isActive?.() === true;
        const animationRevision = trait.getPresentationAnimationRevision?.() ?? 0;

        // Ares can request a restart when an effect is reapplied. The trait
        // exposes a single animation revision, so preserve the existing
        // restart-all behavior for that explicit request.
        if (this.lastAnimationRevision !== undefined && animationRevision !== this.lastAnimationRevision) {
            this.disposeAnimations();
        }
        this.lastAnimationRevision = animationRevision;

        this.reconcileAnimations(effects, hiddenByCloak, warpedOut);

        if (Number.isFinite(time)) {
            this.attachedAnimations.forEach(({ animation }) => animation.update?.(time));
        }
    }

    onRemove(): void {
        this.disposeAnimations();
        this.renderableManager = undefined;
    }

    dispose(): void {
        this.disposeAnimations();
    }

    private disposeAnimations(): void {
        if (!this.attachedAnimations.size) return;
        const parent = this.renderable?.get3DObject?.();
        for (const attached of this.attachedAnimations.values()) {
            const object = attached.animation.get3DObject?.();
            if (object && parent) parent.remove(object);
            attached.animation.dispose?.();
        }
        this.attachedAnimations.clear();
    }

    private reconcileAnimations(
        effects: readonly AresAttachEffectPresentation[],
        hiddenByCloak: boolean,
        warpedOut: boolean,
    ): void {
        const parent = this.renderable.get3DObject?.();
        if (!parent || !this.renderableManager) return;

        const desired = new Map<string, { name: string }>();
        const occurrences = new Map<string, number>();
        if (!hiddenByCloak) {
            for (const effect of effects) {
                if (!effect.animation || (warpedOut && effect.temporalHidesAnim)) continue;
                const occurrence = occurrences.get(effect.effectId) ?? 0;
                occurrences.set(effect.effectId, occurrence + 1);
                desired.set(JSON.stringify([effect.effectId, occurrence]), { name: effect.animation });
            }
        }

        // Keep unaffected animation instances alive across temporal changes.
        for (const [key, attached] of this.attachedAnimations) {
            const wanted = desired.get(key);
            if (wanted && wanted.name === attached.name) continue;
            this.disposeAnimation(attached, parent);
            this.attachedAnimations.delete(key);
        }

        for (const [key, wanted] of desired) {
            if (this.attachedAnimations.has(key)) continue;
            const animation = this.renderableManager.createAnim(wanted.name, undefined, true);
            animation.create3DObject();
            const props = animation.getAnimProps?.();
            const object = animation.get3DObject?.();
            if (!props || !object) {
                animation.dispose?.();
                return;
            }
            props.loopCount = -1;
            parent.add(object);
            this.attachedAnimations.set(key, { name: wanted.name, animation });
        }
    }

    private disposeAnimation(attached: AttachedAnimation, parent?: any): void {
        const object = attached.animation.get3DObject?.();
        if (object && parent) parent.remove(object);
        attached.animation.dispose?.();
    }
}
