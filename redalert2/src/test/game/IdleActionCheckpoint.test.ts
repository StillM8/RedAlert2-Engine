import { expect, test } from "bun:test";
import { Replay } from "@/network/gamestate/Replay";
import { IdleActionTrait } from "@/game/gameobject/trait/IdleActionTrait";
import { idleCheckpointScenario } from "@/test/helpers/IdleCheckpointScenario";

for (const tick of [1, 4, 13, 14]) {
    test(`actual infantry idle phase at tick ${tick} restores before the next PRNG draw and action`, () => {
        const g=idleCheckpointScenario();
        let h:ReturnType<typeof idleCheckpointScenario>|undefined;
        try {
            g.advance(tick);
            const boundary=g.observe(), replay=new Replay();
            replay.unserialize(g.snapshot());
            h=idleCheckpointScenario(replay);
            h.advance(35);
            expect(h.observe().idleHash).not.toBe(boundary.idleHash);
            h.restore(replay);
            expect(h.observe()).toEqual(boundary);
            h.restore(replay);
            const rows=g.advance(65);
            expect(h.advance(65)).toEqual(rows);
            expect([boundary,...rows].filter(row=>row.due).map(row=>row.tick)).toEqual([14,26,39,54]);
            g.near(); h.near();
            const walk=g.advance(145);
            expect(h.advance(145)).toEqual(walk);
            expect(walk.some(row=>row.hasTask)).toBe(true);
            expect(walk.at(-1)?.cell).toEqual([21,22]);
            expect(walk.at(-1)?.hasTask).toBe(false);
            expect(walk.some(row=>!row.hasTask && row.due)).toBe(true);
        } finally { h?.dispose(); g.dispose(); }
    }, 30000);
}

test("canonical infantry idle codec uses explicit null only for inactive countdown; rejects malformed input before mutation", () => {
    const trait=new IdleActionTrait();
    const inactive={version:1,idle:false,cooldownTicks:null,actionDueThisTick:false};
    expect(trait.captureState()).toEqual(inactive);
    const active={version:1,idle:true,cooldownTicks:6,actionDueThisTick:true};
    trait.restoreState(active);
    expect(trait.captureState()).toEqual(active);
    const bad=[undefined,[],{...active,version:2},{...active,idle:1},{...active,actionDueThisTick:null},
        ...[NaN, Infinity,-1,1.5,undefined,null,"6",Number.MAX_SAFE_INTEGER+1].map(cooldownTicks=>({...active,cooldownTicks})),
        {...inactive,cooldownTicks:0}];
    for(const malformed of bad) {
        expect(()=>trait.restoreState(malformed)).toThrow();
        expect(trait.captureState()).toEqual(active);
    }
    trait.restoreState({...active,actionDueThisTick:false});
    // The consumed-by-renderer event remains observable after resume but never
    // drives simulation. Do not change wire hashes just to restore a visual cue.
    const previous=trait.getHash();
    trait.restoreState(active);
    expect(trait.getHash()).toBe(previous);
    trait.restoreState(JSON.parse(JSON.stringify(inactive)));
    expect(trait.captureState()).toEqual(inactive);
});
