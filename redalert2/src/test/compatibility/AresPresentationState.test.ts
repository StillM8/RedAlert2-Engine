import { describe, expect, test } from "bun:test";
import {
    captureAresPresentationState,
    createAresPresentationState,
    restoreAresPresentationState,
    validateAresPresentationState,
} from "@/extensions/ares/AresPresentationState";

/**
 * The Ares presentation state a save has to carry.
 *
 * A save that loses the presentation state restores a game whose art and
 * interface no longer match the state it was saved from, so the round trip
 * has to be exact, and a corrupt save has to be refused without touching
 * anything.
 */
function worldWithUnits(): any {
    const units = [
        { id: "u1", aresCameoResolution: { source: "pcx", field: "CameoPCX", assetName: "HERO.PCX" } },
        { id: "u2", aresIfvMode: { mode: 2, turretIndex: 1, weaponName: "Rocket" } },
    ];
    return {
        world: {
            getAllObjects: () => units,
        },
        rules: {
            weapons: [
                {
                    name: "TankShell",
                    beamColor: "ff0000",
                    beamHouseColor: false,
                    beamDuration: 20,
                    waveEnabled: true,
                    laserEnabled: false,
                    waveHouseColor: true,
                    waveColor: "00ff00",
                    ambientDamage: 3,
                },
            ],
            superWeapons: [
                { name: "Napalm", animation: "NAPALM", showCameo: true },
            ],
        },
    };
}

describe("Ares presentation state", () => {
    test("the state captures the cameo, the IFV mode and the weapon visuals", () => {
        const state = captureAresPresentationState(worldWithUnits());

        expect(state.cameos.length).toBe(1);
        expect(state.cameos[0]).toMatchObject({
            unitId: "u1",
            source: "pcx",
            assetName: "HERO.PCX",
        });
        expect(state.ifvModes.length).toBe(1);
        expect(state.ifvModes[0]).toMatchObject({ unitId: "u2", mode: 2 });
        expect(state.weaponVisuals.length).toBe(1);
        expect(state.weaponVisuals[0]).toMatchObject({
            weaponName: "TankShell",
            beamColor: "ff0000",
            waveEnabled: true,
        });
        expect(state.superWeaponPresentations.length).toBe(1);
        expect(state.superWeaponPresentations[0]).toMatchObject({ weaponName: "Napalm" });
    });

    test("a round trip restores the same state", () => {
        const game = worldWithUnits();
        const captured = captureAresPresentationState(game);

        const restored = worldWithUnits();
        const result = restoreAresPresentationState(restored, captured);

        expect(result.restored).toBe(true);
        const after = captureAresPresentationState(restored);
        expect(after.cameos).toEqual(captured.cameos);
        expect(after.ifvModes).toEqual(captured.ifvModes);
        expect(after.weaponVisuals).toEqual(captured.weaponVisuals);
        expect(after.superWeaponPresentations).toEqual(captured.superWeaponPresentations);
    });

    test("a corrupt state is refused and nothing is changed", () => {
        const game = worldWithUnits();
        const before = captureAresPresentationState(game);

        for (const corrupt of [
            undefined,
            null,
            "not a state",
            { version: 99, cameos: [], weaponVisuals: [], superWeaponPresentations: [], ifvModes: [] },
            { version: 1, cameos: "not an array", weaponVisuals: [], superWeaponPresentations: [], ifvModes: [] },
            { version: 1, cameos: [{ unitId: 5 }], weaponVisuals: [], superWeaponPresentations: [], ifvModes: [] },
            { version: 1, cameos: [], weaponVisuals: [], superWeaponPresentations: [], ifvModes: [{ unitId: "u1", mode: -1 }] },
        ]) {
            const result = restoreAresPresentationState(game, corrupt);
            expect(result.restored).toBe(false);
        }

        expect(captureAresPresentationState(game)).toEqual(before);
    });

    test("a state that references a unit that is not in the world is refused", () => {
        const game = worldWithUnits();
        const state = createAresPresentationState();
        state.cameos.push({ unitId: "not-in-the-world", source: "pcx" });

        const result = restoreAresPresentationState(game, state);

        expect(result.restored).toBe(false);
        expect(result.reason).toContain("not-in-the-world");
    });

    test("the validation accepts a well-formed state", () => {
        const state = captureAresPresentationState(worldWithUnits());
        expect(validateAresPresentationState(state)).toEqual(state);
    });

    test("an empty state is valid and restores nothing", () => {
        const state = createAresPresentationState();
        expect(validateAresPresentationState(state)).toEqual(state);

        const game = worldWithUnits();
        const result = restoreAresPresentationState(game, state);
        expect(result.restored).toBe(true);
    });
});
