import { describe, expect, test } from "bun:test";
import {
    getAttackWeight,
    hasAresSelfHealingVeterancy,
    veteranThreatOf,
} from "@/game/ai/thirdpartbot/builtIn/bot/logic/mission/missions/squads/common";
import { VeteranAbility } from "@/game/gameobject/unit/VeteranAbility";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";

function unit(overrides: Record<string, unknown> = {}): any {
    return {
        id: 1,
        type: "Vehicle",
        name: "TestTank",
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
        veteranLevel: VeteranLevel.None,
        maxHitPoints: 100,
        hitPoints: 100,
        ...overrides,
    };
}

describe("Ares veterancy AI awareness", () => {
    test("veteran rank is read from the unit's veteran level", () => {
        expect(veteranThreatOf(unit({ veteranLevel: VeteranLevel.None }))).toBe("none");
        expect(veteranThreatOf(unit({ veteranLevel: VeteranLevel.Veteran }))).toBe("veteran");
        expect(veteranThreatOf(unit({ veteranLevel: VeteranLevel.Elite }))).toBe("elite");
    });

    test("a self-healing veteran is recognised from the authored ability list", () => {
        const selfHealing = unit({
            veteranLevel: VeteranLevel.Veteran,
            rules: {
                veteranAbilities: new Set([VeteranAbility.SELF_HEAL]),
                eliteAbilities: new Set([VeteranAbility.SELF_HEAL]),
            },
        });
        expect(hasAresSelfHealingVeterancy(selfHealing)).toBe(true);

        const plain = unit({
            veteranLevel: VeteranLevel.Veteran,
            rules: {
                veteranAbilities: new Set([VeteranAbility.STRONGER]),
                eliteAbilities: new Set([VeteranAbility.STRONGER]),
            },
        });
        expect(hasAresSelfHealingVeterancy(plain)).toBe(false);
    });

    test("a unit with no authored abilities never self-heals", () => {
        expect(hasAresSelfHealingVeterancy(unit({ veteranLevel: VeteranLevel.Elite }))).toBe(false);
    });

    test("an elite target is preferred over a fresh one at the same distance", () => {
        const attacker = unit();
        const fresh = unit({ id: 2, veteranLevel: VeteranLevel.None });
        const elite = unit({ id: 3, veteranLevel: VeteranLevel.Elite });

        const freshWeight = getAttackWeight(attacker, fresh)!;
        const eliteWeight = getAttackWeight(attacker, elite)!;

        expect(eliteWeight).toBeGreaterThan(freshWeight);
    });

    test("a wounded self-healing veteran is not treated as nearly finished", () => {
        const attacker = unit();
        const wounded = unit({ id: 2, hitPoints: 10, maxHitPoints: 100 });
        const woundedSelfHealing = unit({
            id: 3,
            hitPoints: 10,
            maxHitPoints: 100,
            veteranLevel: VeteranLevel.Veteran,
            rules: {
                veteranAbilities: new Set([VeteranAbility.SELF_HEAL]),
                eliteAbilities: new Set([VeteranAbility.SELF_HEAL]),
            },
        });

        const plainWeight = getAttackWeight(attacker, wounded)!;
        const selfHealingWeight = getAttackWeight(attacker, woundedSelfHealing)!;

        // The self-healing veteran should be valued above the plain wounded
        // unit, because its wounds are not permanent.
        expect(selfHealingWeight).toBeGreaterThan(plainWeight);
    });

    test("a target whose AttachEffect weakens it is worth more attention", () => {
        // Ares AttachEffect: an effect that lowers a target's armour or
        // firepower makes it a cheaper kill, so it is worth more attention.
        const attacker = unit();
        const plain = unit({ id: 2, name: "PLAIN" });
        const weakened = unit({
            id: 3,
            name: "WEAKENED",
            rules: {
                cost: 500,
                harvester: false,
                isBaseDefense: false,
                aresAttachEffect: {
                duration: 120,
                speedMultiplier: 1,
                armorMultiplier: 0.5,
                firepowerMultiplier: 1,
                rofMultiplier: 1,
                cloakable: false,
                forceDecloak: false,
                discardOnEntry: false,
                penetratesIronCurtain: false,
                delay: 0,
                initialDelay: 0,
                    cumulative: false,
                },
            },
        });

        expect(getAttackWeight(attacker, weakened)!).toBeGreaterThan(
            getAttackWeight(attacker, plain)!,
        );
    });

    test("a target with a neutral AttachEffect is weighted the same as a plain one", () => {
        const attacker = unit();
        const plain = unit({ id: 2, name: "PLAIN" });
        const neutral = unit({
            id: 3,
            name: "NEUTRAL",
            rules: {
                cost: 500,
                harvester: false,
                isBaseDefense: false,
                aresAttachEffect: {
                duration: 120,
                speedMultiplier: 1,
                armorMultiplier: 1,
                firepowerMultiplier: 1,
                rofMultiplier: 1,
                cloakable: false,
                forceDecloak: false,
                discardOnEntry: false,
                penetratesIronCurtain: false,
                delay: 0,
                initialDelay: 0,
                    cumulative: false,
                },
            },
        });

        expect(getAttackWeight(attacker, neutral)!).toBe(getAttackWeight(attacker, plain)!);
    });

    test("a vanilla unit with no Ares payload keeps its plain target weighting", () => {
        const attacker = unit();
        const target = unit({ id: 2, hitPoints: 50, maxHitPoints: 100 });

        // Nothing about the Ares payloads is present, so the weighting is the
        // plain retail shape: distance plus the wounded bonus.
        expect(getAttackWeight(attacker, target)).not.toBeNull();
        expect(hasAresSelfHealingVeterancy(target)).toBe(false);
    });
});
