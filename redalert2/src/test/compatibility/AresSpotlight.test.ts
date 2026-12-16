import { describe, expect, test } from "bun:test";
import {
    aresSpotlightCovers,
    aresSpotlightDetections,
    aresSpotlightFacing,
} from "@/extensions/ares/AresSpotlight";
import { AresSpotlightRules } from "@/extensions/ares/AresSpotlightRules";

/**
 * The Ares spotlight.
 *
 * A TechnoType that authors `HasSpotlight=yes` carries a light cone that
 * reaches in front of the unit. An enemy inside the cone is uncovered for
 * the owner, and the owner's triggers are told about it, so the trigger
 * events 35 and 66 fire.
 */
describe("the Ares spotlight", () => {
    /** The spotlight's configuration. */
    function rules(overrides: Partial<AresSpotlightRules> = {}): AresSpotlightRules {
        return {
            enabled: true,
            startHeight: 430,
            distance: 1024,
            attachedTo: "body",
            disableRed: false,
            disableGreen: false,
            disableBlue: false,
            disableColor: false,
            ...overrides,
        };
    }

    test("the cone covers what is in front of the unit", () => {
        const ownerTile = { rx: 0, ry: 0 };
        // Direction 0 faces north, which is -Y on the map.
        expect(aresSpotlightCovers(rules(), ownerTile, 0, { rx: 0, ry: -10 })).toBe(true);
    });

    test("the cone does not cover what is behind the unit", () => {
        const ownerTile = { rx: 0, ry: 0 };
        expect(aresSpotlightCovers(rules(), ownerTile, 0, { rx: 0, ry: 10 })).toBe(false);
        expect(aresSpotlightCovers(rules(), ownerTile, 0, { rx: 10, ry: 0 })).toBe(false);
    });

    test("the cone does not reach past its distance", () => {
        const ownerTile = { rx: 0, ry: 0 };
        expect(aresSpotlightCovers(rules({ distance: 5 }), ownerTile, 0, { rx: 0, ry: -10 })).toBe(false);
        expect(aresSpotlightCovers(rules({ distance: 5 }), ownerTile, 0, { rx: 0, ry: -3 })).toBe(true);
    });

    test("the cone follows the unit's facing", () => {
        const ownerTile = { rx: 0, ry: 0 };
        // Direction 270 faces east, which is +X on the map.
        expect(aresSpotlightCovers(rules(), ownerTile, 270, { rx: 10, ry: 0 })).toBe(true);
        expect(aresSpotlightCovers(rules(), ownerTile, 270, { rx: -10, ry: 0 })).toBe(false);
    });

    test("a cone on the turret takes the turret's facing", () => {
        const owner: any = {
            direction: 0,
            rules: { aresSpotlight: rules({ attachedTo: "turret" }) },
            turretTrait: { getFacing: () => 90 },
        };
        expect(aresSpotlightFacing(owner)).toBe(90);
    });

    test("a cone on the body takes the body's facing", () => {
        const owner: any = {
            direction: 45,
            rules: { aresSpotlight: rules({ attachedTo: "body" }) },
            turretTrait: { getFacing: () => 90 },
        };
        expect(aresSpotlightFacing(owner)).toBe(45);
    });

    test("an enemy inside the cone is found", () => {
        const owner: any = {
            tile: { rx: 0, ry: 0 },
            direction: 0,
            rules: { aresSpotlight: rules() },
        };
        const enemy: any = { id: 5, tile: { rx: 0, ry: -10 }, owner: { name: "Enemy" } };
        const detections = aresSpotlightDetections(owner, [enemy], new Set());
        expect(detections.length).toBe(1);
        expect(detections[0].enemy).toBe(enemy);
    });

    test("an enemy that was already found is not found again", () => {
        const owner: any = {
            tile: { rx: 0, ry: 0 },
            direction: 0,
            rules: { aresSpotlight: rules() },
        };
        const enemy: any = { id: 5, tile: { rx: 0, ry: -10 }, owner: { name: "Enemy" } };
        expect(aresSpotlightDetections(owner, [enemy], new Set([5])).length).toBe(0);
    });

    test("an enemy outside the cone is not found", () => {
        const owner: any = {
            tile: { rx: 0, ry: 0 },
            direction: 0,
            rules: { aresSpotlight: rules() },
        };
        const enemy: any = { id: 5, tile: { rx: 0, ry: 10 }, owner: { name: "Enemy" } };
        expect(aresSpotlightDetections(owner, [enemy], new Set()).length).toBe(0);
    });

    test("a type without a spotlight finds nothing", () => {
        const owner: any = { tile: { rx: 0, ry: 0 }, direction: 0, rules: {} };
        const enemy: any = { id: 5, tile: { rx: 10, ry: 0 }, owner: { name: "Enemy" } };
        expect(aresSpotlightDetections(owner, [enemy], new Set()).length).toBe(0);
    });

    test("a cloaked unit's spotlight finds nothing", () => {
        const owner: any = {
            tile: { rx: 0, ry: 0 },
            direction: 0,
            rules: { aresSpotlight: rules() },
            isCloaked: () => true,
        };
        const enemy: any = { id: 5, tile: { rx: 10, ry: 0 }, owner: { name: "Enemy" } };
        expect(aresSpotlightDetections(owner, [enemy], new Set()).length).toBe(0);
    });
});
