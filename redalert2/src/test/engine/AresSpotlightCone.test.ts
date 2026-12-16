import { describe, expect, test } from "bun:test";
import { AresSpotlightConeFx } from "@/engine/renderable/fx/AresSpotlightConeFx";
import { AresSpotlightRules } from "@/extensions/ares/AresSpotlightRules";

/**
 * The cone of light a spotlight throws.
 *
 * Antares builds the cone from three points: the top of the cone at
 * `Spotlight.StartHeight`, and two lower points 30 and 180 below it, which
 * may not fall below the vanilla heights they replace.
 */
describe("the spotlight's cone", () => {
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

    test("the cone is built from the authored height and the two below it", () => {
        const cone = new AresSpotlightConeFx(
            rules({ startHeight: 600 }),
            { x: 0, y: 0, z: 0 } as any,
            { x: 0, y: -1, z: 0 } as any,
            undefined as any,
        );
        const heights = cone.getConeHeights();
        expect(heights.upper).toBe(600);
        expect(heights.middle).toBe(570);
        expect(heights.lower).toBe(420);
    });

    test("the two lower points may not fall below the vanilla heights", () => {
        const cone = new AresSpotlightConeFx(
            rules({ startHeight: 430 }),
            { x: 0, y: 0, z: 0 } as any,
            { x: 0, y: -1, z: 0 } as any,
            undefined as any,
        );
        const heights = cone.getConeHeights();
        // 430 - 30 is 400, which is the floor, and 430 - 180 is 250.
        expect(heights.middle).toBe(400);
        expect(heights.lower).toBe(250);
    });

    test("a low start height still gives the vanilla floors", () => {
        const cone = new AresSpotlightConeFx(
            rules({ startHeight: 100 }),
            { x: 0, y: 0, z: 0 } as any,
            { x: 0, y: -1, z: 0 } as any,
            undefined as any,
        );
        const heights = cone.getConeHeights();
        expect(heights.upper).toBe(100);
        expect(heights.middle).toBe(400);
        expect(heights.lower).toBe(250);
    });

    test("a colour channel that is turned off is not in the cone", () => {
        const cone = new AresSpotlightConeFx(
            rules({ disableRed: true }),
            { x: 0, y: 0, z: 0 } as any,
            { x: 0, y: -1, z: 0 } as any,
            undefined as any,
        );
        expect((cone as any).color.getHex()).toBe(0x00ffff);
    });

    test("a cone with every channel turned off is black", () => {
        const cone = new AresSpotlightConeFx(
            rules({ disableRed: true, disableGreen: true, disableBlue: true }),
            { x: 0, y: 0, z: 0 } as any,
            { x: 0, y: -1, z: 0 } as any,
            undefined as any,
        );
        expect((cone as any).color.getHex()).toBe(0x000000);
    });
});
