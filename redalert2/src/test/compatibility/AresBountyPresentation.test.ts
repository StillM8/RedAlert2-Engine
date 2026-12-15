import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { ObjectType } from "@/engine/type/ObjectType";
import {
    ARES_BOUNTY_TEXT_BUILDING_HEIGHT_LEPTONS,
    ARES_BOUNTY_TEXT_FRAMES,
    ARES_BOUNTY_TEXT_HEIGHT_LEPTONS,
    ARES_BOUNTY_TEXT_HOLD_FRAMES,
    formatAresBountyText,
    resolveAresBountyTextHeight,
    resolveAresBountyTextPresentation,
    resolveAresBountyVictimHouse,
} from "@/extensions/ares/AresBountyPresentation";
import {
    parseAresBountyTechnoRules,
    resolveAresBountyAward,
    resolveAresBountyDisplayRecipient,
} from "@/extensions/ares/AresBounty";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";

/**
 * The retail presentation of an Ares bounty.
 *
 * Antares shows the amount as a signed flying string above the victim: green
 * for a gain, red for a loss, holding still and then rising. A mind-controlled
 * victim belongs to the house that controls it, and a missile shows the
 * amount on its carrier instead.
 */

function player(name: string, givesBounty = true): any {
    return {
        name,
        credits: 0,
        country: { givesBounty, id: name },
        isNeutral: false,
        isCombatant: () => true,
        getOwnedObjectsByType: () => [],
    };
}

function bountyRules(value = 100): any {
    const section = new IniSection("BountyHunter");
    section.set("Bounty", "yes");
    section.set("Bounty.Value", String(value));
    return parseAresBountyTechnoRules(section)!;
}

function victimRules(value = 50): any {
    const section = new IniSection("BountyVictim");
    section.set("Bounty.Value", String(value));
    return parseAresBountyTechnoRules(section)!;
}

function gameStub(): any {
    return {
        rules: { general: { bountyEnablers: [] }, audioVisual: { bountyDisplay: false } },
        alliances: { areAllied: () => false },
        areFriendly: (source: any, target: any) => source.owner === target.owner,
    };
}

describe("Ares bounty text formatting", () => {
    test("formats a signed dollar amount", () => {
        expect(formatAresBountyText(250)).toBe("+$250");
        expect(formatAresBountyText(-250)).toBe("-$250");
        expect(formatAresBountyText(0)).toBe("$0");
    });

    test("anchors above a unit at a fixed height", () => {
        expect(resolveAresBountyTextHeight({ amount: 10 })).toBe(ARES_BOUNTY_TEXT_HEIGHT_LEPTONS);
        expect(ARES_BOUNTY_TEXT_HEIGHT_LEPTONS).toBe(256);
    });

    test("anchors above a building by the building's own height", () => {
        expect(resolveAresBountyTextHeight({ amount: 10, isBuilding: true, buildingHeight: 3 }))
            .toBe(ARES_BOUNTY_TEXT_BUILDING_HEIGHT_LEPTONS * 3);
        expect(ARES_BOUNTY_TEXT_BUILDING_HEIGHT_LEPTONS).toBe(104);
    });

    test("uses the retail frame budget", () => {
        const presentation = resolveAresBountyTextPresentation({ amount: 100 });
        expect(presentation.frames).toBe(ARES_BOUNTY_TEXT_FRAMES);
        expect(presentation.holdFrames).toBe(ARES_BOUNTY_TEXT_HOLD_FRAMES);
        expect(ARES_BOUNTY_TEXT_FRAMES).toBe(75);
        expect(ARES_BOUNTY_TEXT_HOLD_FRAMES).toBe(70);
    });

    test("paints a gain green and a loss red", () => {
        expect(resolveAresBountyTextPresentation({ amount: 100 }).color).toBe("#00ff00");
        expect(resolveAresBountyTextPresentation({ amount: -100 }).color).toBe("#ff0000");
    });

    test("a shrouded or hidden victim shows no string", () => {
        expect(resolveAresBountyTextPresentation({ amount: 100, shrouded: true }).visible).toBe(false);
        expect(resolveAresBountyTextPresentation({ amount: 100, hidden: true }).visible).toBe(false);
        expect(resolveAresBountyTextPresentation({ amount: 100 }).visible).toBe(true);
    });

    test("a zero amount shows no string", () => {
        expect(resolveAresBountyTextPresentation({ amount: 0 }).visible).toBe(false);
    });
});

