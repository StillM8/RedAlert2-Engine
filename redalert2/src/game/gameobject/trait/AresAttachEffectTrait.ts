import type { AresAttachEffectDefinition } from "@/extensions/ares/AresAttachEffect";
import {
    advanceAresAttachEffectsInPlace,
    applyAresAttachEffect,
    discardAresAttachEffectsOnEntry,
    type AresAttachEffectApplyResult,
    type AresAttachEffectId,
    type AresAttachEffectInstance,
    type AresAttachEffectAdvanceResult,
    type AresAttachEffectRemovalResult,
} from "@/extensions/ares/AresAttachEffectRuntime";
import { NotifySpawn } from "@/game/gameobject/trait/interface/NotifySpawn";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { NotifyUnspawn } from "@/game/gameobject/trait/interface/NotifyUnspawn";
import {
    restoreAresAttachEffectExtensionState,
    serializeAresAttachEffectExtensionState,
    type AresAttachEffectExtensionState,
    type AresAttachEffectOriginSnapshot,
    type AresAttachEffectRestoreContext,
    type AresAttachEffectStateTarget,
} from "@/extensions/ares/AresAttachEffectState";
import {
    advanceAresAnimationDamage,
    parseAresAnimationDamage,
} from "@/extensions/ares/AresAnimationDamage";
import { GameSpeed } from "@/game/GameSpeed";
import { mixCanonicalFloat64 } from "@/util/number";

export interface AresAttachEffectMultipliers {
    speed: number;
    armor: number;
    firepower: number;
    rof: number;
}

export interface AresAttachEffectTraitOptions {
    /** Owning techno used for temporary Cloakable and residual-effect seams. */
    gameObject?: any;
    definitions?: ReadonlyMap<AresAttachEffectId, AresAttachEffectDefinition>;
    instances?: readonly AresAttachEffectInstance[];
    /** Optional TechnoType-owned effect that is scheduled from spawn onward. */
    automaticEffect?: AresAttachEffectBinding;
    /**
     * Resolves a live player to its canonical snapshot identity (PlayerList
     * index). Supplied by the save host; when absent, a validated live
     * PlayerList index is used before falling back to the legacy name field.
     */
    getPlayerIndex?(player: any): number | undefined;
}

export function isAresTechnoDeactivated(gameObject: any): boolean {
    const empTrait = gameObject?.empTrait;
    const empDeactivated = typeof empTrait?.isDeactivated === "function"
        ? empTrait.isDeactivated() === true
        : empTrait?.isUnderEMP?.() === true;
    return empDeactivated ||
        gameObject?.operatorTrait?.isOffline?.() === true ||
        gameObject?.aresPoweredByTrait?.isOffline?.() === true ||
        gameObject?.robotControlTrait?.isOffline?.() === true;
}

/**
 * Stable authored origin of an applied definition. Snapshots record this so
 * restore can rebind the definition from rules instead of serializing the
 * definition object itself; without it a restored effect would keep its
 * instance but contribute no modifiers, damage, cloak, or animation.
 */
export interface AresAttachEffectOrigin {
    kind: "warhead" | "techno";
    ownerName: string;
}

interface AresAnimationDamageRuntimeState {
    accumulator: number;
    frameAccumulator: number;
    sourcePlayer?: any;
}

function isCanonicalPlayerIndex(value: unknown): value is number {
    return Number.isSafeInteger(value) && (value as number) >= 0;
}

/** Distinct numeric identity per automatic phase; lengths collide. */
const PHASE_HASH: Record<AresAttachEffectAutomaticPhase, number> = {
    inactive: 0,
    "waiting-initial": 1,
    active: 2,
    "waiting-renewal": 3,
    disabled: 4,
};

export interface AresAttachEffectBinding {
    effectId: AresAttachEffectId;
    definition: AresAttachEffectDefinition;
}

export type AresAttachEffectAutomaticPhase =
    | "inactive"
    | "waiting-initial"
    | "active"
    | "waiting-renewal"
    | "disabled";

export interface AresAttachEffectAutomaticSchedule {
    phase: AresAttachEffectAutomaticPhase;
    remainingDelay: number;
}

