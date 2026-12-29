import { fnv32aStrings } from "@/util/math";
import { NotifySpawn } from "@/game/gameobject/trait/interface/NotifySpawn";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { VeteranAbility } from "@/game/gameobject/unit/VeteranAbility";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import {
    hasAresVeteranAbility,
    isAresCrusher,
    resolveAresVeteranAbilityState,
    type AresVeteranAbilityState,
} from "@/extensions/ares/AresVeteranAbilities";

/**
 * The Ares veteran abilities that are a state rather than a statistic.
 *
 * Three of the retail abilities are neither multipliers nor one-shot flags:
 *
 *  - `CLOAK` gives the unit a cloak it can use.
 *  - `GUARD_AREA` makes the unit hold its ground.
 *  - `CRUSHER` lets the unit crush what it drives over.
 *
 * The engine's `VeteranTrait` grants the cloak by bolting a
 * `CloakableTrait` onto the unit, and it used to grant the other two by
 * writing plain boolean fields onto the unit. That is not enough:
 *
 *  - the booleans were not part of the unit's canonical state, so a
 *    restored game and a lockstep peer could not see them, and
 *  - the guard-area posture was never applied, because `guardMode` had
 *    already been decided when the unit spawned, so the ability had no
 *    runtime effect at all.
 *
 * This trait owns the guard-area and crusher state, applies it, and keeps
 * it in the unit's canonical fingerprint. The cloak stays with the
 * `VeteranTrait`, which already creates the `CloakableTrait`; this trait
 * only observes it, so the two never fight over the same state.
 */

export const ARES_VETERAN_ABILITY_STATE_VERSION = 1 as const;

/** The versioned state this trait keeps for the unit it belongs to. */
export interface AresVeteranAbilityTraitState {
    readonly version: typeof ARES_VETERAN_ABILITY_STATE_VERSION;
    /** Whether the unit currently holds its ground. */
    readonly guardArea: boolean;
    /** Whether the unit may crush what it drives over. */
    readonly crusher: boolean;
}

interface GameObjectLike {
    rules: {
        veteranAbilities?: Set<VeteranAbility>;
        eliteAbilities?: Set<VeteranAbility>;
        crusher?: boolean;
    };
    veteranLevel?: VeteranLevel;
    veteranTrait?: { hasVeteranAbility?(ability: VeteranAbility): boolean };
    traits: { find(type: any): any; add(trait: any): void; getAll(): any[] };
    cloakableTrait?: unknown;
    guardMode: boolean;
    defaultToGuardArea: boolean;
    crusher: boolean;
    unitOrderTrait?: { isIdle?(): boolean };
    resetGuardModeToIdle?(): void;
}

export class AresVeteranAbilityTrait implements NotifySpawn, NotifyTick {
    readonly deterministicStateKey: string = "AresVeteranAbilityTrait";
    private guardArea = false;
    private crusher = false;
    private readonly gameObject: GameObjectLike;

    constructor(gameObject: GameObjectLike) {
        this.gameObject = gameObject;
    }

    /**
     * Apply the abilities the unit's rank grants.
     *
     * The state is derived from the unit's rank, so this is idempotent: a
     * unit that is promoted twice does not gain a second guard area, and a
     * unit that keeps its rank across a save/load round trip ends up in
     * the same state.
     */
    applyAbilities(): void {
        const derived = resolveAresVeteranAbilityState(this.gameObject);

        // The crusher flag is published on the unit because the movement and
        // the pathing code read it from there. The type's own `Crusher` key
        // is honoured as well, so a type that is a crusher keeps being one
        // whatever its rank.
        const wantsCrusher = derived.crusher || isAresCrusher(this.gameObject);
        if (wantsCrusher !== this.crusher) {
            this.crusher = wantsCrusher;
            this.gameObject.crusher = wantsCrusher;
        }

        if (derived.guardArea !== this.guardArea) {
            this.guardArea = derived.guardArea;
            this.applyGuardArea();
        }
    }

    /**
     * Put the unit into the guard-area posture.
     *
     * The retail game puts a promoted guard-area unit on its own tile and
     * leaves it there. The engine's guard posture is the unit's `guardMode`
     * flag, and the area it holds is its `guardArea` record.
     *
     * A unit that is already busy with an order is left alone: an order in
     * flight is a stronger statement of intent than the posture the
     * promotion grants, and moving a unit that has been given an order
     * would take the order away from it.
     */
    private applyGuardArea(): void {
        if (!this.guardArea) {
            return;
        }
        this.gameObject.defaultToGuardArea = true;
        if (this.gameObject.unitOrderTrait?.isIdle?.() === false) {
            return;
        }
        this.gameObject.guardMode = true;
    }

    /**
     * Whether the unit currently holds its ground.
     */
    isGuardArea(): boolean {
        return this.guardArea;
    }

    /**
     * Whether the unit may crush what it drives over.
     */
    isCrusher(): boolean {
        return this.crusher;
    }

    /**
     * Whether the unit has been granted a cloak it can use.
     *
     * The cloak itself belongs to the `VeteranTrait`, which creates the
     * `CloakableTrait`. This trait only reports it, so the two never fight
     * over the same state.
     */
    hasCloak(): boolean {
        return hasAresVeteranAbility(this.gameObject, VeteranAbility.CLOAK);
    }

    [NotifySpawn.onSpawn](): void {
        this.applyAbilities();
    }

    /**
     * Keep the effects in step with the rank.
     *
     * A unit can be promoted, demoted by a mind control, or restored from a
     * snapshot, so the abilities are re-evaluated every tick. The tick is
     * cheap: it is a handful of set lookups.
     */
    [NotifyTick.onTick](): void {
        this.applyAbilities();
    }

    /**
     * The trait's contribution to the canonical fingerprint.
     *
     * The guard-area posture and the crusher flag change what the unit can
     * do and what it does to the world, so two peers that disagree about
     * them are looking at different worlds.
     */
    getHash(): number {
        return fnv32aStrings([
            "AresVeteranAbilityTrait",
            this.guardArea ? 1 : 0,
            this.crusher ? 1 : 0,
        ]);
    }

    captureState(): AresVeteranAbilityTraitState {
        return {
            version: ARES_VETERAN_ABILITY_STATE_VERSION,
            guardArea: this.guardArea,
            crusher: this.crusher,
        };
    }

    /**
     * Restores the state only after the payload validates. An invalid
     * payload throws instead of mutating, so a corrupt snapshot cannot
     * leave the trait half-restored.
     */
    restoreState(state: unknown): void {
        if (typeof state !== "object" || state === null) {
            throw new Error("Invalid Ares veteran ability state: expected an object");
        }
        const candidate = state as Record<string, unknown>;
        if (candidate.version !== ARES_VETERAN_ABILITY_STATE_VERSION) {
            throw new Error(`Unsupported Ares veteran ability state version: ${String(candidate.version)}`);
        }
        if (typeof candidate.guardArea !== "boolean" || typeof candidate.crusher !== "boolean") {
            throw new Error("Invalid Ares veteran ability state: expected two booleans");
        }
        this.guardArea = candidate.guardArea;
        this.crusher = candidate.crusher;
        // The published flags have to agree with the restored state, or the
        // unit would behave differently right after a load.
        this.gameObject.crusher = this.crusher;
        if (this.guardArea) {
            this.gameObject.defaultToGuardArea = true;
            this.gameObject.guardMode = true;
        }
    }

    dispose(): void {
        (this.gameObject as any).undefined = undefined;
    }
}
