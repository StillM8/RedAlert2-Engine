import type { IniSection } from "@/data/IniSection";

export interface PowerPlantEnhancer {
    id: string;
    plants: ReadonlySet<string>;
    amount: number;
    factor: number;
}

export function readPowerPlantEnhancer(ini: IniSection): PowerPlantEnhancer | undefined {
    const plants = new Set(ini.getArray("PowerPlantEnhancer.PowerPlants")
        .map(value => value.trim().toUpperCase()).filter(Boolean));
    if (!plants.size) return;
    const number = (key: string, fallback: number) => {
        const text = ini.getString(key).trim();
        if (!text || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) return fallback;
        const value = Number(text);
        return Number.isFinite(value) ? value : fallback;
    };
    const rawAmount = number("PowerPlantEnhancer.Amount", 0);
    const amount = Number.isInteger(rawAmount) && Math.abs(rawAmount) <= 0x7fffffff ? rawAmount : 0;
    const rounded = Math.fround(number("PowerPlantEnhancer.Factor", 1));
    const factor = Number.isFinite(rounded) ? rounded : 1;
    return amount || factor !== 1 ? {id: ini.name.toUpperCase(), plants, amount, factor} : undefined;
}

type Modifier = {factor: number; amount: number};
export type PowerPlantModifiers = ReadonlyMap<string, Modifier>;

/** Rebuild from live, owned buildings. Never serialize or accumulate ownership counts. */
export function collectPowerPlantModifiers(player: any, game: any): PowerPlantModifiers | undefined {
    if (game?.rules?.phobosEdition !== "0.4.0.2") return;
    const counts = new Map<PowerPlantEnhancer, number>();
    for (const building of player?.buildings ?? []) {
        const config = building.rules?.phobosPowerPlantEnhancer as PowerPlantEnhancer | undefined;
        if (!config || building.owner !== player || !building.isSpawned || building.isDestroyed || building.isDisposed ||
            building.warpedOutTrait?.isActive() || building.empTrait?.isUnderEMP() ||
            building.healthTrait?.health <= 0 || building.operatorTrait?.isOffline() ||
            building.poweredTrait?.isPoweredOn() === false) continue;
        counts.set(config, (counts.get(config) ?? 0) + 1);
    }
    if (!counts.size) return;
    const result = new Map<string, Modifier>();
    // A freshly restored house can enumerate its buildings in a different
    // object order. Keep float multiplication order fixed by definition ID.
    const ordered = [...counts].sort(([a], [b]) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    for (const [config, count] of ordered) {
        for (const plant of config.plants) {
            const prev = result.get(plant);
            result.set(plant, {
                factor: Math.fround((prev?.factor ?? 1) * Math.fround(Math.pow(config.factor, count))),
                amount: (prev?.amount ?? 0) + count * config.amount,
            });
        }
    }
    return result;
}

export function enhancedOutput(object: any, base: number, mods?: PowerPlantModifiers): number {
    if (!mods || !object.isBuilding?.()) return base;
    const mod = mods.get(object.name.toUpperCase());
    if (!mod) return base;
    const scaled = Math.fround(base * mod.factor);
    const total = Math.sign(scaled) * Math.round(Math.abs(scaled)) + mod.amount;
    // Out-of-range upstream integer conversions don't define a portable result.
    return Number.isInteger(total) && Math.abs(total) <= 0x7fffffff ? total : base;
}
