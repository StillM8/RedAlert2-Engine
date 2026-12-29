import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { GameObject } from "@/game/gameobject/GameObject";
import { World } from "@/game/World";
import { GameSpeed } from "@/game/GameSpeed";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { VeteranAbility } from "@/game/gameobject/unit/VeteranAbility";
import { BuildStatus } from "@/game/gameobject/BuildStatus";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { DockableTrait } from "@/game/gameobject/trait/DockableTrait";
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
        this.applyNpatchTechAircraftRepair(building, world, grant.units);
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
    /** #169 B32, ordinary captured tech-machine-shop grant. This is the
     * owner's free native unit-heal pulse, not the dock repair clock or
     * the independent Ares garrison healing operation. */
    private applyNpatchTechAircraftRepair(building: GameObject, world: World, unitsGrant: boolean): void {
        const owner = building.owner, rules = building.rules;
        if (world.rules?.npatchEdition !== "extended-169" || !unitsGrant ||
            !building.isSpawned || building.isDestroyed || building.isDisposed ||
            building.buildStatus !== BuildStatus.Ready || owner?.isCombatant?.() !== true ||
            owner.defeated || owner.resigned || rules.techLevel !== -1 ||
            rules.capturable !== true || rules.needsEngineer !== true || rules.power !== 0 ||
            building.factoryTrait || building.unitRepairTrait || building.unitReloadTrait ||
            building.garrisonTrait || building.hospitalTrait || building.armedTrait ||
            building.warpedOutTrait?.isActive() || building.empTrait?.isUnderEMP?.()) return;

        const originIndex = building.initialReturnOwnerIndex;
        const origin = Number.isSafeInteger(originIndex) && originIndex >= 0
            ? world.playerList?.getAll?.()[originIndex] : undefined;
        if (!origin || origin === owner || origin.playerListIndex !== originIndex ||
            !origin.isNeutral || origin.country?.isMultiplayerPassive !== true ||
            origin.country?.id !== building.initialFactoryOwnerId) return;

        // Only explicit positive native timing/amount authoring is qualified.
        // The shared global frame is already deterministic; no wound/capture
        // relative timer, attached state or checkpoint extension is minted.
        const ini = world.rules.getIni?.();
        if (!ini || ini.getSection(building.name)?.getString("UnitsGainSelfHeal").trim() !== "1") return;
        const general = ini.getSection("General");
        const positiveInteger = (key: string): number | undefined => {
            const authored = general?.getString(key).trim() ?? "";
            const value = Number(authored);
            return /^\d+$/.test(authored) && Number.isSafeInteger(value) && value > 0 ? value : undefined;
        };
        const frames = positiveInteger("SelfHealUnitFrames"), amount = positiveInteger("SelfHealUnitAmount");
        if (frames === undefined || amount === undefined || world.currentTick % frames !== 0) return;

        const owned = owner.getOwnedObjects(true);
        // Native multiplicity / other unit grants are not qualified in this
        // slice. Never sum or choose between multiple live owner providers.
        const providers = owned.filter((obj: any) => obj.isBuilding?.() && obj.owner === owner &&
            obj.isSpawned && !obj.isDestroyed && !obj.isDisposed && obj.buildStatus === BuildStatus.Ready &&
            (resolveAresSelfHealGrant(obj.rules, world.rules.general.aresGeneral?.selfHeal)?.units ||
                Number(ini.getSection(obj.name)?.getString("UnitsGainSelfHeal")) > 0));
        if (providers.length !== 1 || providers[0] !== building) return;

        for (const unit of owned.slice().sort((a:any,b:any)=>a.id-b.id)) {
            if (!unit.isAircraft?.() || unit.owner !== owner || !unit.isSpawned || unit.isDestroyed ||
                unit.isDisposed || unit.isCrashing || unit.limboData || unit.rules.missileSpawn ||
                unit.rules.spawned || unit.missileSpawnTrait || unit.spawnLinkTrait ||
                unit.rules.organic || unit.rules.selfHealing || unit.carryallTrait ||
                unit.veteranTrait?.hasVeteranAbility?.(VeteranAbility.SELF_HEAL) ||
                unit.warpedOutTrait?.isActive() || unit.parasiteableTrait?.isInfested() ||
                unit.traits?.find(DockableTrait)?.dock || ini.getSection(unit.name)?.has("SelfHealGainType") ||
                (unit.zone !== ZoneType.Air && unit.zone !== ZoneType.Ground)) continue;
            const health = unit.healthTrait;
            if (!health) continue;
            const missing = health.getMaxHitPoints() - health.getHitPoints();
            if (missing > 0) health.healBy(Math.min(amount, missing), building, world);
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
