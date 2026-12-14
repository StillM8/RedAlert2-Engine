import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { parseAresAIGeneralRules } from "@/extensions/ares/AresAIGeneralRules";
import { AiWallSegment } from "@/game/ai/thirdpartbot/builtIn/bot/logic/building/buildingRules";
import { calculateMoney } from "@/game/ai/thirdpartbot/builtIn/bot/logic/threat/sectorThreat";

function generalRules(values: Record<string, string>): any {
    const section = new IniSection("General");
    for (const [key, value] of Object.entries(values)) {
        section.set(key, value);
    }
    return { aresAI: parseAresAIGeneralRules(section) };
}

/**
 * A minimal map API that reports a fixed tiberium value per tile.
 */
function mapApiWithOre(ore: number, gems: number = 0): any {
    return {
        getTilesInRect: () => [{}, {}],
        getTileResourceData: () => ({ ore, gems }),
    };
}

describe("the built-in AI honours the Ares wall flags", () => {
    const wallRules = { name: "GAWALL", cost: 20 } as any;

    test("without AICanMakeWall the AI never asks for a wall", () => {
        const wall = new AiWallSegment();
        const game = {
            getGeneralRules: () => generalRules({}),
            getVisibleUnits: () => [],
        } as any;
        const playerData = { name: "AI", startLocation: { x: 0, y: 0 } } as any;
        expect(wall.getPriority(game, playerData, wallRules, null)).toBe(0);
        expect(wall.getPlacementLocation(game, playerData, wallRules)).toBeUndefined();
    });

    test("with AICanMakeWall the AI asks for walls once it has defences", () => {
        const wall = new AiWallSegment();
        const game = {
            getGeneralRules: () => generalRules({ AICanMakeWall: "yes" }),
            getVisibleUnits: (_name: string, _scope: string, filter: (r: any) => boolean) =>
                filter({ name: "GAPILL", isBaseDefense: true }) ? [1] : [],
        } as any;
        const playerData = { name: "AI", startLocation: { x: 0, y: 0 } } as any;
        expect(wall.getPriority(game, playerData, wallRules, null)).toBeGreaterThan(0);
    });

    test("without AICanMakeWall a base with defences still gets no walls", () => {
        const wall = new AiWallSegment();
        const game = {
            getGeneralRules: () => generalRules({}),
            getVisibleUnits: (_name: string, _scope: string, filter: (r: any) => boolean) =>
                filter({ name: "GAPILL", isBaseDefense: true }) ? [1] : [],
        } as any;
        const playerData = { name: "AI", startLocation: { x: 0, y: 0 } } as any;
        expect(wall.getPriority(game, playerData, wallRules, null)).toBe(0);
    });

    test("the wall run stops at its hard cap instead of looping", () => {
        const wall = new AiWallSegment();
        const game = {
            getGeneralRules: () => generalRules({ AICanMakeWall: "yes" }),
            getVisibleUnits: (_name: string, _scope: string, filter: (r: any) => boolean) =>
                filter({ name: "GAWALL" }) ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] :
                    filter({ name: "GAPILL", isBaseDefense: true }) ? [1] : [],
        } as any;
        const playerData = { name: "AI", startLocation: { x: 0, y: 0 } } as any;
        // A negative priority is the hard "stop requesting" signal.
        expect(wall.getPriority(game, playerData, wallRules, null)).toBe(-1);
    });
});

describe("the built-in AI honours the Ares tiberium factor", () => {
    test("without AINoTibFactor the sector value is unchanged", () => {
        const mapApi = mapApiWithOre(100);
        expect(calculateMoney(0, 0, 2, mapApi)).toBe(200);
        expect(calculateMoney(0, 0, 2, mapApi, 1)).toBe(200);
    });

    test("AINoTibFactor scales the tiberium the AI values", () => {
        const mapApi = mapApiWithOre(100);
        expect(calculateMoney(0, 0, 2, mapApi, 2)).toBe(400);
        expect(calculateMoney(0, 0, 2, mapApi, 0.5)).toBe(100);
    });
});