export interface AresAttachEffectTraitAdvanceResult extends AresAttachEffectAdvanceResult {
    /** Present when expiry or a pending delay caused an automatic retry/apply. */
    automaticApply?: AresAttachEffectApplyResult;
}

export interface AresAttachEffectPresentation {
    effectId: AresAttachEffectId;
    animation?: string;
    temporalHidesAnim: boolean;
}

/**
 * Generic gameplay bridge for Ares AttachEffect state.
 *
 * The trait owns effect instances, aggregate numeric modifiers, and the
 * presentation state consumed by the shared render plugin. It deliberately
 * does not mutate movement, armor, weapon, cloak, save, or network services.
 */
export class AresAttachEffectTrait implements NotifySpawn, NotifyTick, NotifyUnspawn {
    readonly deterministicStateKey: string = "AresAttachEffectTrait";
    /** Ares pauses AttachEffect state updates while a Techno is temporally warped out. */
    readonly ticksWhenWarpedOut = false;
    private readonly gameObject?: any;
    private readonly getPlayerIndex?: (player: any) => number | undefined;
    private instances: AresAttachEffectInstance[];
    private definitions: Map<AresAttachEffectId, AresAttachEffectDefinition>;
    /** Authored origin per held effectId for snapshot rebinding. */
    private origins = new Map<AresAttachEffectId, AresAttachEffectOrigin>();
    private automaticEffect?: AresAttachEffectBinding;
    private automaticPhase: AresAttachEffectAutomaticPhase = "inactive";
    private automaticRemainingDelay = 0;
    private presentationRevision = 0;
    private animationRevision = 0;
    private animationDamageState = new Map<AresAttachEffectId, AresAnimationDamageRuntimeState[]>();

    constructor(options: AresAttachEffectTraitOptions = {}) {
        this.gameObject = options.gameObject;
        this.getPlayerIndex = options.getPlayerIndex;
        this.instances = (options.instances ?? []).map(instance => ({ ...instance }));
        this.definitions = new Map(options.definitions ?? []);
        this.automaticEffect = options.automaticEffect;
        if (this.automaticEffect) {
            this.definitions.set(this.automaticEffect.effectId, this.automaticEffect.definition);
            this.automaticPhase = this.hasAutomaticInstance() ? "active" : "inactive";
        }
        this.reconcileAnimationDamageState([], this.instances);
        this.syncDynamicCloak();
    }

    getState(): readonly AresAttachEffectInstance[] {
        return this.instances.map(instance => ({ ...instance }));
    }

    /**
     * Deterministic state fingerprint over live effect instances (including
     * effect identity), the exact automatic phase, pending animation-damage
     * accumulation and its source attribution. Every input that changes
     * simulation behavior is included so lockstep checkpoints and restore
     * comparisons cannot pass while gameplay state diverges.
     */
    getHash(): number {
        let hash = PHASE_HASH[this.automaticPhase];
        for (const instance of this.instances) {
            for (const char of instance.effectId) {
                hash = (hash * 31 + char.charCodeAt(0)) | 0;
            }
            hash = (hash * 31 + instance.remainingFrames) | 0;
            hash = (hash * 31 + (instance.discardOnEntry ? 1 : 0)) | 0;
        }
        // Instance count is folded in so a changed stack size cannot cancel
        // out through identical per-instance contributions.
        hash = (hash * 31 + this.instances.length) | 0;
        hash = (hash * 31 + this.automaticRemainingDelay) | 0;
        // Accumulators are future-affecting simulation state. Hash their exact
        // IEEE-754 representation rather than quantizing them: a small
        // difference can move the next frame/damage event across a tick.
        const floatView = new DataView(new ArrayBuffer(8));
        for (const effectId of [...this.animationDamageState.keys()].sort()) {
            const states = this.animationDamageState.get(effectId)!;
            states.forEach((state, occurrence) => {
                if (!state) return;
                for (const char of effectId) {
                    hash = (hash * 31 + char.charCodeAt(0)) | 0;
                }
                hash = (hash * 31 + occurrence) | 0;
                hash = mixCanonicalFloat64(hash, state.accumulator, floatView, `AttachEffect.${effectId}.accumulator`);
                hash = mixCanonicalFloat64(hash, state.frameAccumulator, floatView, `AttachEffect.${effectId}.frameAccumulator`);
                if (state.sourcePlayer !== undefined && state.sourcePlayer !== null) {
                    const index = this.resolveCanonicalPlayerIndex(state.sourcePlayer);
                    if (index !== undefined) {
                        // Canonical player identity. This tag keeps the
                        // representation distinct from the legacy fallback.
                        hash = (hash * 31 + 1) | 0;
                        hash = (hash * 31 + index) | 0;
                    }
                    else if (this.getPlayerIndex) {
                        // A configured resolver is authoritative. An
                        // unregistered/stale player is not allowed to fall
                        // back to a display name and masquerade as canonical.
                        hash = (hash * 31 + 3) | 0;
                    }
                    else {
                        // Legacy/test-only fallback. Names are not canonical;
                        // tag the representation so it cannot collide with a
                        // canonical index or an absent source.
                        hash = (hash * 31 + 2) | 0;
                        const identity = String(state.sourcePlayer.name ?? state.sourcePlayer.id ?? "");
                        hash = (hash * 31 + identity.length) | 0;
                        for (const char of identity) {
                            hash = (hash * 31 + char.charCodeAt(0)) | 0;
                        }
                    }
                }
                else {
                    // Explicitly distinguish no source from both identity
                    // representations above.
                    hash = (hash * 31 + 0) | 0;
                }
            });
        }
        return hash;
    }

