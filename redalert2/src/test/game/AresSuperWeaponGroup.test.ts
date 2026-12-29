import { describe, expect, test } from "bun:test";
import { SuperweaponOfficer } from "@/game/ai/thirdpartbot/builtIn/bot/logic/superweapons";
import { SuperWeaponStatus } from "@/game/SuperWeapon";

/**
 * The Ares `SW.Group`.
 *
 * Ares lets a superweapon name a group, and the Iron Curtain team script
 * fires the Iron Curtain of the group the script names. The AI prefers that
 * weapon, so the bot and the script agree on which curtain fires.
 */
describe("the Ares superweapon group", () => {
    /** A ready superweapon of the given group. */
    function weapon(name: string, group?: number): any {
        return {
            playerName: "Player 1",
            name,
            type: 1,
            status: SuperWeaponStatus.Ready,
            ...(group === undefined ? {} : { ares: { swGroup: group } }),
        };
    }

    test("the lowest group is preferred", () => {
        const officer = new SuperweaponOfficer({} as any);
        const chosen = (officer as any).pickGroupPreferred([
            weapon("CURTAIN_B", 5),
            weapon("CURTAIN_A", 2),
        ]);
        expect(chosen?.name).toBe("CURTAIN_A");
    });

    test("the group the team's script names wins", () => {
        const officer = new SuperweaponOfficer({} as any);
        // The retail team script fires the Iron Curtain of the group it
        // names, so that group is the one to fire.
        const chosen = (officer as any).pickGroupPreferred([
            weapon("CURTAIN_A", 2),
            weapon("CURTAIN_B", 7),
        ], 7);
        expect(chosen?.name).toBe("CURTAIN_B");
    });

    test("a group the content does not name falls back to the lowest", () => {
        const officer = new SuperweaponOfficer({} as any);
        const chosen = (officer as any).pickGroupPreferred([
            weapon("CURTAIN_A", 2),
            weapon("CURTAIN_B", 7),
        ], 99);
        expect(chosen?.name).toBe("CURTAIN_A");
    });

    test("a content that authors no group keeps the ordinary behaviour", () => {
        const officer = new SuperweaponOfficer({} as any);
        expect((officer as any).pickGroupPreferred([
            weapon("CURTAIN_A"),
            weapon("CURTAIN_B"),
        ])).toBeUndefined();
    });

    test("a single grouped weapon is not a choice", () => {
        const officer = new SuperweaponOfficer({} as any);
        // There is nothing to choose between, so the ordinary behaviour stands.
        expect((officer as any).pickGroupPreferred([
            weapon("CURTAIN_A", 2),
            weapon("OTHER"),
        ])).toBeUndefined();
    });

    test("the choice is stable", () => {
        const officer = new SuperweaponOfficer({} as any);
        const first = (officer as any).pickGroupPreferred([
            weapon("CURTAIN_B", 5),
            weapon("CURTAIN_A", 2),
        ]);
        const second = (officer as any).pickGroupPreferred([
            weapon("CURTAIN_A", 2),
            weapon("CURTAIN_B", 5),
        ]);
        expect(first?.name).toBe(second?.name);
    });
});
