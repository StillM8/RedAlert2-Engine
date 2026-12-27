import { ObjectType } from "@/engine/type/ObjectType";
import { BuildCat } from "@/game/rules/TechnoRules";
import { BuildStatus } from "@/game/gameobject/Building";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import type { AresTechnoUnitRules } from "./AresTechnoUnitRules";

type Product = {
    cost?: number; type?: ObjectType; organic?: boolean; buildCat?: BuildCat; aresUnit?: AresTechnoUnitRules;
};

/** Ares applies the authored type multiplier to the reduction of the whole
 * house, not independently to every plant. Derive the category product from
 * current owned structures rather than caching mutable discounts on a house. */
export function resolveAresFactoryPlantCost(type: Product | undefined, house?: any, npatchEdition?: NpatchEdition): number {
    const baseCost = Number(type?.cost ?? 0);
    if (!Number.isFinite(baseCost)) return 0;
    // #169 §3.71 excludes organic vehicles from factory-plant price
    // bonuses, but not organic infantry or conventional vehicles. Both
    // sidebar quotes and committed purchase tickets use this same seam.
    if (npatchEdition === "extended-169" && type?.type === ObjectType.Vehicle && type.organic === true)
        return baseCost;
    const category = type?.type === ObjectType.Infantry ? "Infantry"
        : type?.type === ObjectType.Vehicle ? "Units"
        : type?.type === ObjectType.Aircraft ? "Aircraft"
        : type?.type === ObjectType.Building
            ? (type.buildCat === BuildCat.Combat ? "Defenses" : "Buildings")
            : undefined;
    if (!category) return baseCost;
    let houseMultiplier = 1;
    for (const plant of house?.buildings ?? []) {
        if (plant.owner !== house || !plant.isSpawned || plant.isDestroyed || plant.isDisposed ||
            plant.buildStatus !== BuildStatus.Ready) continue;
        const bonus = plant.rules?.factoryPlantBonuses?.[category];
        if (Number.isFinite(bonus)) houseMultiplier *= bonus;
    }
    const multiplier = type?.aresUnit?.other?.factoryPlantMultiplier ?? 1;
    if (houseMultiplier === 1 || multiplier === 0) return baseCost;
    const cost = baseCost * (1 - (1 - houseMultiplier) * multiplier);
    return Number.isFinite(cost) ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(cost))) : baseCost;
}
