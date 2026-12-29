import { describe, expect, test } from "bun:test";
import { assessSkirmish, type CombatantSample, type SkirmishSample } from "../../../scripts/skirmish-evidence";

const ai: CombatantSample = { slot: 1, ai: true, buildings: 1, units: 5, buildingsBuilt: 0, unitsBuilt: 0 };
const human = { ...ai, slot: 0, ai: false };
const snap = (tick: number, players = [human, ai], hash = tick * 17): SkirmishSample =>
    ({ tick, hash, objects: 40, perPlayer: players });
const progressed = { ...ai, buildingsBuilt: 1, unitsBuilt: 1 };

describe("browser skirmish decision", () => {
    test("same opponent constructs and trains even when starting assets were lost", () => {
        expect(assessSkirmish([snap(12), snap(75, [human, { ...ai, buildingsBuilt: 1 }]),
            snap(120, [human, { ...progressed, units: 1 }])])).toEqual([]);
    });
    test("rejects a missing game, no samples, or a screenshot of a single tick", () => {
        for (const s of [[], [snap(1)], [snap(1), { missing: true }]] as SkirmishSample[][])
            expect(assessSkirmish(s).length).toBeGreaterThan(0);
    });
    test("rejects frozen, reversed, empty, or invalid state", () => {
        for (const later of [snap(1, [human, progressed], 19), snap(0, [human, progressed]),
            snap(4, [human, progressed], 17), snap(2, [human, progressed], NaN),
            { ...snap(3), objects: 0 } as SkirmishSample])
            expect(assessSkirmish([snap(1), later]).length).toBeGreaterThan(0);
    });
    test("time, starting armies, and human production cannot stand in for an AI", () => {
        for (const people of [[human], [ai], [human, ai], [{ ...human, buildingsBuilt: 2, unitsBuilt: 2 }, ai],
            [human, { ...progressed, buildings: 0 }], [human, { ...progressed, units: 0 }]])
            expect(assessSkirmish([snap(1), snap(9, people)]).length).toBeGreaterThan(0);
    });
    test("different AI slots cannot jointly satisfy one AI’s evidence", () => {
        const other = { ...ai, slot: 2 };
        expect(assessSkirmish([snap(1, [human, ai, other]), snap(3, [human,
            { ...ai, buildingsBuilt: 1 }, { ...other, unitsBuilt: 1 }])]).length).toBeGreaterThan(0);
    });
    test("bad counters, duplicate identity, and page exceptions fail the run", () => {
        const ok = [snap(1), snap(8, [human, progressed])];
        expect(assessSkirmish(ok, ["error"])).not.toEqual([]);
        for (const p of [{ ...progressed, slot: 0 }, { ...progressed, unitsBuilt: NaN }])
            expect(assessSkirmish([ok[0], snap(8, [human, p])])).not.toEqual([]);
    });
});
