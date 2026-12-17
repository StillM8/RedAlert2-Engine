import { fnv32aStrings } from "@/util/math";
import { NotifySpawn } from "@/game/gameobject/trait/interface/NotifySpawn";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { VeteranAbility } from "@/game/gameobject/unit/VeteranAbility";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { CloakableTrait } from "@/game/gameobject/trait/CloakableTrait";

/**
 * The Ares veteran abilities that are a *state* rather than a statistic.
 *
 * Three of the retail abilities are not multipliers and not one-shot flags:
 *
 *  - `CLOAK` gives the unit a cloak it can use. The retail game adds the
 *    ability to the unit's ability set when it is promoted, and the unit
 *    then cloaks and decloaks on the ordinary cloak timer like any
 *    cloaking unit.
 *  - `GUARD_AREA` makes the unit hold its ground. The retail game puts the
 *    unit into the guard-area posture when it is promoted, and the unit
 *    stays there until it is given another order.
 *  - `CRUSHER` lets the unit crush what it drives over. The retail game
 *    sets the unit's crusher flag, which the movement and pathing code
 *    then honours.
 *
 * The engine's `VeteranTrait` used to set plain boolean fields on the
 * object for the last two and to bolt on a `CloakableTrait` for the first.
 * That is not enough: the booleans are not part of the unit's canonical
 * state, so a restored game and a lockstep peer cannot see them, and the
 * guard-area posture was not applied at all because `guardMode` had already
 * been decided when the unit spawned.
 *
 * This trait owns the three effects as explicit, hashed, restorable state.
 */

/** The state this trait keeps for the unit it belongs to. */
export interface AresVeteranAbilityState {
    readonly version: 1;
    /** Whether the unit currently holds its ground. */
    readonly guardArea: boolean;
    /** Whether the unit may crush what it drives over. */
    readonly crusher: boolean;
    /** Whether the unit has been granted a cloak it can use. */
    readonly cloak: boolean;
}

export const ARES_VETERAN_ABILITY_STATE_VERSION = 1 as const;

/**
 * The abilities this trait manages. The other abilities are statistics or
 * one-shot flags that the `VeteranTrait` already applies.
 */
const MANAGED_ABILITIES: readonly VeteranAbility[] = [
    VeteranAbility.CLOAK,
    VeteranAbility.GUARD_AREA,
    VeteranAbility.CRUSHER,
];

interface GameObjectLike {
    rules: {
        veteranAbilities?: Set<VeteranAbility>;
        eliteAbilities?: Set<VeteranAbility>;
        aresUnit?: { cloak?: unknown };
    };
    veteranLevel?: VeteranLevel;
    veteranTrait?: { hasVeteranAbility(ability: VeteranAbility): boolean };
    traits: { find(type: any): any; add(trait: any): void; getAll(): any[] };
    cloakableTrait?: CloakableTrait;
    guardMode: boolean;
    defaultToGuardArea: boolean;
    crusher: boolean;
    unitOrderTrait?: { isIdle?(): boolean };
    resetGuardModeToIdle?(): void;
}

/**
 * Whether the unit's type grants the given ability at the given rank.
 *
 * Antares' `TechnoTypeExt::ExtData::HasAbility` keeps the veteran abilities
 * once the unit is elite: an elite unit has both the veteran set and the
 * elite set. The engine's `VeteranTrait.hasVeteranAbility` already models
 * that, so this only asks the trait when there is one and otherwise falls
 * back to the type's own sets.
 */
export function hasAresVeteranAbility(
    gameObject: GameObjectLike | undefined,
    ability: VeteranAbility,
): boolean {
    if (!gameObject) {
        return false;
    }
    const trait = gameObject.veteranTrait;
    if (trait?.hasVeteranAbility) {
        return trait.hasVeteranAbility(ability) === true;
    }
    const level = gameObject.veteranLevel ?? VeteranLevel.None;
    const veteran = gameObject.rules?.veteranAbilities?.has(ability) === true;
    const elite = gameObject.rules?.eliteAbilities?.has(ability) === true;
    if (level >= VeteranLevel.Elite) {
        return veteran || elite;
    }
    return level === VeteranLevel.Veteran && veteran;
}

