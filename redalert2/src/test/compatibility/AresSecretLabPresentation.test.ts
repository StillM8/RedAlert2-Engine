import { describe, expect, test } from "bun:test";
import {
    ARES_SECRET_LAB_ANIMATION,
    ARES_SECRET_LAB_SOUND,
    getAresSecretLabPresentationHash,
    resolveAresSecretLabPresentation,
    resolveAresSecretLabRevealPresentation,
} from "@/extensions/ares/AresSecretLabPresentation";
import { AresSecretLabService } from "@/extensions/ares/AresSecretLabRuntime";
import { parseAresSecretLabBoon, parseAresSecretLabRules } from "@/extensions/ares/AresSecretLabs";
import { IniFile } from "@/data/IniFile";
import { EventType } from "@/game/event/EventType";

function labGame(boons: string[]): any {
    const events: any[] = [];
    const ini = new IniFile(`[General]\nSecretLab.PossibleBoons=${boons.join(",")}\n`);
    return {
        events: { dispatch: (event: any) => events.push(event) },
        rules: {
            general: {
                secretLabRules: parseAresSecretLabRules(ini.getSection("General")!),
            },
            getObject: () => undefined,
        },
        world: { getAllObjects: () => [] },
        mapShroudTrait: undefined,
        generateRandomInt: () => 0,
        _events: events,
    };
}

describe("Ares secret lab presentation", () => {
    test("the payout plays the SECRETLAB animation and announces the capture", () => {
        const game = labGame(["Money:5000"]);
        const service = new AresSecretLabService(game);
        const owner: any = { credits: 0, playerListIndex: 0 };
        const building: any = {
            id: 7,
            owner,
            rules: { secretLab: true },
            isBuilding: () => true,
            isDestroyed: false,
            tile: { rx: 1, ry: 2, z: 0 },
        };

        const grant = service.grant(game.rules.general.secretLabRules, building, owner);
        expect(grant).toBeDefined();
        expect(grant!.delivered).toBe(true);
        expect(grant!.presentation?.animation).toBe(ARES_SECRET_LAB_ANIMATION);
        expect(grant!.presentation?.sound).toBe(ARES_SECRET_LAB_SOUND);

        const anims = game._events.filter((event: any) => event.type === EventType.TriggerAnim);
        expect(anims).toHaveLength(1);
        expect(anims[0].name).toBe(ARES_SECRET_LAB_ANIMATION);

        const evas = game._events.filter((event: any) => event.type === EventType.TriggerEva);
        expect(evas).toHaveLength(1);
        expect(evas[0].soundId).toBe(ARES_SECRET_LAB_SOUND);
    });

    test("the reveal boon uncovers the map and plays the reveal presentation", () => {
        const game = labGame(["Reveal"]);
        let revealedFor: any = undefined;
        game.mapShroudTrait = {
            revealAllForPlayer: (player: any) => { revealedFor = player; },
            getPlayerShroud: () => ({}),
        };
        const service = new AresSecretLabService(game);
        const owner: any = { credits: 0, playerListIndex: 0 };
        const building: any = {
            id: 8,
            owner,
            rules: { secretLab: true },
            isBuilding: () => true,
            isDestroyed: false,
            tile: { rx: 1, ry: 2, z: 0 },
        };

        const grant = service.grant(game.rules.general.secretLabRules, building, owner);
        expect(grant!.delivered).toBe(true);
        expect(revealedFor).toBe(owner);
        // The reveal plays the same lab flourish, so the player sees it.
        expect(grant!.presentation?.animation).toBe(ARES_SECRET_LAB_ANIMATION);
        const anims = game._events.filter((event: any) => event.type === EventType.TriggerAnim);
        expect(anims).toHaveLength(1);
    });

    test("a veterancy boon promotes the house's units", () => {
        const game = labGame(["Veterancy:1"]);
        const promoted: number[] = [];
        game.world = {
            getAllObjects: () => [
                { id: 2, owner: house, isTechno: () => true, veteranLevel: 0, veteranTrait: { promoteToRank: (rank: number) => promoted.push(rank) } },
                { id: 1, owner: house, isTechno: () => true, veteranLevel: 0, veteranTrait: { promoteToRank: (rank: number) => promoted.push(rank) } },
            ],
        };
        const house: any = { credits: 0, playerListIndex: 0 };
        const service = new AresSecretLabService(game);
        const building: any = {
            id: 9,
            owner: house,
            rules: { secretLab: true },
            isBuilding: () => true,
            isDestroyed: false,
            tile: { rx: 1, ry: 2, z: 0 },
        };

        const grant = service.grant(game.rules.general.secretLabRules, building, house);
        expect(grant!.delivered).toBe(true);
        // The units are visited in a stable id order, so the promotion is
        // deterministic across peers.
        expect(promoted).toEqual([1, 1]);
    });

    test("the presentation selection is part of the canonical fingerprint", () => {
        const game = labGame(["Money:5000"]);
        const service = new AresSecretLabService(game);
        const owner: any = { credits: 0, playerListIndex: 0 };
        const building: any = {
            id: 7,
            owner,
            rules: { secretLab: true },
            isBuilding: () => true,
            isDestroyed: false,
            tile: { rx: 1, ry: 2, z: 0 },
        };
        service.grant(game.rules.general.secretLabRules, building, owner);
        const withPresentation = service.getHash();

        // A service with the same grant but a different presentation hashes
        // differently, so a divergence in what is on screen is detectable.
        const other = new AresSecretLabService(game);
        const state = service.captureState();
        state.grants[0].presentation = { animation: "OTHER", sound: "OTHER" };
        other.restoreState(state);
        expect(other.getHash()).not.toBe(withPresentation);
    });

    test("the authored presentation overrides the defaults", () => {
        const presentation = resolveAresSecretLabPresentation({
            animation: "MYLAB",
            sound: "MYSOUND",
        });
        expect(presentation.animation).toBe("MYLAB");
        expect(presentation.sound).toBe("MYSOUND");

        const reveal = resolveAresSecretLabRevealPresentation({ animation: "MYLAB" });
        expect(reveal.animation).toBe("MYLAB");
        expect(reveal.sound).toBe(ARES_SECRET_LAB_SOUND);
    });

    test("the presentation hash separates different selections", () => {
        const a = resolveAresSecretLabPresentation({});
        const b = resolveAresSecretLabPresentation({ animation: "OTHER" });
        expect(getAresSecretLabPresentationHash(a)).not.toBe(getAresSecretLabPresentationHash(b));
        expect(getAresSecretLabPresentationHash(a)).toBe(getAresSecretLabPresentationHash(a));
    });

    test("a malformed presentation in the state is rejected", () => {
        const service = new AresSecretLabService({} as any);
        expect(() => service.validateState({
            version: 1,
            nextBoonSerial: 2,
            grants: [{
                serial: 1,
                buildingId: 1,
                ownerIndex: 0,
                boonId: "money:100",
                delivered: true,
                presentation: { animation: 42 },
            }],
        })).toThrow(/presentation/i);
    });

    test("the boon vocabulary accepts the aliases the content uses", () => {
        expect(parseAresSecretLabBoon("Cash:100").kind).toBe("money");
        expect(parseAresSecretLabBoon("Credits:100").kind).toBe("money");
        expect(parseAresSecretLabBoon("Veteran:1").kind).toBe("veterancy");
        expect(parseAresSecretLabBoon("Promotion:1").kind).toBe("veterancy");
        expect(parseAresSecretLabBoon("Map").kind).toBe("reveal");
        expect(parseAresSecretLabBoon("Plane:Hawk").kind).toBe("aircraft");
    });
});
