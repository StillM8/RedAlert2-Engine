import { describe, expect, test } from "bun:test";
import { EventType } from "@/game/event/EventType";
import { AresFirestormWallTrait } from "@/game/gameobject/trait/AresFirestormWallTrait";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { setAresFirestormActive } from "@/extensions/ares/AresFirestorm";
import {
    aresFirestormIdleDraw,
    createAresFirestormWallAnimState,
    getAresFirestormWallAnimHash,
    isAresFirestormStraightSection,
    shouldHoldAresFirestormActiveAnim,
    shouldSpawnAresFirestormIdleAnim,
    validateAresFirestormWallAnimState,
} from "@/extensions/ares/AresFirestormWallAnim";

function makeWall(owner: any, connectionMask = 0b0011) {
    return {
        owner,
        rules: { firestormWall: true },
        isDestroyed: false,
        isBuilding: () => true,
        isTechno: () => true,
        tile: { rx: 3, ry: 4, z: 0 },
        firestormConnectionMask: connectionMask,
    };
}

function makeGame(currentTick = 0) {
    const events: any[] = [];
    let rngCalls = 0;
    return {
        currentTick,
        map: {
            tiles: { getByMapCoords: () => undefined },
            getObjectsOnTile: () => [],
            getTileZone: () => 0,
            tileOccupation: { calculateTilesForGameObject: () => [] },
        },
        rules: {
            audioVisual: {
                firestormActiveAnim: "GAFSDF_A",
                firestormIdleAnim: "FSIDLE",
            },
            combatDamage: { firestormWarhead: undefined, c4Warhead: "C4" },
            getWarhead: () => undefined,
        },
        events: { dispatch: (event: any) => events.push(event) },
        generateRandom: () => { rngCalls++; return 0; },
        rngCalls: () => rngCalls,
        _events: events,
    };
}

function animEvents(game: any): any[] {
    return game._events.filter((event: any) => event.type === EventType.TriggerAnim);
}

describe("Ares Firestorm wall animation slots", () => {
    test("a straight section carries neither animation", () => {
        // Antares skips both slots when the connection mask is 0b0101 (a
        // north-south run) or 0b1010 (an east-west run).
        expect(isAresFirestormStraightSection(0b0101)).toBe(true);
        expect(isAresFirestormStraightSection(0b1010)).toBe(true);
        expect(isAresFirestormStraightSection(0b0011)).toBe(false);
        expect(isAresFirestormStraightSection(0b0110)).toBe(false);

        expect(shouldHoldAresFirestormActiveAnim(true, 0b0101)).toBe(false);
        expect(shouldHoldAresFirestormActiveAnim(true, 0b0011)).toBe(true);
        expect(shouldHoldAresFirestormActiveAnim(false, 0b0011)).toBe(false);
        expect(shouldSpawnAresFirestormIdleAnim(true, 0b0101, 3, false)).toBe(false);
    });

    test("the idle draw is a pure function of the frame counter", () => {
        // The idle flourish must not consume the shared PRNG, so the draw is
        // a deterministic function of the frame.
        expect(aresFirestormIdleDraw(42)).toBe(aresFirestormIdleDraw(42));
        expect(aresFirestormIdleDraw(42)).toBeLessThan(16);
        expect(aresFirestormIdleDraw(42)).toBeGreaterThanOrEqual(0);
    });

    test("the idle animation needs a frame off the eight-frame boundary", () => {
        // Antares' `CurrentFrame & 7` term rejects the boundary frames.
        expect(shouldSpawnAresFirestormIdleAnim(true, 0b0011, 8, false)).toBe(false);
        expect(shouldSpawnAresFirestormIdleAnim(true, 0b0011, 0, false)).toBe(false);
        expect(shouldSpawnAresFirestormIdleAnim(false, 0b0011, 3, false)).toBe(false);
        expect(shouldSpawnAresFirestormIdleAnim(true, 0b0011, 3, true)).toBe(false);
    });

    test("the wall holds the active animation while it burns", () => {
        const owner = {};
        setAresFirestormActive(owner, true);
        const wall = makeWall(owner);
        const game = makeGame();
        const trait = new AresFirestormWallTrait();
        trait[NotifyTick.onTick](wall, game);

        const events = animEvents(game);
        expect(events.length).toBeGreaterThan(0);
        expect(events[0].name).toBe("GAFSDF_A");
        // The cosmetic decision never touches the game's random source.
        expect(game.rngCalls()).toBe(0);

        // The animation is created once, not on every tick.
        const before = animEvents(game).length;
        trait[NotifyTick.onTick](wall, game);
        expect(animEvents(game).length).toBe(before);
    });

    test("a straight section never carries the active animation", () => {
        const owner = {};
        setAresFirestormActive(owner, true);
        const wall = makeWall(owner, 0b0101);
        const game = makeGame();
        const trait = new AresFirestormWallTrait();
        trait[NotifyTick.onTick](wall, game);

        expect(animEvents(game).filter((event: any) => event.name === "GAFSDF_A")).toHaveLength(0);
    });

    test("the animation state is versioned, validated and hashed", () => {
        const state = createAresFirestormWallAnimState();
        expect(state.version).toBe(1);
        expect(state.activeAnim).toBe(false);
        expect(state.idleAnimUntilFrame).toBe(0);
        expect(validateAresFirestormWallAnimState(state)).toEqual(state);
        expect(validateAresFirestormWallAnimState(null)).toBeUndefined();
        expect(validateAresFirestormWallAnimState({ version: 2, activeAnim: false, idleAnimUntilFrame: 0 }))
            .toBeUndefined();
        expect(validateAresFirestormWallAnimState({ version: 1, activeAnim: "no", idleAnimUntilFrame: 0 }))
            .toBeUndefined();
        expect(validateAresFirestormWallAnimState({ version: 1, activeAnim: false, idleAnimUntilFrame: -1 }))
            .toBeUndefined();

        // The state is part of the wall's canonical fingerprint, so a
        // divergence in the animation slots is detectable.
        const active = { ...state, activeAnim: true };
        expect(getAresFirestormWallAnimHash(active)).not.toBe(getAresFirestormWallAnimHash(state));
        const held = { ...state, idleAnimUntilFrame: 60 };
        expect(getAresFirestormWallAnimHash(held)).not.toBe(getAresFirestormWallAnimHash(state));
    });

    test("the wall state round-trips through the versioned codec", () => {
        const owner = {};
        setAresFirestormActive(owner, true);
        const wall = makeWall(owner);
        const game = makeGame();
        const trait = new AresFirestormWallTrait();
        trait[NotifyTick.onTick](wall, game);

        const state = trait.serializeState();
        expect(state.version).toBe(3);
        expect(state.active).toBe(true);
        expect(state.anim.activeAnim).toBe(true);

        const restored = new AresFirestormWallTrait();
        restored.restoreState(state);
        expect(restored.serializeState()).toEqual(state);
        expect(restored.getHash()).toBe(trait.getHash());
    });

    test("a state payload without the animation slots is refused", () => {
        const trait = new AresFirestormWallTrait();
        expect(() => trait.restoreState({
            version: 3,
            active: true,
        })).toThrow();
        // The earlier versions are still accepted, and restore with both
        // animation slots empty.
        expect(() => trait.restoreState({ version: 1, active: true, flickerCooldownTicks: 0 })).not.toThrow();
        expect(trait.serializeState().anim.activeAnim).toBe(false);
        expect(trait.serializeState().anim.idleAnimUntilFrame).toBe(0);
    });
});