describe("Ares bounty victim house", () => {
    test("a mind-controlled victim belongs to the house that controls it", () => {
        const controllerHouse = player("Soviet");
        const originalHouse = player("Allied");
        const target: any = {
            owner: controllerHouse,
            mindControllableTrait: {
                getOriginalOwner: () => originalHouse,
                isActive: () => true,
            },
        };
        // Antares reads TechnoClass::Owner, which mind control already moved
        // to the controller. The original owner is deliberately not used.
        expect(resolveAresBountyVictimHouse(target)).toBe(controllerHouse);
    });

    test("the controller's house gate decides whether a mind-controlled kill pays", () => {
        const controllerHouse = player("Soviet", true);
        const originalHouse = player("Allied", false);
        const killerHouse = player("Yuri");

        const controlledVictim: any = {
            owner: controllerHouse,
            rules: { aresBounty: victimRules(75) },
            veteranLevel: VeteranLevel.None,
            isTechno: () => true,
            mindControllableTrait: {
                getOriginalOwner: () => originalHouse,
                isActive: () => true,
            },
        };
        const award = resolveAresBountyAward(gameStub(), {
            obj: { owner: killerHouse, rules: { aresBounty: bountyRules() } },
            player: killerHouse,
        }, controlledVictim);
        expect(award?.amount).toBe(75);
    });

    test("a mind-controlled victim whose controller pays no bounty pays nothing", () => {
        const controllerHouse = player("Soviet", false);
        const originalHouse = player("Allied", true);
        const killerHouse = player("Yuri");

        const controlledVictim: any = {
            owner: controllerHouse,
            rules: { aresBounty: victimRules(75) },
            veteranLevel: VeteranLevel.None,
            isTechno: () => true,
            mindControllableTrait: {
                getOriginalOwner: () => originalHouse,
                isActive: () => true,
            },
        };
        const award = resolveAresBountyAward(gameStub(), {
            obj: { owner: killerHouse, rules: { aresBounty: bountyRules() } },
            player: killerHouse,
        }, controlledVictim);
        expect(award).toBeUndefined();
    });

    test("an ordinary victim belongs to its own house", () => {
        const house = player("Allied");
        const target: any = {
            owner: house,
            mindControllableTrait: {
                getOriginalOwner: () => house,
                isActive: () => false,
            },
        };
        expect(resolveAresBountyVictimHouse(target)).toBe(house);
    });
});

describe("Ares bounty display recipient", () => {
    test("a missile shows the amount on its carrier", () => {
        const carrier: any = { owner: player("Soviet") };
        const missile: any = { owner: carrier.owner, rules: { missileSpawn: true }, spawnOwner: carrier };
        expect(resolveAresBountyDisplayRecipient(missile)).toBe(carrier);
    });

    test("an ordinary killer shows the amount on itself", () => {
        const killer: any = { owner: player("Soviet"), rules: {} };
        expect(resolveAresBountyDisplayRecipient(killer)).toBe(killer);
    });

    test("a missile without a carrier falls back to itself", () => {
        const missile: any = { owner: player("Soviet"), rules: { missileSpawn: true } };
        expect(resolveAresBountyDisplayRecipient(missile)).toBe(missile);
    });

    test("the award carries the display recipient", () => {
        const killerHouse = player("Yuri");
        const carrier: any = { owner: player("Soviet") };
        const award = resolveAresBountyAward(gameStub(), {
            obj: { owner: killerHouse, rules: { aresBounty: bountyRules(), missileSpawn: true }, spawnOwner: carrier },
            player: killerHouse,
        }, {
            owner: player("Allied"),
            rules: { aresBounty: victimRules(60) },
            veteranLevel: VeteranLevel.None,
            isTechno: () => true,
        });
        expect(award?.displayRecipient).toBe(carrier);
    });
});
