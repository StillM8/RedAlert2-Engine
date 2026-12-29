import { describe, expect, test } from "bun:test";
import {
    aresSecretLabBoonValue,
    aresSecretLabExpectedValue,
} from "@/extensions/ares/AresAiData";
import { buildAresSecretLabValue } from "@/game/ai/thirdpartbot/builtIn/bot/logic/common/aresAiContext";
import { EngineerMissionFactory } from "@/game/ai/thirdpartbot/builtIn/bot/logic/mission/missions/engineerMission";

/**
 * Ares secret lab AI behaviour.
 *
 * Ares rolls ONE boon from `SecretLab.PossibleBoons` when a lab is captured.
 * The AI cannot know which boon it will get, so the honest measure is the
 * EXPECTED value of the authored list — and a lab whose boons are all
 * worthless is not worth a detour.
 */

function gameWithSecretLab(boons: any[], buildingRules: any = { secretLab: true }): any {
    return {
        getGeneralRules: () => ({
            legacySecretLabPayouts: true,
            secretLabRules: {
                boons,
                generateOnCapture: true,
                requiredHouses: [],
                forbiddenHouses: [],
            },
        }),
        getGameObjectData: () => ({ rules: buildingRules }),
        getVisibleUnits: () => [],
    };
}

describe("Explicit legacy secret lab payout AI", () => {
    test("unmarked authoring and native plans do not receive the legacy bonus priority", () => {
        const game = gameWithSecretLab([{kind:"money",number:4000}]);
        expect(buildAresSecretLabValue(game,{secretLab:true,secretLabProduction:{options:["E1"],fixed:[],generateOnCapture:false}})).toBe(0);
        const general = game.getGeneralRules();
        expect(buildAresSecretLabValue({...game,getGeneralRules:()=>({...general,legacySecretLabPayouts:false})},{secretLab:true})).toBe(0);
    });
    test("a money boon is worth its face value", () => {
        expect(aresSecretLabBoonValue({ kind: "money", number: 5000 })).toBe(5000);
        expect(aresSecretLabBoonValue({ kind: "money", number: 0 })).toBe(0);
    });

    test("a unit boon is worth a modest purchase", () => {
        expect(aresSecretLabBoonValue({ kind: "vehicle" })).toBeGreaterThan(0);
        expect(aresSecretLabBoonValue({ kind: "infantry" })).toBeGreaterThan(0);
    });

    test("an unknown boon is worth nothing to the AI", () => {
        // The runtime preserves an unknown boon verbatim, but the AI cannot
        // value it, so it must not chase the lab for it.
        expect(aresSecretLabBoonValue({ kind: "custom-mod-boon" })).toBe(0);
    });

    test("the expected value is the average of the authored boons", () => {
        const boons = [
            { kind: "money", number: 1000 },
            { kind: "money", number: 3000 },
        ];

        expect(aresSecretLabExpectedValue(boons)).toBe(2000);
    });

    test("a content with no authored boons has no expected value", () => {
        expect(aresSecretLabExpectedValue([])).toBe(0);
        expect(aresSecretLabExpectedValue(undefined)).toBe(0);
    });

    test("the AI reads the authored boon list from the general rules", () => {
        const game = gameWithSecretLab([{ kind: "money", number: 4000 }]);

        expect(buildAresSecretLabValue(game, { secretLab: true })).toBe(4000);
    });

    test("a building that is not a secret lab has no secret lab value", () => {
        const game = gameWithSecretLab([{ kind: "money", number: 4000 }]);

        expect(buildAresSecretLabValue(game, { secretLab: false })).toBe(0);
        expect(buildAresSecretLabValue(game, {})).toBe(0);
    });

    test("a content with no secret lab rules has no secret lab value", () => {
        const game: any = {
            getGeneralRules: () => ({}),
            getGameObjectData: () => ({ rules: { secretLab: true } }),
        };

        expect(buildAresSecretLabValue(game, { secretLab: true })).toBe(0);
    });

    test("a lab with a good boon outbids an ordinary tech grab", () => {
        const boons = [{ kind: "money", number: 20000 }];
        const game = gameWithSecretLab(boons);

        const labPriority = 100 + Math.round(buildAresSecretLabValue(game, { secretLab: true }) / 100);
        const plainPriority = 100;

        expect(labPriority).toBeGreaterThan(plainPriority);
    });

    test("a lab with no usable boon keeps the plain capture priority", () => {
        const game = gameWithSecretLab([{ kind: "custom-mod-boon" }]);

        const labPriority = 100 + Math.round(buildAresSecretLabValue(game, { secretLab: true }) / 100);

        expect(labPriority).toBe(100);
    });

    test("a secret lab is a capture target even without a cash payout", () => {
        // The lab's value is the BOON, not the building's cash output, so a
        // lab with no produceCashAmount must still be capturable.
        const added: any[] = [];
        const labId = 77;
        const game: any = {
            getCurrentTick: () => 1000,
            getPlayerData: () => ({ name: "AI", country: { side: 0 } }),
            getVisibleUnits: (_player: string, _relation: string, filter: (rules: any) => boolean) =>
                // The filter is the engine's own capturable/cash filter; the
                // lab passes because the mission adds `secretLab === true`.
                (filter({ capturable: true, produceCashAmount: 0, secretLab: true }) ? [labId] : []),
            getGameObjectData: () => ({
                id: labId,
                rules: { capturable: true, produceCashAmount: 0, secretLab: true },
            }),
            getGeneralRules: () => ({
                legacySecretLabPayouts: true,
                secretLabRules: {
                    boons: [{ kind: "money", number: 10000 }],
                    generateOnCapture: true,
                    requiredHouses: [],
                    forbiddenHouses: [],
                },
            }),
        };
        const missionController: any = {
            addMission: (mission: any) => added.push(mission),
            getMissions: () => [],
        };

        EngineerMissionFactory.prototype.maybeCreateMissions.call(
            new EngineerMissionFactory(),
            { game, player: { name: "AI" } } as any,
            missionController,
            () => undefined,
        );

        expect(added).toHaveLength(1);
        // The lab's good boon makes its mission outbid the plain capture.
        expect(added[0].getPriority()).toBeGreaterThan(100);
    });
});