    /** Returns the AttachEffect state needed by a deterministic snapshot host. */
    serializeState(): AresAttachEffectExtensionState {
        return serializeAresAttachEffectExtensionState({
            instances: this.instances,
            automaticPhase: this.automaticPhase,
            automaticRemainingDelay: this.automaticRemainingDelay,
            animationDamage: this.serializeAnimationDamage(),
            origins: [...this.origins.entries()].map(([effectId, origin]) => ({
                effectId,
                kind: origin.kind,
                ownerName: origin.ownerName,
            })),
        });
    }

    private serializeAnimationDamage() {
        const snapshots = [];
        for (const [effectId, states] of this.animationDamageState) {
            states.forEach((state, occurrence) => {
                if (!state) return;
                // Zero accumulators carry no damage timing, but an ASSIGNED
                // SOURCE still does: dropping it would silently reattribute
                // future damage to the victim. Only fully empty states are
                // omitted so definition-free snapshots stay byte-compatible.
                const hasAccumulator = state.accumulator !== 0 || state.frameAccumulator !== 0;
                const hasSource = state.sourcePlayer !== undefined && state.sourcePlayer !== null;
                if (!hasAccumulator && !hasSource) return;
                // Canonical identity is the deterministic PlayerList index.
                // The legacy name field is written only when no canonical
                // index is available, so older snapshots remain loadable.
                const index = hasSource ? this.resolveCanonicalPlayerIndex(state.sourcePlayer) : undefined;
                snapshots.push({
                    effectId,
                    occurrence,
                    accumulator: state.accumulator,
                    frameAccumulator: state.frameAccumulator,
                    ...(hasSource
                        ? {
                            ...(index !== undefined ? { sourcePlayerIndex: index } : {}),
                            ...(index === undefined && this.getPlayerIndex
                                ? { sourcePlayerUnresolved: true as const }
                                : {}),
                            ...(index === undefined && !this.getPlayerIndex
                                ? { sourcePlayerName: String(state.sourcePlayer.name ?? state.sourcePlayer.id ?? "") }
                                : {}),
                        }
                        : {}),
                });
            });
        }
        return snapshots;
    }

    /**
     * Resolve the same canonical identity used by snapshots and hashing.
     * Resolver-backed identity wins; the live PlayerList index is a safe
     * fallback for hosts that do not inject a resolver.
     */
    private resolveCanonicalPlayerIndex(player: any): number | undefined {
        if (this.getPlayerIndex) {
            const resolved = this.getPlayerIndex(player);
            return isCanonicalPlayerIndex(resolved) ? resolved : undefined;
        }

        const direct = player?.playerListIndex;
        return isCanonicalPlayerIndex(direct) ? direct : undefined;
    }

