import { describe, expect, test } from "bun:test";
import { EmpTrait } from "@/game/gameobject/trait/EmpTrait";
import { BuildStatus } from "@/game/gameobject/Building";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";

/**
 * The Antares rule that a unit which is selling, constructing or unloading is
 * not deactivated by an EMP.
 *
 * Antares records the EMP and its counter runs down, but the paralysis is
 * applied only once that work is interruptible. Without this, a building
 * that is being sold is frozen halfway through and a building that is
 * building up never finishes rising.
 */

/** A unit that records what the EMP did to it. */
function unitWith(options: {
    buildStatus?: BuildStatus;
    harvesterStatus?: number;
    unloading?: boolean;
}): any {
    const state = {
        moveDisabled: false,
        attackDisabled: false,
    };
    const tasks = options.unloading ? [{ isAresEmpUnloading: () => true }] : [];
    return {
        state,
        rules: {},
        tile: { rx: 0, ry: 0 },
        buildStatus: options.buildStatus,
        harvesterTrait: options.harvesterStatus === undefined
            ? undefined
            : { status: options.harvesterStatus },
        unitOrderTrait: { getTasks: () => tasks },
        moveTrait: {
            isDisabled: () => state.moveDisabled,
            setDisabled: (value: boolean) => { state.moveDisabled = value; },
        },
        attackTrait: {
            isDisabled: () => state.attackDisabled,
            setDisabled: (value: boolean) => { state.attackDisabled = value; },
        },
    };
}

/** The world the EMP trait needs. */
function world(): any {
    return {
        events: { dispatch: () => { } },
        traits: { get: () => ({ addEventForPlayer: () => { } }) },
    };
}

describe("the EMP and a unit's current work", () => {
    test("a unit that is doing nothing is deactivated", () => {
        const unit = unitWith({});
        const trait = new EmpTrait(unit);

        trait.apply(30, 100, 1, undefined, world());

        expect(trait.isUnderEMP()).toBe(true);
        expect(trait.isDeactivated()).toBe(true);
        expect(unit.state.moveDisabled).toBe(true);
        expect(unit.state.attackDisabled).toBe(true);
    });

    test("a building that is building up is not deactivated", () => {
        // Antares leaves a building that is rising alone.
        const unit = unitWith({ buildStatus: BuildStatus.BuildUp });
        const trait = new EmpTrait(unit);

        trait.apply(30, 100, 1, undefined, world());

        // The EMP is recorded, so the counter runs down.
        expect(trait.isUnderEMP()).toBe(true);
        // But the building is not frozen, because it is still rising.
        expect(trait.isDeactivated()).toBe(false);
        expect(unit.state.moveDisabled).toBe(false);
        expect(unit.state.attackDisabled).toBe(false);
    });

    test("a building that is being sold is not deactivated", () => {
        // Selling is the building's own build-down.
        const unit = unitWith({ buildStatus: BuildStatus.BuildDown });
        const trait = new EmpTrait(unit);

        trait.apply(30, 100, 1, undefined, world());

        expect(trait.isUnderEMP()).toBe(true);
        expect(trait.isDeactivated()).toBe(false);
        expect(unit.state.moveDisabled).toBe(false);
    });

    test("a building that is ready is deactivated", () => {
        const unit = unitWith({ buildStatus: BuildStatus.Ready });
        const trait = new EmpTrait(unit);

        trait.apply(30, 100, 1, undefined, world());

        expect(trait.isDeactivated()).toBe(true);
    });

    test("a unit that is unloading is not deactivated", () => {
        const unit = unitWith({ unloading: true });
        const trait = new EmpTrait(unit);

        trait.apply(30, 100, 1, undefined, world());

        expect(trait.isUnderEMP()).toBe(true);
        expect(trait.isDeactivated()).toBe(false);
    });

    test("a unit that is building up is deactivated once it is ready", () => {
        // The building finishes its work and is then frozen as usual.
        const unit = unitWith({ buildStatus: BuildStatus.BuildUp });
        const trait = new EmpTrait(unit);

        trait.apply(30, 100, 1, undefined, world());
        expect(trait.isDeactivated()).toBe(false);

        unit.buildStatus = BuildStatus.Ready;
        // The tick applies the paralysis once the work is interruptible.
        trait[NotifyTick.onTick](unit, world());
        expect(trait.isDeactivated()).toBe(true);
    });
});
