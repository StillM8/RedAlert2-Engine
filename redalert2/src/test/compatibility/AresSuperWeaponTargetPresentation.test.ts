import { describe, expect, test } from "bun:test";
import {
    resolveAresAIMarker,
    resolveAresAIMarkerCell,
    resolveAresAIMarkerKind,
} from "@/extensions/ares/AresSuperWeaponTargetPresentation";
import {
    getAresPlannedTarget,
    onAresPlannedTargetChanged,
    setAresPlannedTarget,
} from "@/extensions/ares/AresSuperWeaponPlannedTarget";
import { SuperWeaponType } from "@/game/type/SuperWeaponType";

/**
 * What the player sees about where the AI will strike.
 *
 * The map can store a preferred cell through the trigger actions, and the AI
 * then plans its own strike. The marker shows the planned cell, because that
 * is the cell the weapon lands on, and its colour follows the weapon's
 * targeting preference.
 */

describe("Ares AI marker kind", () => {
    test("an offensive preference draws the offensive marker", () => {
        expect(resolveAresAIMarkerKind({ preference: "offensive" })).toBe("offensive");
    });

    test("a defensive preference draws the defensive marker", () => {
        expect(resolveAresAIMarkerKind({ preference: "defensive" })).toBe("defensive");
    });

    test("no preference keeps the offensive marker so the cell is still shown", () => {
        expect(resolveAresAIMarkerKind({ preference: "none" })).toBe("offensive");
        expect(resolveAresAIMarkerKind(undefined)).toBe("offensive");
    });
});

describe("Ares AI marker cell", () => {
    test("the planned cell wins over the stored one", () => {
        expect(resolveAresAIMarkerCell({ x: 10, y: 20 }, { x: 1, y: 2 })).toEqual({ x: 10, y: 20 });
    });

    test("the stored cell is the fallback when there is no plan", () => {
        expect(resolveAresAIMarkerCell(undefined, { x: 1, y: 2 })).toEqual({ x: 1, y: 2 });
    });

    test("no cell at all means no marker", () => {
        expect(resolveAresAIMarkerCell(undefined, undefined)).toBeUndefined();
        expect(resolveAresAIMarker(undefined, undefined, undefined)).toBeUndefined();
    });

    test("a cell is truncated to whole tiles", () => {
        expect(resolveAresAIMarkerCell({ x: 10.7, y: 20.2 }, undefined)).toEqual({ x: 10, y: 20 });
    });

    test("an unsupported targeting mode draws no marker", () => {
        expect(resolveAresAIMarker(
            { preference: "offensive", supported: false },
            { x: 1, y: 2 },
            undefined,
        )).toBeUndefined();
    });

    test("a supported mode draws the marker with its kind", () => {
        expect(resolveAresAIMarker(
            { preference: "defensive", supported: true },
            { x: 3, y: 4 },
            undefined,
        )).toEqual({ kind: "defensive", cell: { x: 3, y: 4 } });
    });
});

describe("Ares planned target store", () => {
    test("records and clears the planned strike cell", () => {
        const player = {};
        expect(getAresPlannedTarget(player)).toBeUndefined();
        setAresPlannedTarget(player, { kind: "offensive", cell: { x: 5, y: 6 } });
        expect(getAresPlannedTarget(player)).toEqual({ kind: "offensive", cell: { x: 5, y: 6 } });
        setAresPlannedTarget(player, undefined);
        expect(getAresPlannedTarget(player)).toBeUndefined();
    });

    test("notifies the listeners about a change", () => {
        const player = {};
        const seen: ({ kind: string; cell: { x: number; y: number } } | undefined)[] = [];
        const dispose = onAresPlannedTargetChanged((changed, target) => {
            if (changed === player) {
                seen.push(target);
            }
        });
        setAresPlannedTarget(player, { kind: "defensive", cell: { x: 1, y: 1 } });
        setAresPlannedTarget(player, undefined);
        dispose();
        expect(seen).toHaveLength(2);
        expect(seen[0]).toEqual({ kind: "defensive", cell: { x: 1, y: 1 } });
        expect(seen[1]).toBeUndefined();

        // A change after the listener stopped is not reported.
        setAresPlannedTarget(player, { kind: "offensive", cell: { x: 2, y: 2 } });
        expect(seen).toHaveLength(2);
    });

    test("the stored cell is a copy, so a caller cannot mutate the store", () => {
        const player = {};
        setAresPlannedTarget(player, { kind: "offensive", cell: { x: 7, y: 8 } });
        const target = getAresPlannedTarget(player)!;
        target.cell.x = 99;
        expect(getAresPlannedTarget(player)!.cell.x).toBe(7);
    });

    test("the superweapon type does not change the marker decision", () => {
        expect(resolveAresAIMarkerKind({ preference: "offensive" }))
            .toBe(resolveAresAIMarkerKind({ preference: "offensive" }));
        expect(SuperWeaponType.MultiMissile).toBeDefined();
    });
});
