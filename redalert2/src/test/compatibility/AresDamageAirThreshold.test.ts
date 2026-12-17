import { describe, expect, test } from "bun:test";
import { Warhead } from "@/game/Warhead";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";

/**
 * The Ares warhead's damage air threshold.
 *
 * Ares lets a warhead name `DamageAirThreshold`: the height above the
 * ground at which the detonation starts reaching the units in the air. A
 * detonation on the ground reaches nothing in the air, and one high enough
 * clears the threshold reaches the aircraft.
 */
describe("the damage air threshold", () => {
    /** A warhead with the given threshold. */
    function warheadWith(threshold: number): Warhead {
        return new Warhead({
            damageAirThreshold: threshold,
            temporal: false,
            radiation: false,
            effectsRequireVerses: false,
            effectsRequireDamage: false,
            verses: new Map(),
        } as any);
    }

    /** An object in the air. */
    function aircraft(): any {
        return {
            isSpawned: true,
            isDisposed: false,
            isDestroyed: false,
            isCrashing: false,
            isUnit: () => true,
            isTechno: () => true,
            isBuilding: () => false,
            isAircraft: () => true,
            isTerrain: () => false,
            isOverlay: () => false,
            isInfantry: () => false,
            zone: ZoneType.Air,
            rules: {},
            healthTrait: { health: 100 },
            warpedOutTrait: { isInvulnerable: () => false },
            moveTrait: { reservedPathNodes: [] },
            tile: { rx: 0, ry: 0 },
        };
    }

    test("a ground detonation reaches nothing in the air", () => {
        const warhead = warheadWith(0);
        expect(warhead.canDamage(aircraft(), { rx: 0, ry: 0 } as any, ZoneType.Ground, 0)).toBe(false);
    });

    test("a detonation above the threshold reaches the units in the air", () => {
        const warhead = warheadWith(100);
        expect(warhead.canDamage(aircraft(), { rx: 0, ry: 0 } as any, ZoneType.Ground, 150)).toBe(true);
    });

    test("a detonation below the threshold reaches nothing in the air", () => {
        const warhead = warheadWith(100);
        expect(warhead.canDamage(aircraft(), { rx: 0, ry: 0 } as any, ZoneType.Ground, 50)).toBe(false);
    });

    test("a warhead with no threshold behaves as the retail game does", () => {
        const warhead = warheadWith(0);
        // The retail game reaches nothing in the air from a ground
        // detonation, and a threshold of zero is the same as none.
        expect(warhead.canDamage(aircraft(), { rx: 0, ry: 0 } as any, ZoneType.Ground, 0)).toBe(false);
        expect(warhead.canDamage(aircraft(), { rx: 0, ry: 0 } as any, ZoneType.Ground, 1)).toBe(true);
    });
});
