import { describe, expect, test } from "bun:test";
import {
    aresBountyEligibleFor,
    aresBountyHunterEnabled,
    aresBountyTargetBonus,
    aresBountyValueOf,
} from "@/extensions/ares/AresAiData";
import {
    aresBountyWeighting,
    getAttackWeight,
    type AresAttackWeightingContext,
} from "@/game/ai/thirdpartbot/builtIn/bot/logic/mission/missions/squads/common";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";

/**
 * Ares bounty AI behaviour.
 *
 * Ares pays the KILLER a bounty for destroying an enemy victim, gated on the
 * killer's own `Bounty=yes` flag, the global `BountyEnablers` list, the
 * victim's country `GivesBounty` flag, and the victim not being allied.
 * The AI must read the same authored data when it weights targets, so it
 * spends its units on the victims that actually pay.
 */

function bountyRules(overrides: Record<string, unknown> = {}) {
    return {
        enabled: true,
        value: 1000,
        rookieValue: 1000,
        veteranValue: 1000,
        eliteValue: 1000,
        ...overrides,
    };
}

function target(overrides: Record<string, unknown> = {}): any {
    return {
        id: 1,
        type: "Vehicle",
        name: "Victim",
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

function attacker(): any {
    return target({ id: 99, name: "Hunter", tile: { rx: 5, ry: 5 } });
}

describe("Ares bounty AI", () => {
    test("the authored bounty value is read from the victim's own payload", () => {
        expect(aresBountyValueOf({ rules: { aresBounty: bountyRules() } })).toBe(1000);
        expect(aresBountyValueOf({
            rules: { aresBounty: bountyRules({ value: 0, rookieValue: 0 }) },
        })).toBe(0);
        // No authored payload means the runtime pays nothing either.
        expect(aresBountyValueOf({ rules: { aresBounty: undefined } })).toBe(0);
        expect(aresBountyValueOf(undefined)).toBe(0);
    });

    test("the rank-specific authored value wins", () => {
        const rules = bountyRules({ rookieValue: 100, veteranValue: 200, eliteValue: 300 });
        const payload = { rules: { aresBounty: rules } };
        expect(aresBountyValueOf({ ...payload, veteranLevel: VeteranLevel.None })).toBe(100);
        expect(aresBountyValueOf({ ...payload, veteranLevel: VeteranLevel.Veteran })).toBe(200);
        expect(aresBountyValueOf({ ...payload, veteranLevel: VeteranLevel.Elite })).toBe(300);
    });

    test("the hunter must collect bounties before the AI chases them", () => {
        expect(aresBountyHunterEnabled(bountyRules())).toBe(true);
        expect(aresBountyHunterEnabled(bountyRules({ enabled: false }))).toBe(false);
        expect(aresBountyHunterEnabled(undefined)).toBe(false);
    });

    test("the global enabler list gates the award", () => {
        const hunter = { hunterBounty: bountyRules() };
        const victim = { rules: { aresBounty: bountyRules() } };

        // An empty enabler list means bounty is always enabled.
        expect(aresBountyEligibleFor(hunter, { bountyEnablers: [] }, victim)).toBe(true);

        // A non-empty list requires the AI to own one of the enablers.
        expect(aresBountyEligibleFor(
            hunter,
            { bountyEnablers: ["BPILLAR"], ownedBuildingNames: [] },
            victim,
        )).toBe(false);
        expect(aresBountyEligibleFor(
            hunter,
            { bountyEnablers: ["BPILLAR"], ownedBuildingNames: ["bpillar"] },
            victim,
        )).toBe(true);
    });

    test("the victim's country gate and allied status are honoured", () => {
        const hunter = { hunterBounty: bountyRules() };
        const victim = { rules: { aresBounty: bountyRules() } };

        expect(aresBountyEligibleFor(hunter, { victimGivesBounty: false }, victim)).toBe(false);
        expect(aresBountyEligibleFor(hunter, { victimIsAllied: true }, victim)).toBe(false);
        expect(aresBountyEligibleFor(hunter, { victimGivesBounty: true }, victim)).toBe(true);
    });

    test("a victim with no authored bounty is never worth chasing", () => {
        const hunter = { hunterBounty: bountyRules() };
        expect(aresBountyEligibleFor(hunter, {}, { rules: { aresBounty: undefined } })).toBe(false);
        expect(aresBountyTargetBonus({}, { rules: { aresBounty: undefined } })).toBe(0);
    });

    test("a bounty-carrying victim outranks an identical one without a bounty", () => {
        const context: AresAttackWeightingContext = {
            hunterBounty: bountyRules(),
            bounty: { bountyEnablers: [], ownedBuildingNames: [] },
        };
        const plain = target({ id: 2, name: "PLAIN" });
        const paying = target({
            id: 3,
            name: "PAYING",
            rules: {
                cost: 500,
                harvester: false,
                isBaseDefense: false,
                aresBounty: bountyRules(),
            },
        });

        expect(aresBountyWeighting(context, paying)).toBeGreaterThan(0);
        expect(aresBountyWeighting(context, plain)).toBe(0);
        expect(getAttackWeight(attacker(), paying, false, context)!)
            .toBeGreaterThan(getAttackWeight(attacker(), plain, false, context)!);
    });

    test("without an Ares context the weighting is the plain retail one", () => {
        const plain = target({ id: 2, name: "PLAIN" });
        const paying = target({
            id: 3,
            name: "PAYING",
            rules: {
                cost: 500,
                harvester: false,
                isBaseDefense: false,
                aresBounty: bountyRules(),
            },
        });

        // No context at all: the authored bounty must not influence anything.
        expect(aresBountyWeighting(undefined, paying)).toBe(0);
        expect(getAttackWeight(attacker(), paying, false)!)
            .toBe(getAttackWeight(attacker(), plain, false)!);
    });

    test("an AI whose units do not collect bounties does not chase them", () => {
        const context: AresAttackWeightingContext = {
            hunterBounty: bountyRules({ enabled: false }),
            bounty: { bountyEnablers: [], ownedBuildingNames: [] },
        };
        const paying = target({
            id: 3,
            name: "PAYING",
            rules: {
                cost: 500,
                harvester: false,
                isBaseDefense: false,
                aresBounty: bountyRules(),
            },
        });

        expect(aresBountyWeighting(context, paying)).toBe(0);
        expect(getAttackWeight(attacker(), paying, false, context)!)
            .toBe(getAttackWeight(attacker(), paying, false)!);
    });

    test("the bonus scales with the authored value", () => {
        const at = (value: number) => aresBountyTargetBonus({}, {
            rules: { aresBounty: bountyRules({ value, rookieValue: value }) },
        });
        expect(at(500)).toBe(1);
        expect(at(1000)).toBe(2);
        expect(at(2500)).toBe(5);
    });
});
