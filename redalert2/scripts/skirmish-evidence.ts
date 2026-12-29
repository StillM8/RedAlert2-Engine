/** Evidence from the simulation, not just the presence of a canvas. Production
 * counters are cumulative, so starting units, MCV deployment, credits changing
 * or objects belonging to the human cannot satisfy the AI production gates. */
export interface CombatantSample {
    slot: number;
    ai: boolean;
    buildings: number;
    units: number;
    buildingsBuilt: number;
    unitsBuilt: number;
}
export type SkirmishSample = { missing: true } | {
    tick: number;
    hash: number;
    objects: number;
    perPlayer: CombatantSample[];
};

export function assessSkirmish(samples: readonly SkirmishSample[], pageErrors: readonly string[] = []): string[] {
    const failures = new Set<string>();
    if (pageErrors.length) failures.add(`Uncaught browser errors: ${pageErrors.length}.`);
    if (samples.length < 2) failures.add("At least two snapshots are required.");
    const present = samples.filter((s): s is Exclude<SkirmishSample, { missing: true }> => !("missing" in s));
    if (present.length !== samples.length) failures.add("The running game disappeared.");
    if (!present.length) return [...failures];
    const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
    for (const [i, s] of present.entries()) {
        if (!count(s.tick) || !count(s.hash) || !count(s.objects) || !s.objects)
            failures.add("No usable world, tick or fingerprint.");
        if (i && s.tick <= present[i - 1].tick) failures.add("The simulation tick stalled or went backwards.");
        if (!s.perPlayer.some(p => p.ai) || !s.perPlayer.some(p => !p.ai))
            failures.add("The skirmish does not contain both a human and an AI combatant.");
        if (new Set(s.perPlayer.map(p => p.slot)).size !== s.perPlayer.length || s.perPlayer.some(p =>
            ![p.slot, p.buildings, p.units, p.buildingsBuilt, p.unitsBuilt].every(count)))
            failures.add("Combatant identity or production counters are unavailable.");
    }
    if (new Set(present.map(s => s.hash)).size < 2) failures.add("The simulation fingerprint did not change.");
    const production = present[0].perPlayer.filter(p => p.ai).map(initial => {
        const later = present.slice(1).flatMap(s => s.perPlayer.filter(p => p.ai && p.slot === initial.slot));
        return { base: later.some(p => p.buildings > 0 && p.buildingsBuilt > initial.buildingsBuilt),
            army: later.some(p => p.units > 0 && p.unitsBuilt > initial.unitsBuilt) };
    });
    if (!production.some(p => p.base && p.army))
        failures.add("No single AI placed a new building and produced a new unit during observation.");
    return [...failures];
}
