import { describe, expect, test } from "bun:test";
import {
    advanceAresParticleLifecycle,
    createAresParticleLifecycleState,
} from "@/extensions/ares/AresParticleLifecycle";

describe("Ares particle lifecycle model", () => {
    test("honors StartStateAI, StateAIAdvance, and DeleteOnStateLimit for gas", () => {
        const gas = { id: "Gas", behavesLike: "Gas", startStateAI: 1, endStateAI: 3, stateAIAdvance: 2, deleteOnStateLimit: true };
        const state = createAresParticleLifecycleState(gas);
        expect(state.state).toBe(1);
        expect(advanceAresParticleLifecycle(state, new Map()).state.state).toBe(1);
        expect(advanceAresParticleLifecycle(advanceAresParticleLifecycle(state, new Map()).state, new Map()).state.state).toBe(2);
        const atEnd = { ...state, state: 3, stateFrame: 1 };
        expect(advanceAresParticleLifecycle(atEnd, new Map()).expired).toBe(true);
    });

    test("resolves one gas successor and two smoke successors", () => {
        const thin = { id: "Thin", behavesLike: "Gas", maxEC: 10 };
        const gas = { id: "Gas", behavesLike: "Gas", maxEC: 1, nextParticle: "Thin" };
        const smoke = { id: "Smoke", behavesLike: "Smoke", maxEC: 1, nextParticle: "Thin" };
        const types = new Map([["thin", thin], ["thin", thin]]);
        expect(advanceAresParticleLifecycle(createAresParticleLifecycleState(gas), types)).toMatchObject({ expired: true, successor: thin, successorCount: 1 });
        expect(advanceAresParticleLifecycle(createAresParticleLifecycleState(smoke), types)).toMatchObject({ expired: true, successor: thin, successorCount: 2 });
    });

    test("expires on authored MaxEC even when the animation state has not ended", () => {
        const smoke = { id: "Smoke", behavesLike: "Smoke", maxEC: 2, endStateAI: 99 };
        let state = createAresParticleLifecycleState(smoke);
        const types = new Map<string, any>();
        expect(advanceAresParticleLifecycle(state, types).expired).toBe(false);
        state = advanceAresParticleLifecycle(state, types).state;
        expect(advanceAresParticleLifecycle(state, types).expired).toBe(true);
    });

    test("does not create successors for sparks", () => {
        const spark = { id: "Spark", behavesLike: "Spark", maxEC: 1, nextParticle: "Other" };
        expect(advanceAresParticleLifecycle(createAresParticleLifecycleState(spark), new Map())).toMatchObject({ expired: true, successorCount: 0 });
    });
});
