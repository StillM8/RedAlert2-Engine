import { describe, expect, test } from "bun:test";
import {
    getAresPreferredTargetingCell,
    onAresPreferredTargetingCellChanged,
    setAresPreferredTargetingCell,
} from "@/extensions/ares/AresSuperWeaponTargetingCell";
import { AresPreferredCellMarkerFx } from "@/engine/renderable/fx/AresPreferredCellMarkerFx";
import { setAresPlannedTarget } from "@/extensions/ares/AresSuperWeaponPlannedTarget";
import { AresPreferredCellFxHandler } from "@/engine/renderable/fx/handler/AresPreferredCellFxHandler";

/**
 * The marker that shows the player where the AI will strike.
 *
 * Ares lets a map set the cell the built-in AI aims its superweapons at.
 */
describe("Ares preferred targeting cell marker", () => {
    test("setting a cell tells the observers about it", () => {
        const player = {};
        const changes: unknown[] = [];
        const stop = onAresPreferredTargetingCellChanged((owner, kind, cell) => {
            changes.push({ owner, kind, cell });
        });
        try {
            setAresPreferredTargetingCell(player, "offensive", { x: 12, y: 34 });
            expect(changes.length).toBe(1);
            expect(changes[0]).toMatchObject({
                owner: player,
                kind: "offensive",
                cell: { x: 12, y: 34 },
            });
            expect(getAresPreferredTargetingCell(player, "offensive")).toEqual({ x: 12, y: 34 });
        }
        finally {
            stop();
        }
    });

    test("clearing a cell tells the observers about it too", () => {
        const player = {};
        setAresPreferredTargetingCell(player, "defensive", { x: 1, y: 2 });
        const changes: unknown[] = [];
        const stop = onAresPreferredTargetingCellChanged((owner, kind, cell) => {
            changes.push({ owner, kind, cell });
        });
        try {
            setAresPreferredTargetingCell(player, "defensive", undefined);
            expect(changes.length).toBe(1);
            expect(changes[0]).toMatchObject({ kind: "defensive", cell: undefined });
            expect(getAresPreferredTargetingCell(player, "defensive")).toBeUndefined();
        }
        finally {
            stop();
        }
    });

    test("the marker is drawn for the local player only", () => {
        const localPlayer = {};
        const otherPlayer = {};
        const effects: any[] = [];
        const handler = new AresPreferredCellFxHandler(
            { localPlayer },
            { addEffect: (effect: any) => effects.push(effect) },
            {} as any,
        );
        handler.init();
        try {
            setAresPreferredTargetingCell(otherPlayer, "offensive", { x: 5, y: 6 });
            expect(effects.length).toBe(0);

            setAresPreferredTargetingCell(localPlayer, "offensive", { x: 7, y: 8 });
            expect(effects.length).toBe(1);
            expect(effects[0]).toBeInstanceOf(AresPreferredCellMarkerFx);
        }
        finally {
            handler.dispose();
        }
    });

    test("the marker is replaced when the cell changes, not stacked", () => {
        const localPlayer = {};
        const effects: any[] = [];
        const handler = new AresPreferredCellFxHandler(
            { localPlayer },
            { addEffect: (effect: any) => effects.push(effect) },
            {} as any,
        );
        handler.init();
        try {
            setAresPreferredTargetingCell(localPlayer, "offensive", { x: 1, y: 1 });
            const first = effects[0];
            setAresPreferredTargetingCell(localPlayer, "offensive", { x: 2, y: 2 });
            expect(effects.length).toBe(2);
            // The first marker was removed when the cell changed.
            expect(first["removed"]).toBe(true);
        }
        finally {
            handler.dispose();
        }
    });

    test("an offensive and a defensive preference are shown separately", () => {
        const localPlayer = {};
        const effects: any[] = [];
        const handler = new AresPreferredCellFxHandler(
            { localPlayer },
            { addEffect: (effect: any) => effects.push(effect) },
            {} as any,
        );
        handler.init();
        try {
            setAresPreferredTargetingCell(localPlayer, "offensive", { x: 1, y: 1 });
            setAresPreferredTargetingCell(localPlayer, "defensive", { x: 9, y: 9 });
            expect(effects.length).toBe(2);
            // The two kinds are drawn in different colours, so the player can
            // tell an offensive strike from a defensive one.
            const colors = effects.map((effect) => effect.markerColor);
            expect(new Set(colors).size).toBe(2);
        }
        finally {
            handler.dispose();
        }
    });

    test("the cell the AI has planned to strike wins over the stored one", () => {
        // The plan is what the weapon will land on, so it is the cell the
        // player needs to see. The stored preference is the fallback.
        const localPlayer = {};
        const effects: any[] = [];
        const handler = new AresPreferredCellFxHandler(
            { localPlayer },
            { addEffect: (effect: any) => effects.push(effect) },
            {} as any,
        );
        handler.init();
        try {
            setAresPreferredTargetingCell(localPlayer, "offensive", { x: 1, y: 1 });
            expect(effects.length).toBe(1);

            setAresPlannedTarget(localPlayer, { kind: "offensive", cell: { x: 7, y: 8 } });
            // The marker is replaced rather than stacked.
            expect(effects.length).toBe(2);
            expect(effects[0]["removed"]).toBe(true);
        }
        finally {
            handler.dispose();
        }
    });

    test("a preference set before the world opened is still shown", () => {
        const localPlayer = {};
        setAresPreferredTargetingCell(localPlayer, "offensive", { x: 4, y: 4 });
        const effects: any[] = [];
        const handler = new AresPreferredCellFxHandler(
            { localPlayer },
            { addEffect: (effect: any) => effects.push(effect) },
            {} as any,
        );
        handler.init();
        try {
            expect(effects.length).toBe(1);
        }
        finally {
            handler.dispose();
        }
    });
});