    /**
     * Restore active effects, the automatic scheduler, damage attribution,
     * and effect definitions as one state unit.
     *
     * `context.resolvePlayerByIndex` maps snapshot player indexes (the
     * canonical PlayerList-order identity) back to live Player objects;
     * `context.resolvePlayerByName` is the legacy fallback for older
     * snapshots. `context.resolveDefinition` rebinds each held effect to its
     * authored definition from rules. Without a resolver the definitions map
     * stays empty and restored effects are present but inert — the same
     * observable behavior as a live trait that never received the effect.
     */
    validateState(state: unknown, context: AresAttachEffectRestoreContext = {}): void {
        restoreAresAttachEffectExtensionState({
            instances: this.instances,
            automaticPhase: this.automaticPhase,
            automaticRemainingDelay: this.automaticRemainingDelay,
            animationDamage: new Map(),
            definitions: new Map(),
        }, state, {
            ...context,
            automaticEffectId: context.automaticEffectId ?? this.automaticEffect?.effectId,
        });
    }

    restoreState(state: unknown, context: AresAttachEffectRestoreContext = {}): void {
        const restored: AresAttachEffectStateTarget = {
            instances: this.instances,
            automaticPhase: this.automaticPhase,
            automaticRemainingDelay: this.automaticRemainingDelay,
            animationDamage: new Map(),
            definitions: new Map(),
        };
        restoreAresAttachEffectExtensionState(restored, state, {
            ...context,
            automaticEffectId: context.automaticEffectId ?? this.automaticEffect?.effectId,
        });
        this.instances = restored.instances.map(instance => ({ ...instance }));
        this.automaticPhase = restored.automaticPhase;
        this.automaticRemainingDelay = restored.automaticRemainingDelay;
        // Rebuild origins from the snapshot so a later re-snapshot of the
        // restored trait keeps the rebinding information.
        this.origins.clear();
        for (const origin of (state as { origins?: readonly AresAttachEffectOriginSnapshot[] })?.origins ?? []) {
            this.origins.set(origin.effectId, { kind: origin.kind, ownerName: origin.ownerName });
        }
        // Reconcile against the incoming instance list FIRST so the damage
        // queue is sized to the restored effects, then overlay the snapshot's
        // partial accumulators and attribution. Reconciling after the overlay
        // would rebuild the queues from an empty previous list and zero them.
        this.animationDamageState.clear();
        this.reconcileAnimationDamageState([], restored.instances);
        for (const [effectId, states] of restored.animationDamage) {
            const existing = this.animationDamageState.get(effectId);
            if (!existing) continue;
            states.forEach((state, occurrence) => {
                if (!state || !existing[occurrence]) return;
                existing[occurrence].accumulator = state.accumulator;
                existing[occurrence].frameAccumulator = state.frameAccumulator;
                if (state.sourcePlayer !== undefined) {
                    existing[occurrence].sourcePlayer = state.sourcePlayer;
                }
            });
        }
        this.definitions = new Map(
            [...this.definitions.entries()].filter(([effectId]) =>
                this.automaticEffect?.effectId === effectId));
        for (const [effectId, definition] of restored.definitions) {
            this.definitions.set(effectId, definition as AresAttachEffectDefinition);
        }
        if (this.automaticEffect) {
            this.definitions.set(this.automaticEffect.effectId, this.automaticEffect.definition);
            this.origins.set(this.automaticEffect.effectId, {
                kind: "techno",
                ownerName: String(this.gameObject?.name ?? this.automaticEffect.effectId),
            });
        }
        this.presentationRevision++;
        this.animationRevision++;
        this.pruneDefinitions();
        this.syncDynamicCloak();
    }

