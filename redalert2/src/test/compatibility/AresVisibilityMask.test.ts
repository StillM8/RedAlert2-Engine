import { describe, expect, test } from "bun:test";
import {
    isAresVisibilityMaskVisible,
    isAresSuperWeaponAnimationVisible,
    isAresSuperWeaponTimerVisible,
} from "@/extensions/ares/AresSuperWeaponPresentation";

/**
 * The Ares visibility mask.
 *
 * Ares masks the visibility with the bits `Owner`, `Allies` and `Enemies`,
 * and the combinations `Team` (owner and allies), `NotAllies` (owner and
 * enemies) and `NotOwner` (allies and enemies). A viewer sees the thing
 * when the mask holds every bit of the viewer's relation to the firer.
 */
describe("the Ares visibility mask", () => {
    test("the owner sees what the owner may see", () => {
        expect(isAresVisibilityMaskVisible("owner", "owner")).toBe(true);
        expect(isAresVisibilityMaskVisible("owner", "ally")).toBe(false);
        expect(isAresVisibilityMaskVisible("owner", "enemy")).toBe(false);
    });

    test("the allies see what the allies may see", () => {
        expect(isAresVisibilityMaskVisible("allies", "ally")).toBe(true);
        expect(isAresVisibilityMaskVisible("allies", "observer")).toBe(true);
        expect(isAresVisibilityMaskVisible("allies", "owner")).toBe(false);
        expect(isAresVisibilityMaskVisible("allies", "enemy")).toBe(false);
    });

    test("the team sees what the team may see", () => {
        expect(isAresVisibilityMaskVisible("team", "owner")).toBe(true);
        expect(isAresVisibilityMaskVisible("team", "ally")).toBe(true);
        expect(isAresVisibilityMaskVisible("team", "observer")).toBe(true);
        expect(isAresVisibilityMaskVisible("team", "enemy")).toBe(false);
    });

    test("the enemies see what the enemies may see", () => {
        expect(isAresVisibilityMaskVisible("enemies", "enemy")).toBe(true);
        expect(isAresVisibilityMaskVisible("enemies", "owner")).toBe(false);
    });

    test("NotAllies is visible to the owner and the enemies but not the allies", () => {
        expect(isAresVisibilityMaskVisible("notallies", "owner")).toBe(true);
        expect(isAresVisibilityMaskVisible("notallies", "enemy")).toBe(true);
        expect(isAresVisibilityMaskVisible("notallies", "ally")).toBe(false);
        expect(isAresVisibilityMaskVisible("notallies", "observer")).toBe(false);
    });

    test("NotOwner is visible to the allies and the enemies but not the owner", () => {
        expect(isAresVisibilityMaskVisible("notowner", "ally")).toBe(true);
        expect(isAresVisibilityMaskVisible("notowner", "observer")).toBe(true);
        expect(isAresVisibilityMaskVisible("notowner", "enemy")).toBe(true);
        expect(isAresVisibilityMaskVisible("notowner", "owner")).toBe(false);
    });

    test("all is visible to everyone", () => {
        for (const viewer of ["owner", "ally", "enemy", "observer"] as const) {
            expect(isAresVisibilityMaskVisible("all", viewer)).toBe(true);
        }
    });

    test("none is visible to nobody", () => {
        for (const viewer of ["owner", "ally", "enemy", "observer"] as const) {
            expect(isAresVisibilityMaskVisible("none", viewer)).toBe(false);
        }
    });

    test("a comma-separated list of tokens is the union of their bits", () => {
        // Ares reads the value as a comma-separated list and ORs the bits.
        expect(isAresVisibilityMaskVisible("owner,allies", "owner")).toBe(true);
        expect(isAresVisibilityMaskVisible("owner,allies", "ally")).toBe(true);
        expect(isAresVisibilityMaskVisible("owner,allies", "enemy")).toBe(false);
        expect(isAresVisibilityMaskVisible("allies,enemies", "enemy")).toBe(true);
        expect(isAresVisibilityMaskVisible("allies,enemies", "owner")).toBe(false);
    });

    test("others is the allies-and-enemies combination", () => {
        // Ares names the allies-and-enemies combination "others".
        expect(isAresVisibilityMaskVisible("others", "ally")).toBe(true);
        expect(isAresVisibilityMaskVisible("others", "enemy")).toBe(true);
        expect(isAresVisibilityMaskVisible("others", "owner")).toBe(false);
    });

    test("an empty value is nobody", () => {
        expect(isAresVisibilityMaskVisible("", "owner")).toBe(false);
        expect(isAresVisibilityMaskVisible(undefined, "owner")).toBe(false);
    });

    test("the animation and the timer use the same mask", () => {
        const rules = {
            animationVisibility: "notallies",
            timerVisibility: "notowner",
            showTimer: true,
        } as any;
        expect(isAresSuperWeaponAnimationVisible(rules, "owner")).toBe(true);
        expect(isAresSuperWeaponAnimationVisible(rules, "enemy")).toBe(true);
        expect(isAresSuperWeaponAnimationVisible(rules, "ally")).toBe(false);

        expect(isAresSuperWeaponTimerVisible(rules, "ally")).toBe(true);
        expect(isAresSuperWeaponTimerVisible(rules, "enemy")).toBe(true);
        expect(isAresSuperWeaponTimerVisible(rules, "owner")).toBe(false);
    });
});