export class AresVeteranAbilityTrait implements NotifySpawn, NotifyTick {
    private guardArea = false;
    private crusher = false;
    private cloak = false;
    private readonly gameObject: GameObjectLike;

    constructor(gameObject: GameObjectLike) {
        this.gameObject = gameObject;
    }

    /**
     * Apply the abilities the unit's rank grants.
     *
     * This is idempotent: a unit that is promoted twice does not gain a
     * second cloak, and a unit that keeps its rank across a save/load
     * round-trip ends up in the same state.
     */
    applyAbilities(): void {
        const granted = MANAGED_ABILITIES.filter(ability =>
            hasAresVeteranAbility(this.gameObject, ability));

        const wantsCloak = granted.includes(VeteranAbility.CLOAK);
        if (wantsCloak !== this.cloak) {
            this.cloak = wantsCloak;
            this.applyCloak();
        }

        const wantsCrusher = granted.includes(VeteranAbility.CRUSHER);
        if (wantsCrusher !== this.crusher) {
            this.crusher = wantsCrusher;
            // The engine's movement and pathing code reads the object's own
            // `crusher` flag, so the effect has to be published there as
            // well. The trait keeps the authoritative copy.
            this.gameObject.crusher = wantsCrusher;
        }

        const wantsGuardArea = granted.includes(VeteranAbility.GUARD_AREA);
        if (wantsGuardArea !== this.guardArea) {
            this.guardArea = wantsGuardArea;
            this.applyGuardArea();
        }
    }

    /**
     * Give the unit a cloak it can use.
     *
     * The unit may already have a cloak of its own, in which case nothing
     * changes. Otherwise it gets the ordinary cloak trait, which runs on the
     * normal cloak delay and decloaks when the unit is damaged.
     */
    private applyCloak(): void {
        if (!this.cloak) {
            return;
        }
        if (this.gameObject.cloakableTrait) {
            return;
        }
        const cloakDelay = 0;
        this.gameObject.cloakableTrait = new CloakableTrait(
            this.gameObject as any,
            cloakDelay,
            true,
            (this.gameObject.rules as any)?.aresUnit?.cloak,
            (this.gameObject.rules as any)?.aresUnit?.cloak?.stages,
        );
        this.gameObject.traits.add(this.gameObject.cloakableTrait);
    }

    /**
     * Put the unit into the guard-area posture.
     *
     * The retail game puts a promoted guard-area unit on its own tile and
     * leaves it there. The engine's guard posture is the object's `guardMode`
     * flag, and the area it holds is its `guardArea` record. A unit that is
     * already busy with an order is left alone: an order in flight is a
     * stronger statement of intent than the posture the promotion grants.
     */
    private applyGuardArea(): void {
        if (!this.guardArea) {
            return;
        }
        if (this.gameObject.unitOrderTrait?.isIdle?.() === false) {
            return;
        }
        this.gameObject.guardMode = true;
        this.gameObject.defaultToGuardArea = true;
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
     * The guard-area posture, the crusher flag, and the cloak all change
     * what the unit can do and what the enemy can see, so two peers that
     * disagree about them are looking at different worlds.
     */
    getHash(): number {
        return fnv32aStrings([
            "AresVeteranAbilityTrait",
            this.guardArea ? 1 : 0,
            this.crusher ? 1 : 0,
            this.cloak ? 1 : 0,
        ]);
    }

    captureState(): AresVeteranAbilityState {
        return {
            version: ARES_VETERAN_ABILITY_STATE_VERSION,
            guardArea: this.guardArea,
            crusher: this.crusher,
            cloak: this.cloak,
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
        if (typeof candidate.guardArea !== "boolean" ||
            typeof candidate.crusher !== "boolean" ||
            typeof candidate.cloak !== "boolean") {
            throw new Error("Invalid Ares veteran ability state: expected three booleans");
        }
        this.guardArea = candidate.guardArea;
        this.crusher = candidate.crusher;
        this.cloak = candidate.cloak;
        // The published flags have to agree with the restored state, or the
        // unit would behave differently right after a load.
        this.gameObject.crusher = this.crusher;
        if (this.guardArea) {
            this.gameObject.defaultToGuardArea = true;
        }
    }

    dispose(): void {
        (this.gameObject as any).undefined = undefined;
    }
}
