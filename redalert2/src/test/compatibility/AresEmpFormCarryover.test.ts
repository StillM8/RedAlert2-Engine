import { describe, expect, test } from "bun:test";
import { EmpTrait } from "@/game/gameobject/trait/EmpTrait";

/**
 * The Antares rule that an EMP carries from one form of an object to
 * another.
 *
 * Antares copies the remaining EMP duration from a deployed building to the
 * vehicle it un-deploys into, so a building that is sold while disabled
 * leaves the vehicle disabled for the rest of the time.
 */

/** A unit with an EMP trait. */
function unitWithEmp(): { object: any; trait: EmpTrait } {
    const gameObject: any = {
        rules: {},
        moveTrait: { isDisabled: () => false, setDisabled: () => { } },
        attackTrait: { isDisabled: () => false, setDisabled: () => { } },
    };
    const trait = new EmpTrait(gameObject);
    gameObject.empTrait = trait;
    return { object: gameObject, trait };
}

describe("the EMP across a change of form", () => {
    test("a fresh object carries no EMP", () => {
        const { trait } = unitWithEmp();
        expect(trait.getRemainingFrames()).toBe(0);
    });

    test("an object that is under an EMP passes the time on", () => {
        const { trait } = unitWithEmp();
        trait.apply(45, 100, 1, undefined, {
            events: { dispatch: () => { } },
            traits: { get: () => ({ addEventForPlayer: () => { } }) },
        });
        expect(trait.getRemainingFrames()).toBe(45);

        const { trait: inheritor } = unitWithEmp();
        inheritor.inheritFrom(trait);
        expect(inheritor.getRemainingFrames()).toBe(45);
    });

    test("an object that is not under an EMP passes nothing on", () => {
        const { trait } = unitWithEmp();
        const { trait: inheritor } = unitWithEmp();
        inheritor.inheritFrom(trait);
        expect(inheritor.getRemainingFrames()).toBe(0);
    });

    test("an object with no predecessor is left alone", () => {
        const { trait } = unitWithEmp();
        trait.inheritFrom(undefined);
        expect(trait.getRemainingFrames()).toBe(0);
    });

    test("the time that passes on replaces rather than adds", () => {
        const { trait } = unitWithEmp();
        trait.apply(45, 100, 1, undefined, {
            events: { dispatch: () => { } },
            traits: { get: () => ({ addEventForPlayer: () => { } }) },
        });

        const { trait: inheritor } = unitWithEmp();
        inheritor.apply(10, 100, 1, undefined, {
            events: { dispatch: () => { } },
            traits: { get: () => ({ addEventForPlayer: () => { } }) },
        });
        inheritor.inheritFrom(trait);
        expect(inheritor.getRemainingFrames()).toBe(45);
    });
});
