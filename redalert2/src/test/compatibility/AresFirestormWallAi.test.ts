import { describe, expect, test } from "bun:test";
import {
    isAresFirestormActiveFor,
    isAresFirestormWallLive,
    isAresFirestormWallObject,
} from "@/extensions/ares/AresAiData";

/**
 * Ares Firestorm wall AI behaviour.
 *
 * Ares' Firestorm handler keeps the "firestorm is active" state on the
 * player. While it is active, the wall buildings that owner owns burn and
 * intercept projectiles: a live wall is a hazard the AI must deal with, and
 * an INACTIVE wall is just an ordinary building.
 */

function wall(overrides: Record<string, unknown> = {}): any {
    return {
        id: 1,
        owner: "Enemy",
        tile: { rx: 10, ry: 10 },
        rules: { firestormWall: true },
        isDestroyed: false,
        isSpawned: true,
        ...overrides,
    };
}

describe("Ares Firestorm wall AI", () => {
    test("a Firestorm.Wall building is recognised as a wall", () => {
        expect(isAresFirestormWallObject(wall())).toBe(true);
        expect(isAresFirestormWallObject(wall({ rules: { firestormWall: false } }))).toBe(false);
        expect(isAresFirestormWallObject(wall({ rules: {} }))).toBe(false);
        expect(isAresFirestormWallObject(undefined)).toBe(false);
    });

    test("a destroyed or unspawned wall is not a wall", () => {
        expect(isAresFirestormWallObject(wall({ isDestroyed: true }))).toBe(false);
        expect(isAresFirestormWallObject(wall({ isSpawned: false }))).toBe(false);
        expect(isAresFirestormWallObject(wall({ limboData: {} }))).toBe(false);
    });

    test("the Firestorm handler state is read from the player", () => {
        expect(isAresFirestormActiveFor({ aresFirestormActive: true })).toBe(true);
        expect(isAresFirestormActiveFor({ aresFirestormActive: false })).toBe(false);
        expect(isAresFirestormActiveFor({})).toBe(false);
        expect(isAresFirestormActiveFor(undefined)).toBe(false);
    });

    test("a wall is only live while its owner has an active Firestorm", () => {
        const activeOwners = new Set(["Enemy"]);

        expect(isAresFirestormWallLive(wall(), activeOwners)).toBe(true);
        expect(isAresFirestormWallLive(wall({ owner: "Other" }), activeOwners)).toBe(false);
        expect(isAresFirestormWallLive(wall(), new Set<string>())).toBe(false);
    });

    test("an ordinary building is never a live wall", () => {
        const activeOwners = new Set(["Enemy"]);

        expect(isAresFirestormWallLive(
            wall({ rules: { firestormWall: false } }),
            activeOwners,
        )).toBe(false);
    });

    test("the owner match is exact", () => {
        const activeOwners = new Set(["Enemy"]);

        // A wall whose owner string merely starts with the active house's
        // name is a different owner.
        expect(isAresFirestormWallLive(wall({ owner: "Enemy2" }), activeOwners)).toBe(false);
    });
});
