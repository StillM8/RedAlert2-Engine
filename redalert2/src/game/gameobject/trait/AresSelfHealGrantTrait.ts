import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { GameObject } from "@/game/gameobject/GameObject";
import { World } from "@/game/World";
import { GameSpeed } from "@/game/GameSpeed";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { selectAresPromotableValue } from "@/extensions/ares/AresTechnoUnitRules";
import {
    resolveAresSelfHealGrant,
    type AresSelfHealGlobalGrantRules,
} from "@/extensions/ares/AresSelfHeal";

/**
 * Ares self-heal grants.
 *
 * A unit garrisoned in a building that grants self-heal heals there without
 * needing the unit's own `SelfHealing=yes` flag. The grant comes from the
 * building's own `InfantryGainSelfHeal` / `UnitsGainSelfHeal` keys or from
 * the `[General]` list of granting buildings.
 */
export class AresSelfHealGrantTrait {
    private gameObject: GameObject;
    constructor(gameObject: GameObject) {
        this.gameObject = gameObject;
    }
    [NotifyTick.onTick](building: GameObject, world: World): void {
        const grant = resolveAresSelfHealGrant(
            building.rules as any,
            (world.rules.general.aresGeneral?.selfHeal as AresSelfHealGlobalGrantRules | undefined),
        );
        if (!grant) {
            return;
        }
        const garrison = building.garrisonTrait?.units;
        if (!Array.isArray(garrison) || !garrison.length) {
            return;
        }
        const rate = this.resolveRate(building, world, grant);
        if (!Number.isFinite(rate) || rate <= 0) {
            return;
        }
        const ticksPerStep = Math.max(1, Math.floor(GameSpeed.BASE_TICKS_PER_SECOND * rate * 60));
        const cooldown = (building as any).aresSelfHealGrantCooldownTicks ?? 0;
        if (cooldown > 0) {
            (building as any).aresSelfHealGrantCooldownTicks = cooldown - 1;
            return;
        }
        (building as any).aresSelfHealGrantCooldownTicks = ticksPerStep - 1;
        for (const unit of garrison) {
            this.healUnit(unit, building, world, grant);
        }
    }
    /**
     * The healing rate of the grant. The global `InfantrySelfHealRate` or
     * `UnitsSelfHealRate` applies, and a type's own `SelfHealing.Rate` may
     * only exceed it when `AllowSelfHealRate` is set.
     */
    private resolveRate(
        building: GameObject,
        world: World,
        grant: { infantryRate?: number; unitsRate?: number },
    ): number {
        const general = world.rules.general.aresGeneral?.selfHeal;
        const globalRate = grant.infantryRate ?? general?.infantryRate ?? general?.unitsRate;
        if (globalRate === undefined) {
            return 0;
        }
        return globalRate;
    }
    private healUnit(
        unit: GameObject,
        building: GameObject,
        world: World,
        grant: {
            infantry: boolean;
            units: boolean;
            amount: { rookie: number; veteran: number; elite: number };
            max: { rookie: number; veteran: number; elite: number };
        },
    ): void {
        const healthTrait = unit.healthTrait;
        if (!healthTrait) {
            return;
        }
        const isInfantry = unit.isInfantry?.() === true;
        if (isInfantry ? !grant.infantry : !grant.units) {
            return;
        }
        const maxHitPoints = healthTrait.getMaxHitPoints();
        if (maxHitPoints <= 0 || healthTrait.health >= 100) {
            return;
        }
        const rank = (unit as any).veteranTrait?.veteranLevel ?? VeteranLevel.None;
        const amount = selectAresPromotableValue(grant.amount, rank);
        if (amount <= 0) {
            return;
        }
        const percent = selectAresPromotableValue(grant.max, rank);
        const cap = Math.min(maxHitPoints, Math.max(1, Math.floor(percent * maxHitPoints) + 1));
        const current = healthTrait.getHitPoints();
        if (current >= cap) {
            return;
        }
        healthTrait.healBy(Math.min(amount, cap - current), building, world);
    }
}