    apply(
        effectId: AresAttachEffectId,
        definition: AresAttachEffectDefinition,
        options: {
            protectedByIronCurtainOrForceShield?: boolean;
            context?: any;
            sourcePlayer?: any;
            /** Authored origin recorded for snapshot rebinding. */
            origin?: AresAttachEffectOrigin;
        } = {},
    ): AresAttachEffectApplyResult {
        const previousInstances = this.instances;
        const previousDefinition = this.definitions.get(effectId);
        const result = applyAresAttachEffect(definition, effectId, this.instances, options);
        this.instances = result.instances.map(instance => ({ ...instance }));
        this.reconcileAnimationDamageState(
            previousInstances,
            this.instances,
            effectId,
            result.decision,
            options.sourcePlayer,
        );

        if (["applied", "reapplied", "stacked"].includes(result.decision)) {
            this.definitions.set(effectId, definition);
            if (options.origin) {
                this.origins.set(effectId, options.origin);
            }
            if (effectId === this.automaticEffect?.effectId) {
                this.automaticPhase = "active";
                this.automaticRemainingDelay = 0;
            }
            const effectWasAdded = result.decision === "applied" || result.decision === "stacked";
            const animationDefinitionChanged = previousDefinition?.animation !== definition.animation ||
                previousDefinition?.temporalHidesAnim !== definition.temporalHidesAnim;
            // A non-cumulative reapply keeps the current animation running
            // unless AnimResetOnReapply explicitly asks for a restart.  New
            // stacks, expiry/removal, and authored animation changes still
            // rebuild the attached presentation.
            if (effectWasAdded || animationDefinitionChanged) {
                this.presentationRevision++;
            }
            if (result.resetAnimation) {
                this.animationRevision++;
            }
        }
        else if (effectId === this.automaticEffect?.effectId && result.decision === "ignored-zero-duration") {
            this.automaticPhase = "disabled";
            this.automaticRemainingDelay = 0;
        }
        this.pruneDefinitions();
        this.syncDynamicCloak(options.context);
        return this.copyApplyResult(result);
    }

    advance(options: {
        includeState?: boolean;
        context?: any;
    } = {}): AresAttachEffectTraitAdvanceResult {
        const previousInstances = this.instances.map(instance => ({ ...instance }));
        this.applyAnimationDamage(options.context);
        const expiredEffectIds = advanceAresAttachEffectsInPlace(this.instances);
        if (this.automaticEffect && isAresTechnoDeactivated(this.gameObject)) {
            expiredEffectIds.push(...this.expireAutomaticEffect());
        }
        this.reconcileAnimationDamageState(previousInstances, this.instances);
        if (expiredEffectIds.length) this.presentationRevision++;
        let automaticApply: AresAttachEffectApplyResult | undefined;

        if (this.automaticEffect &&
            this.automaticPhase === "active" &&
            !this.hasAutomaticInstance()) {
            const delay = safeDelay(this.automaticEffect.definition.delay);
            if (delay < 0) {
                this.automaticPhase = "disabled";
                this.automaticRemainingDelay = 0;
            }
            else {
                this.automaticPhase = "waiting-renewal";
                // The shared scheduler below processes the renewal timer
                // during this same update, matching the reference ordering.
                this.automaticRemainingDelay = delay;
            }
        }

        automaticApply = this.processAutomaticDelay(options);
        if (expiredEffectIds.length || automaticApply !== undefined) {
            this.pruneDefinitions();
        }
        this.syncDynamicCloak(options.context);
        return {
            instances: options.includeState === false ? this.instances : this.getState(),
            expiredEffectIds: [...expiredEffectIds],
            automaticApply,
        };
    }

    /** Tick entry point used by the game loop; no external state snapshot is needed. */
    advanceTick(context?: any): void {
        this.advance({ includeState: false, context });
    }

    discardOnEntry(context?: any): AresAttachEffectRemovalResult {
        const previousInstances = this.instances;
        const result = discardAresAttachEffectsOnEntry(this.instances);
        this.instances = result.instances.map(instance => ({ ...instance }));
        this.reconcileAnimationDamageState(previousInstances, this.instances);
        if (result.removedEffectIds.length) this.presentationRevision++;
        if (this.automaticEffect &&
            result.removedEffectIds.includes(this.automaticEffect.effectId)) {
            this.automaticPhase = "disabled";
            this.automaticRemainingDelay = 0;
        }
        this.pruneDefinitions();
        this.syncDynamicCloak(context);
        return {
            instances: this.getState(),
            removedEffectIds: [...result.removedEffectIds],
        };
    }

