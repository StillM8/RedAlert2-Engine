// Ares difficulty vectors always use hard, middle, easy order. Normal is a
// built-in bot profile, not the local lobby enum's numeric value (4).
export function aresPlanDifficultyIndex(id: string | undefined): number | undefined {
    switch (id) {
        case "brutal": return 0;
        case "normal": return 1;
        case "easy": return 2;
    }
}

type PlanType = { name: string; constructionYard?: boolean; aiBasePlanningSideId?: string; aresBuilding?: {
    aiBuildCounts?: readonly number[]; aiExtraCounts?: readonly number[];
}};
/** Roll once as the skirmish bot starts, in deterministic rules registry order.
 * Structure and armory missions share the result; no priority scan rolls again.
 * Costs, prerequisites, build limits and placement remain ordinary game rules. */
export function makeAresAiBuildCounts(types: Iterable<PlanType>, difficulty: string | undefined,
    roll: (min: number, max: number) => number, sideId?: string): ReadonlyMap<string, number> {
    const counts = new Map<string, number>();
    const index = aresPlanDifficultyIndex(difficulty);
    if (index === undefined) return counts;
    for (const type of types) {
        if (type.aiBasePlanningSideId && sideId &&
            type.aiBasePlanningSideId.toLowerCase() !== sideId.toLowerCase()) continue;
        const base = type.aresBuilding?.aiBuildCounts?.[index];
        if (base === undefined || type.constructionYard || counts.has(type.name)) continue;
        const maxExtra = Math.max(0, type.aresBuilding?.aiExtraCounts?.[index] ?? 0);
        counts.set(type.name, Math.max(1, base) + (maxExtra > 0 ? roll(0, maxExtra) : 0));
    }
    return counts;
}

/** Recheck at issue/placement as the mission request may be a few ticks old. */
export function aresBuildCountReached(counts: ReadonlyMap<string, number>, type: string,
    game: {getVisibleUnits(player: string, type: "self", predicate: (r: {name:string}) => boolean): unknown[]},
    player: string): boolean {
    const cap = counts.get(type);
    return cap !== undefined && game.getVisibleUnits(player, "self", r => r.name === type).length >= cap;
}
