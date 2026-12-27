import { fnv32aStrings } from "@/util/math";
import { NotifyTick } from './interface/NotifyTick';
import { NotifyDamage } from './interface/NotifyDamage';
import { GameObject } from '@/game/gameobject/GameObject';
import { World } from '@/game/World';
import { VeteranLevel } from '@/game/gameobject/unit/VeteranLevel';
import { VeteranAbility } from '@/game/gameobject/unit/VeteranAbility';
import {
    parseAresSelfHealingRules, selectAresPromotableValue,
    type AresSelfHealingRules,
} from '@/extensions/ares/AresTechnoUnitRules';

/**
 * Number of retail frames per minute of game time. Retail YR runs at 15
 * frames per second, so a minute is 900 frames. Antares converts every
 * "minutes" style duration into frames with this factor.
 */
export const ARES_FRAMES_PER_MINUTE = 900;
const retailDefaults = parseAresSelfHealingRules({ entries: new Map() });

export const SELF_HEALING_STATE_KEY = "self-healing";
export interface SelfHealingCombatState { version: 2; combatTicks: number }

/** v1 stored an incompatible, wound-relative pulse cooldown. A v2 row is
 * combat elapsed state only; exact replay provenance is checked before
 * the world restore's ordinary object-trait application. */
export function validateSelfHealingCombatState(value: unknown): SelfHealingCombatState {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw Error("Invalid self-healing combat timer state");
    }
    const state = value as Partial<SelfHealingCombatState>;
    if (Object.keys(value).length !== 2 || !Object.prototype.hasOwnProperty.call(value,"version") ||
        !Object.prototype.hasOwnProperty.call(value,"combatTicks") || state.version !== 2 ||
        !Number.isSafeInteger(state.combatTicks) || (state.combatTicks as number) < 0) {
        throw Error("Invalid self-healing combat timer v2 state");
    }
    return state as SelfHealingCombatState;
}

/**
 * Self-healing, extended with the Antares 3.0p1 `SelfHealing.*` family.
 *
 * Antares' semantics (src/Ext/Techno/Body.cpp, GetSelfHealAmount):
 *
 *  - The unit heals only when it is out of combat; `SelfHealing.CombatDelay`
 *    is the number of frames that must pass after the last damaging hit
 *    before healing is eligible again. A delay of 0 does not suppress pulses.
 *  - `SelfHealing.Rate` is the healing rate in the same unit as the retail
 *    `RepairRate`: the number of minutes between two healing steps. When it
 *    is not authored the global `RepairRate` applies. Pulses are shared
 *    simulation-frame multiples of that interval, not time since a wound.
 *  - `SelfHealing.<Rank>Amount` is the number of hit points restored per
 *    step, and `SelfHealing.<Rank>Max` is the fraction of the unit's maximum
 *    health it may recover to. Both may differ per veterancy rank.
 *  - Healing never exceeds the maximum, and the unit never heals past the
 *    cap.
 *
 * The retail behaviour (heal one hit point every `RepairRate` minutes until
 * full) is what happens when no Antares key is authored.
 */
export class SelfHealingTrait {
    /** A dormant trait installed at creation for a trainable type with a
     * rank-granted ability. Explicit SelfHealing=yes remains unconditional. */
    constructor(private readonly requiresVeteranAbility = false) {}
    /**
     * Frames the unit must stay out of combat before it may heal again.
     * Counted down on every tick, exactly like Antares' combat timer.
     */
    private combatTicks: number = 0;
    readonly deterministicStateKey = SELF_HEALING_STATE_KEY;
    captureState(): SelfHealingCombatState {
        // An elapsed fractional malformed authoring may leave a negative
        // residual in the existing tick logic; that is no longer active.
        // Positive fractional authored timers are deliberately unsupported
        // by the bounded integer checkpoint proof, not silently rounded.
        return { version: 2, combatTicks: Math.max(0,this.combatTicks) };
    }
    restoreState(value: unknown): void {
        this.combatTicks = validateSelfHealingCombatState(value).combatTicks;
    }
    getHash(): number {
        const remaining = this.captureState().combatTicks;
        return remaining ? fnv32aStrings([SELF_HEALING_STATE_KEY, 2, remaining]) : 0;
    }
    /** Current eligible type/rank authoring, not a value supplied by a save. */
    getCombatDelayForCheckpoint(gameObject: GameObject): number | undefined {
        return this.resolveRules(gameObject)?.combatDelay;
    }
    [NotifyDamage.onDamage](gameObject: GameObject, world: World): void {
        const rules = this.resolveRules(gameObject);
        if (!rules) {
            return;
        }
        if (rules.combatDelay > 0) {
            this.combatTicks = rules.combatDelay;
        }
    }
    [NotifyTick.onTick](gameObject: GameObject, world: World): void {
        if (this.combatTicks > 0) {
            this.combatTicks--;
        }
        const rules = this.resolveRules(gameObject);
        if (!rules) {
            return;
        }
        const healthTrait = gameObject.healthTrait;
        if (!healthTrait || healthTrait.health >= 100) {
            return;
        }
        // Still in combat: no healing at all until the delay has elapsed.
        if (this.combatTicks > 0) {
            return;
        }
        // Antares GetSelfHealAmount samples the global simulation frame.
        // Missing a pulse because full or still in combat does not shift
        // the schedule or accumulate a credit for a skipped heal.
        if (world.currentTick % this.computePulseInterval(world, rules) === 0) {
            this.heal(gameObject, world, rules);
        }
    }
    /**
     * Antares computes the healing interval as `rate * 900` frames, i.e. the
     * rate is in minutes just like the retail `RepairRate`. The engine ticks
     * at 15 ticks per second, so a minute is 60 * 15 ticks.
     */
    private computePulseInterval(world: World, rules: AresSelfHealingRules): number {
        const rate = rules.rate !== undefined
            ? rules.rate
            : world.rules.general.repair.repairRate;
        const minutes = Number.isFinite(rate) && rate > 0 ? rate : 0;
        return Math.max(1, Math.floor(ARES_FRAMES_PER_MINUTE * minutes));
    }
    private heal(gameObject: GameObject, world: World, rules: AresSelfHealingRules): void {
        const healthTrait = gameObject.healthTrait;
        const maxHitPoints = healthTrait.getMaxHitPoints();
        if (maxHitPoints <= 0) {
            return;
        }
        const rank = this.resolveRank(gameObject);
        const amount = selectAresPromotableValue(rules.amount, rank);
        if (amount <= 0) {
            return;
        }
        const percent = selectAresPromotableValue(rules.max, rank);
        const cap = Math.min(maxHitPoints, Math.max(1, Math.floor(percent * maxHitPoints) + 1));
        const current = healthTrait.getHitPoints();
        if (current >= cap) {
            return;
        }
        healthTrait.healBy(Math.min(amount, cap - current), gameObject, world);
    }
    private resolveRank(gameObject: GameObject): VeteranLevel | number {
        const level = (gameObject as any).veteranTrait?.veteranLevel;
        if (typeof level === "number") {
            return level;
        }
        return VeteranLevel.None;
    }
    private resolveRules(gameObject: GameObject): AresSelfHealingRules | undefined {
        if (this.requiresVeteranAbility && !(gameObject as any).veteranTrait?.hasVeteranAbility(VeteranAbility.SELF_HEAL)) {
            return undefined;
        }
        const rules = (gameObject.rules as any)?.aresUnit?.selfHealing as AresSelfHealingRules | undefined;
        // Stock type-level or earned SELF_HEAL uses the documented default
        // amount, full cap and General.RepairRate if no Ares fields exist.
        return rules ?? retailDefaults;
    }
}