    /** Current automatic TechnoType-effect schedule for deterministic callers. */
    getAutomaticSchedule(): AresAttachEffectAutomaticSchedule {
        return {
            phase: this.automaticPhase,
            remainingDelay: this.automaticRemainingDelay,
        };
    }

    /** Active animation definitions consumed by the shared render plugin. */
    getPresentationEffects(): readonly AresAttachEffectPresentation[] {
        return this.instances.flatMap((instance) => {
            const definition = this.definitions.get(instance.effectId);
            if (!definition || !definition.animation) return [];
            return [{
                effectId: instance.effectId,
                animation: definition.animation,
                temporalHidesAnim: definition.temporalHidesAnim,
            }];
        });
    }

    /** Changes whenever an effect is applied, refreshed, stacked, or removed. */
    getPresentationRevision(): number {
        return this.presentationRevision;
    }

    /** Changes only when Ares explicitly requests an animation reset. */
    getPresentationAnimationRevision(): number {
        return this.animationRevision;
    }

    /**
     * Start the automatic TechnoType-owned effect lifecycle. A negative
     * InitialDelay follows the Antares branch that never reaches attachment;
     * positive values count down, and zero applies immediately.
     */
    spawn(
        options: {
            protectedByIronCurtainOrForceShield?: boolean;
            context?: any;
            sourcePlayer?: any;
        } = {},
    ): AresAttachEffectApplyResult | undefined {
        if (!this.automaticEffect || this.hasAutomaticInstance()) {
            if (this.automaticEffect && this.hasAutomaticInstance()) this.automaticPhase = "active";
            return undefined;
        }

        // onSpawn also fires when a limboed object re-enters the map. The
        // pending InitialDelay/Delay and a disabled lifecycle must survive
        // that transport/re-entry boundary instead of restarting.
        if (this.automaticPhase === "disabled" ||
            this.automaticPhase === "waiting-initial" ||
            this.automaticPhase === "waiting-renewal") {
            return undefined;
        }

        const initialDelay = safeDelay(this.automaticEffect.definition.initialDelay);
        if (initialDelay < 0) {
            this.automaticPhase = "disabled";
            this.automaticRemainingDelay = 0;
            return undefined;
        }
        if (initialDelay > 0) {
            this.automaticPhase = "waiting-initial";
            this.automaticRemainingDelay = initialDelay;
            return undefined;
        }

        this.automaticPhase = "waiting-initial";
        this.automaticRemainingDelay = 0;
        return this.processAutomaticDelay(options);
    }

    /**
     * Ares multiplies each active effect's four numeric modifiers in authored
     * state order. Missing or non-finite definition values use neutral 1.0.
     */
    getAggregateMultipliers(): AresAttachEffectMultipliers {
        return this.instances.reduce<AresAttachEffectMultipliers>((aggregate, instance) => {
            const definition = this.definitions.get(instance.effectId);
            if (!definition) return aggregate;
            aggregate.speed *= finiteOrOne(definition.speedMultiplier);
            aggregate.armor *= finiteOrOne(definition.armorMultiplier);
            aggregate.firepower *= finiteOrOne(definition.firepowerMultiplier);
            aggregate.rof *= finiteOrOne(definition.rofMultiplier);
            return aggregate;
        }, {
            speed: 1,
            armor: 1,
            firepower: 1,
            rof: 1,
        });
    }

    /**
     * Whether the active effect stack weakens the owning Techno.
     *
     * This is the allocation-free form of the same question the aggregate
     * multipliers answer, so a per-tick AI check does not allocate a
     * multiplier object every frame.
     */
    isWeakened(): boolean {
        for (const instance of this.instances) {
            const definition = this.definitions.get(instance.effectId);
            if (!definition) continue;
            if (finiteOrOne(definition.armorMultiplier) < 1 ||
                finiteOrOne(definition.firepowerMultiplier) < 1 ||
                finiteOrOne(definition.rofMultiplier) < 1) {
                return true;
            }
        }
        return false;
    }

