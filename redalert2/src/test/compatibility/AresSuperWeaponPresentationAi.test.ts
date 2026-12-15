import { describe, expect, test } from "bun:test";
import {
    aresSuperWeaponHasPostDependent,
    aresSuperWeaponPresentationAvailable,
    aresSuperWeaponPresentationScore,
    isAresPostDependentSuperWeapon,
} from "@/extensions/ares/AresAiData";
import { SuperWeaponType } from "@/game/type/SuperWeaponType";

/**
 * Ares superweapon presentation and post-dependent AI behaviour.
 *
 * Ares lets a content hide a superweapon's cameo (`SW.ShowCameo=no`) or its
 * animation (`SW.AnimationVisibility=none`). A weapon the AI cannot see is
 * still a weapon, but the launch itself carries no battlefield signal, so
 * the AI prefers the one it CAN see.
 *
 * `SW.PostDependent` names a SECOND-STAGE weapon: a ChronoSphere whose
 * effect depends on a ChronoWarp supplying the destination. The dependent
 * never has an effect of its own, so the AI must fire the pair.
 */

describe("Ares superweapon presentation AI", () => {
    test("a weapon with no authored presentation is available", () => {
        expect(aresSuperWeaponPresentationAvailable({})).toBe(true);
        expect(aresSuperWeaponPresentationAvailable(undefined)).toBe(false);
    });

    test("a hidden cameo makes the weapon unavailable to the AI", () => {
        expect(aresSuperWeaponPresentationAvailable({ swShowCameo: false })).toBe(false);
        expect(aresSuperWeaponPresentationAvailable({ swShowCameo: true })).toBe(true);
    });

    test("a hidden animation makes the weapon unavailable to the AI", () => {
        expect(aresSuperWeaponPresentationAvailable({ swAnimationVisibility: "none" })).toBe(false);
        expect(aresSuperWeaponPresentationAvailable({ swAnimationVisibility: "all" })).toBe(true);
        expect(aresSuperWeaponPresentationAvailable({ swAnimationVisibility: "owner" })).toBe(true);
    });

    test("a visible animation and cameo score above a bare weapon", () => {
        const bare = aresSuperWeaponPresentationScore({});
        const withCameo = aresSuperWeaponPresentationScore({ swShowCameo: true });
        const withAnimation = aresSuperWeaponPresentationScore({
            swShowCameo: true,
            swAnimation: "GAFSDF_A",
            swAnimationVisibility: "all",
        });

        expect(withCameo).toBeGreaterThan(bare);
        expect(withAnimation).toBeGreaterThan(withCameo);
    });

    test("a hidden weapon scores nothing", () => {
        expect(aresSuperWeaponPresentationScore({ swShowCameo: false })).toBe(0);
    });
});

describe("Ares superweapon post-dependent AI", () => {
    test("a ChronoWarp is recognised as a dependent", () => {
        expect(isAresPostDependentSuperWeapon(
            { type: SuperWeaponType.ChronoWarp },
            SuperWeaponType.ChronoWarp,
        )).toBe(true);
        expect(isAresPostDependentSuperWeapon(
            { ares: { extensionType: "ChronoWarp" } },
            SuperWeaponType.ChronoWarp,
        )).toBe(true);
        expect(isAresPostDependentSuperWeapon(
            { ares: { typeId: "ChronoWarp" } },
            SuperWeaponType.ChronoWarp,
        )).toBe(true);
    });

    test("an ordinary weapon is not a dependent", () => {
        expect(isAresPostDependentSuperWeapon(
            { type: SuperWeaponType.MultiMissile },
            SuperWeaponType.ChronoWarp,
        )).toBe(false);
        expect(isAresPostDependentSuperWeapon(
            { ares: { extensionType: "GenericWarhead" } },
            SuperWeaponType.ChronoWarp,
        )).toBe(false);
        expect(isAresPostDependentSuperWeapon(undefined, SuperWeaponType.ChronoWarp)).toBe(false);
    });

    test("a weapon that names a dependent is the source of a pair", () => {
        expect(aresSuperWeaponHasPostDependent({
            ares: { swPostDependent: "ChronoWarpSpecial" },
        })).toBe(true);
        expect(aresSuperWeaponHasPostDependent({ ares: {} })).toBe(false);
        expect(aresSuperWeaponHasPostDependent(undefined)).toBe(false);
    });
});
