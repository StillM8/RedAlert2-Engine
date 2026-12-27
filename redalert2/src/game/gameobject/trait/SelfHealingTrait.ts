import { fnv32aStrings } from "@/util/math";
import { VeteranAbility } from "@/game/gameobject/unit/VeteranAbility";
import { NotifyTick } from './interface/NotifyTick';
import { NotifyDamage } from './interface/NotifyDamage';
import { GameSpeed } from '@/game/GameSpeed';
import { GameObject } from '@/game/gameobject/GameObject';
import { World } from '@/game/World';
import { VeteranLevel } from '@/game/gameobject/unit/VeteranLevel';
import {
    parseAresSelfHealingRules, selectAresPromotableValue,
    type AresSelfHealingRules,
} from '@/extensions/ares/AresTechnoUnitRules';

/**
 * Number of retail frames per minute of game time. Retail YR runs at 15
 * frames per second, so a minute is 900 frames. Antares converts every
 * "minutes" style duration into frames with this factor.
 */
export const ARES_FRAMES_PER_MINUTE = GameSpeed.BASE_TICKS_PER_SECOND * 60;
const retailDefaults = parseAresSelfHealingRules({ entries: new Map() });

/**
 * Self-healing, extended with the Antares 3.0p1 `SelfHealing.*` family.
 *
 * Antares' semantics (src/Ext/Techno/Body.cpp, GetSelfHealAmount):
 *
 *  - The unit heals only when it is out of combat; `SelfHealing.CombatDelay`
 *    is the number of frames that must pass after the last damaging hit
 *    before healing resumes. A delay of 0 heals immediately.
 *  - `SelfHealing.Rate` is the healing rate in the same unit as the retail
 *    `RepairRate`: the number of minutes between two healing steps. When it
 *    is not authored the global `RepairRate` applies.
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
    constructor(private readonly requiresVeteranAbility = false) {}
    private cooldownTicks: number = 0;
    /**
     * Frames the unit must stay out of combat before it may heal again.
     * Counted down on every tick, exactly like Antares' combat timer.
     */
    private combatTicks: number = 0;
    readonly deterministicStateKey: string = "self-healing";
    captureState() {
        return { version: 1, cooldownTicks: this.cooldownTicks, combatTicks: this.combatTicks };
    }
    restoreState(value: unknown): void {
        const s = value as ReturnType<SelfHealingTrait["captureState"]> | null;
        if (!s || s.version !== 1 || !Number.isSafeInteger(s.cooldownTicks) || s.cooldownTicks < 0 ||
            !Number.isSafeInteger(s.combatTicks) || s.combatTicks < 0) {
            throw new Error("Invalid self-healing timers");
        }
        this.cooldownTicks = s.cooldownTicks;
        this.combatTicks = s.combatTicks;
    }
    getHash(): number {
        if (!this.cooldownTicks && !this.combatTicks) return 0;
        return fnv32aStrings(["self-healing", this.cooldownTicks, this.combatTicks]);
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
            this.cooldownTicks = 0;
            return;
        }
        // Still in combat: no healing at all until the delay has elapsed.
        if (this.combatTicks > 0) {
            return;
        }
        if (this.cooldownTicks <= 0) {
            const interval = this.computeCooldownTicks(world, rules);
            if (!interval) return; // no usable cadence; never turn a disabled rate into free healing
            this.cooldownTicks = interval - 1;
            this.heal(gameObject, world, rules);
        }
        else {
            this.cooldownTicks--;
        }
    }
    /**
     * Antares computes the healing interval as `rate * 900` frames, i.e. the
     * rate is in minutes just like the retail `RepairRate`. The engine ticks
     * at 15 ticks per second, so a minute is 60 * 15 ticks.
     */
    private computeCooldownTicks(world: World, rules: AresSelfHealingRules): number {
        const rate = rules.rate !== undefined
            ? rules.rate
            : world.rules.general.repair.repairRate;
        if (!Number.isFinite(rate) || rate <= 0) return 0;
        const minutes = rate;
        return Math.min(Number.MAX_SAFE_INTEGER, Math.max(1, Math.floor(ARES_FRAMES_PER_MINUTE * minutes)));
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
        const cap = Math.min(maxHitPoints, Math.max(0, Math.floor(percent * maxHitPoints)));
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
        if (this.requiresVeteranAbility && !(gameObject as any).veteranTrait?.hasVeteranAbility(VeteranAbility.SELF_HEAL)) return undefined;
        const rules = (gameObject.rules as any)?.aresUnit?.selfHealing as AresSelfHealingRules | undefined;
        // Vanilla SelfHealing=yes has no Ares section at all; use the same
        // documented amount, full-health cap and General.RepairRate fallback.
        return rules ?? retailDefaults;
    }
}