    [NotifySpawn.onSpawn](_gameObject?: any, context?: any): AresAttachEffectApplyResult | undefined {
        return this.spawn({ context });
    }

    [NotifyTick.onTick](_gameObject?: any, context?: any): void {
        this.advanceTick(context);
    }

    [NotifyUnspawn.onUnspawn](gameObject: {
        limboData?: { inTransport?: boolean; containerEntry?: boolean };
        warpedOutTrait?: { isActive?(): boolean };
    }, context?: any): void {
        // DiscardOnEntry is about entering another unit or a building, not
        // every temporary map removal (for example limbo-launch weapons or
        // stored aircraft). Transport holds mark inTransport; other building
        // containers mark containerEntry. ChronoSphere limbo remains exempt.
        if ((gameObject?.limboData?.inTransport === true ||
            gameObject?.limboData?.containerEntry === true) &&
            gameObject.warpedOutTrait?.isActive?.() !== true) {
            this.discardOnEntry(context);
        }
    }

    private processAutomaticDelay(
        options: {
            protectedByIronCurtainOrForceShield?: boolean;
            context?: any;
        } = {},
    ): AresAttachEffectApplyResult | undefined {
        if (!this.automaticEffect ||
            !["waiting-initial", "waiting-renewal"].includes(this.automaticPhase)) {
            return undefined;
        }
        if (isAresTechnoDeactivated(this.gameObject)) {
            if (this.automaticRemainingDelay > 0) {
                this.automaticRemainingDelay--;
            }
            return undefined;
        }
        if (this.automaticRemainingDelay > 0) {
            this.automaticRemainingDelay--;
            return undefined;
        }

        const result = this.apply(
            this.automaticEffect.effectId,
            this.automaticEffect.definition,
            options,
        );
        if (result.decision === "blocked-by-protection") {
            // Ares retries a blocked TechnoType effect on a later update.
            this.automaticRemainingDelay = 0;
        }
        return result;
    }

    private expireAutomaticEffect(): AresAttachEffectId[] {
        if (!this.automaticEffect) return [];
        const effectId = this.automaticEffect.effectId;
        const expired: AresAttachEffectId[] = [];
        let writeIndex = 0;
        for (let readIndex = 0; readIndex < this.instances.length; readIndex++) {
            const instance = this.instances[readIndex];
            if (instance.effectId === effectId) {
                expired.push(instance.effectId);
                continue;
            }
            this.instances[writeIndex++] = instance;
        }
        this.instances.length = writeIndex;
        return expired;
    }

    private hasAutomaticInstance(): boolean {
        return this.automaticEffect !== undefined &&
            this.instances.some(instance => instance.effectId === this.automaticEffect!.effectId);
    }

    private pruneDefinitions(): void {
        const activeIds = new Set(this.instances.map(instance => instance.effectId));
        for (const effectId of this.definitions.keys()) {
            if (!activeIds.has(effectId)) this.definitions.delete(effectId);
        }
        for (const effectId of this.origins.keys()) {
            if (!activeIds.has(effectId)) this.origins.delete(effectId);
        }
        for (const effectId of this.animationDamageState.keys()) {
            if (!activeIds.has(effectId)) this.animationDamageState.delete(effectId);
        }
    }

