import type { NpatchEdition } from "./Edition";

export interface NpatchCyclicGattling {
    /** Cumulative upper counter bounds of the normal weapon stages. */
    regular?: readonly number[];
    /** Cumulative upper bounds of the elite stages, when authored. */
    elite?: readonly number[];
}

interface GattlingRules {
    isGattling?: boolean;
    weaponStages?: number;
    weaponCount?: number;
    ini?: {
        getBool(key: string, fallback?: boolean): boolean;
        getNumber(key: string, fallback?: number): number;
    };
}

/** NPatch Extended #169 F06. The tag belongs to the selected edition, not
 * an alias that silently enables the independently implemented Ares cycle.
 *
 * A complete, increasing authored Stage/EliteStage table supplies the upper
 * counter bounds. Missing/malformed tables use the existing engine timing;
 * this avoids propagating zero/NaN/negative cycle lengths into a match.
 */
export function readNpatchCyclicGattling(
    edition: NpatchEdition | undefined, rules: GattlingRules,
): NpatchCyclicGattling | undefined {
    if (edition !== "extended-169" || !rules.isGattling ||
        !rules.ini?.getBool("IsCyclicGattling", false)) {
        return undefined;
    }
    const count = rules.weaponStages;
    if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 1 ||
        count > Math.floor((rules.weaponCount ?? 0) / 2)) {
        return {};
    }
    const table = (prefix: string): readonly number[] | undefined => {
        const values: number[] = [];
        for (let i = 1; i <= count; i++) {
            const value = rules.ini!.getNumber(prefix + i, Number.NaN);
            if (!Number.isSafeInteger(value) || value <= (values.at(-1) ?? 0)) return undefined;
            values.push(value);
        }
        return values;
    };
    return { regular: table("Stage"), elite: table("EliteStage") };
}
