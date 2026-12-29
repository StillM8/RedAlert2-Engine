interface WeightIni {
    getSection(name: string): { getString(key: string): string } | undefined;
}
import type { NpatchEdition } from "./Edition";

type Triplet = readonly [number, number, number]; // hard, medium, easy

function integer(raw: string): number | undefined {
    if (!/^[+-]?\d+$/.test(raw.trim())) return undefined;
    const n = Number(raw);
    return Number.isInteger(n) && n >= -2147483648 && n <= 2147483647 ? n : undefined;
}

/** #169 section 2 item 13. Resolve the selected table once per registered building,
 * never treating a literal zero weight as missing or consuming keys from stock YR. */
export function readNpatchSpecialWeights(
    edition: NpatchEdition, ini: WeightIni, buildings: Iterable<string>,
): ReadonlyMap<string, Triplet> {
    const weights = new Map<string, Triplet>();
    if (edition !== "extended-169") return weights;
    const general = ini.getSection("General");
    if (!general) return weights;
    const slots = ["One", "Two", "Three"].map(slot => {
        const raw = general.getString("AIIonCannonSpecial" + slot + "Value");
        const values = raw.split(",").map(integer);
        if (values.length !== 3) return undefined;
        const [hard, medium, easy] = values;
        return hard !== undefined && medium !== undefined && easy !== undefined
            ? [hard, medium, easy] as const : undefined;
    });
    for (const name of buildings) {
        const selector = integer(ini.getSection(name)?.getString("AISWTargetingSpecialValue") ?? "");
        if (selector === undefined || selector < 1 || selector > 3) continue;
        const table = slots[selector - 1];
        if (table) weights.set(name, table);
    }
    return weights;
}
export function npatchSpecialWeight(
    table: Triplet | undefined, difficulty: string,
): number | undefined {
    return difficulty === "brutal" ? table?.[0] : difficulty === "normal" ? table?.[1] :
        difficulty === "easy" ? table?.[2] : undefined;
}