    private applyAnimationDamage(context?: any): void {
        const applyDamage = context?.applyAresAnimationDamage;
        const getAnimation = context?.art?.getAnimation;
        if (!this.gameObject || typeof applyDamage !== "function" || typeof getAnimation !== "function") {
            return;
        }
        if (this.gameObject.isDestroyed || this.gameObject.isCrashing) return;

        const hiddenByCloak = this.gameObject.cloakableTrait?.isCloaked?.() === true;
        const occurrenceById = new Map<AresAttachEffectId, number>();
        for (const instance of this.instances) {
            const occurrence = occurrenceById.get(instance.effectId) ?? 0;
            occurrenceById.set(instance.effectId, occurrence + 1);

            const definition = this.definitions.get(instance.effectId);
            if (!definition?.animation) continue;

            const states = this.animationDamageState.get(instance.effectId) ?? [];
            const state = states[occurrence] ?? { accumulator: 0, frameAccumulator: 0 };
            states[occurrence] = state;
            this.animationDamageState.set(instance.effectId, states);
            const animation = (() => {
                try {
                    return getAnimation.call(context.art, definition.animation);
                }
                catch {
                    return undefined;
                }
            })();
            const animationDamage = parseAresAnimationDamage(
                definition.animation,
                animation?.art,
            );
            if (!animationDamage || animationDamage.damage === 0) continue;

            const hiddenByTemporal = definition.temporalHidesAnim &&
                this.gameObject.warpedOutTrait?.isActive?.() === true;
            if (hiddenByCloak || hiddenByTemporal) {
                // Cloaking/temporal removal recreates the attached animation,
                // so its animation accumulator starts from zero on re-entry.
                state.accumulator = 0;
                state.frameAccumulator = 0;
                continue;
            }

            state.frameAccumulator += animationDamage.rate / GameSpeed.BASE_TICKS_PER_SECOND;
            const framesToAdvance = Math.floor(state.frameAccumulator);
            state.frameAccumulator -= framesToAdvance;
            for (let frame = 0; frame < framesToAdvance; frame++) {
                const step = advanceAresAnimationDamage(animationDamage, state);
                state.accumulator = step.state.accumulator;
                if (step.damage !== 0) {
                    applyDamage.call(context, {
                        target: this.gameObject,
                        animation: animationDamage,
                        damage: step.damage,
                        sourcePlayer: state.sourcePlayer,
                    });
                }
            }
        }
    }

    private reconcileAnimationDamageState(
        previousInstances: readonly AresAttachEffectInstance[],
        nextInstances: readonly AresAttachEffectInstance[],
        newEffectId?: AresAttachEffectId,
        decision?: AresAttachEffectApplyResult["decision"],
        newSourcePlayer?: any,
    ): void {
        const queues = new Map<AresAttachEffectId, AresAnimationDamageRuntimeState[]>();
        const previousOccurrences = new Map<AresAttachEffectId, number>();
        for (const instance of previousInstances) {
            const occurrence = previousOccurrences.get(instance.effectId) ?? 0;
            previousOccurrences.set(instance.effectId, occurrence + 1);
            const state = this.animationDamageState.get(instance.effectId)?.[occurrence];
            const queue = queues.get(instance.effectId) ?? [];
            queue.push(state ?? { accumulator: 0, frameAccumulator: 0 });
            queues.set(instance.effectId, queue);
        }

        const nextState = new Map<AresAttachEffectId, AresAnimationDamageRuntimeState[]>();
        const nextOccurrences = new Map<AresAttachEffectId, number>();
        for (const instance of nextInstances) {
            const occurrence = nextOccurrences.get(instance.effectId) ?? 0;
            nextOccurrences.set(instance.effectId, occurrence + 1);
            const queue = queues.get(instance.effectId) ?? [];
            const state = queue.shift() ?? {
                accumulator: 0,
                frameAccumulator: 0,
                sourcePlayer: instance.effectId === newEffectId &&
                    (decision === "applied" || decision === "stacked")
                    ? newSourcePlayer
                    : undefined,
            };
            const states = nextState.get(instance.effectId) ?? [];
            states.push(state);
            nextState.set(instance.effectId, states);
        }
        this.animationDamageState = nextState;
    }

    private syncDynamicCloak(context?: any): void {
        const hasCloakSource = this.instances.some((instance) =>
            this.definitions.get(instance.effectId)?.cloakable === true);
        this.gameObject?.cloakableTrait?.setAresAttachEffectSource?.(hasCloakSource, context);
    }

    private copyApplyResult(result: AresAttachEffectApplyResult): AresAttachEffectApplyResult {
        return {
            decision: result.decision,
            instances: this.getState(),
            forceDecloak: result.forceDecloak,
            resetAnimation: result.resetAnimation,
        };
    }
}

function finiteOrOne(value: number | undefined): number {
    return value !== undefined && Number.isFinite(value) ? value : 1;
}

function safeDelay(value: number | undefined): number {
    return value !== undefined && Number.isSafeInteger(value) ? value : 0;
}
