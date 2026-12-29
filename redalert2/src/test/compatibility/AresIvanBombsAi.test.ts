import { describe, expect, test } from "bun:test";
import {
    aresIvanBombBlastRadius,
    aresIvanBombIsDangerous,
    aresIvanBombThreat,
    DEFAULT_IVAN_BOMB_RADIUS,
    hasAresIvanBomb,
} from "@/extensions/ares/AresAiData";
import { getAttackWeight } from "@/game/ai/thirdpartbot/builtIn/bot/logic/mission/missions/squads/common";

/**
 * Ares custom Ivan bomb AI behaviour.
 *
 * Ares lets a weapon plant a bomb on a unit. While the bomb is unreleased
 * the victim is a live grenade: it will detonate and take everything around
 * it with it. The AI must treat such a unit as a threat worth removing, and
 * must not walk its own units into the blast area.
 */

function unit(overrides: Record<string, unknown> = {}): any {
    return {
        id: 1,
        type: "Vehicle",
        name: "Target",
        rules: {
            cost: 500,
            harvester: false,
            isBaseDefense: false,
        },
        tile: { rx: 10, ry: 10 },
        zone: "Ground",
        primaryWeapon: {
            rules: {},
            projectileRules: { isAntiAir: false, isAntiGround: true },
            minRange: 0,
            maxRange: 5,
        },
        maxHitPoints: 100,
        hitPoints: 100,
        ...overrides,
    };
}

describe("Ares Ivan bomb AI", () => {
    test("a unit with an unreleased bomb is recognised as bomb-bearing", () => {
        expect(hasAresIvanBomb({ hasCharge: true })).toBe(true);
        expect(hasAresIvanBomb({ hasCharge: false })).toBe(false);
        expect(hasAresIvanBomb(undefined)).toBe(false);
    });

    test("a death bomb and a time bomb are distinguished", () => {
        expect(aresIvanBombThreat({ hasCharge: true, deathBomb: true })).toBe("death");
        expect(aresIvanBombThreat({ hasCharge: true, deathBomb: false })).toBe("time");
        expect(aresIvanBombThreat({ hasCharge: false })).toBe("none");
    });

    test("the blast radius comes from the authored warhead", () => {
        expect(aresIvanBombBlastRadius({ hasCharge: true }, 5)).toBe(5);
        expect(aresIvanBombBlastRadius({ hasCharge: true }, undefined)).toBe(DEFAULT_IVAN_BOMB_RADIUS);
        expect(aresIvanBombBlastRadius({ hasCharge: false }, 5)).toBe(0);
    });

    test("a disarmable bomb is a target, not a hazard to avoid", () => {
        // The AI has bomb-disarm weapons, so a detachable charge is
        // something it clears rather than something it avoids.
        expect(aresIvanBombIsDangerous({ hasCharge: true, canBeDisarmed: true }, 3)).toBe(false);
        expect(aresIvanBombIsDangerous({ hasCharge: true, canBeDisarmed: false }, 3)).toBe(true);
        expect(aresIvanBombIsDangerous({ hasCharge: false, canBeDisarmed: false }, 3)).toBe(false);
    });

    test("a bomb-bearing target outranks an identical one without a bomb", () => {
        const plain = unit({ id: 2, name: "PLAIN" });
        const timeBomb = unit({
            id: 3,
            name: "TIMEBOMB",
            tntCharge: { hasCharge: true, ticksLeft: 100, deathBomb: false, canBeDisarmed: false },
        });
        const deathBomb = unit({
            id: 4,
            name: "DEATHBOMB",
            tntCharge: { hasCharge: true, ticksLeft: 0, deathBomb: true, canBeDisarmed: false },
        });

        const attacker = unit({ id: 99, name: "Hunter", tile: { rx: 5, ry: 5 } });
        const plainWeight = getAttackWeight(attacker, plain)!;
        expect(getAttackWeight(attacker, timeBomb)!).toBeGreaterThan(plainWeight);
        expect(getAttackWeight(attacker, deathBomb)!)
            .toBeGreaterThan(getAttackWeight(attacker, timeBomb)!);
    });

    test("a unit with no bomb keeps its plain target weighting", () => {
        const plain = unit({ id: 2, name: "PLAIN" });
        const noCharge = unit({
            id: 3,
            name: "NOCHARGE",
            tntCharge: { hasCharge: false, ticksLeft: 0, deathBomb: false, canBeDisarmed: false },
        });
        const attacker = unit({ id: 99, name: "Hunter", tile: { rx: 5, ry: 5 } });

        expect(getAttackWeight(attacker, noCharge)!).toBe(getAttackWeight(attacker, plain)!);
    });

    test("a vanilla unit with no tntCharge field at all is unaffected", () => {
        const plain = unit({ id: 2, name: "PLAIN" });
        const attacker = unit({ id: 99, name: "Hunter", tile: { rx: 5, ry: 5 } });

        expect(plain.tntCharge).toBeUndefined();
        expect(getAttackWeight(attacker, plain)).not.toBeNull();
    });
});
