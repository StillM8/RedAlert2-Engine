import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import {
    ARES_AI_GENERAL_KEYS,
    parseAresAIGeneralRules,
    type AresAIGeneralRules,
} from "@/extensions/ares/AresAIGeneralRules";
import {
    canAiMakeWall,
    canAiRepair,
    canAiWallCheat,
    getAiAttackDelay,
    getAiNoTibFactor,
    shouldAiAlwaysUseShield,
    shouldAiFirstTimeInit,
    shouldAiHoldGround,
    shouldAiTreatyForWar,
    shouldAiUseNormalBase,
    shouldAiBuildExtraPower,
} from "@/game/ai/thirdpartbot/builtIn/bot/logic/common/aresAiRules";

function generalSection(values: Record<string, string>): IniSection {
    const section = new IniSection("General");
    for (const [key, value] of Object.entries(values)) {
        section.set(key, value);
    }
    return section;
}

describe("Ares [General] AI behaviour flags", () => {
    test("a section that authors no AI key carries no payload at all", () => {
        // Vanilla Red Alert 2 and Yuri's Revenge never author these keys, so
        // the parser must not produce an all-defaults payload: that would be
        // indistinguishable from authored content.
        expect(parseAresAIGeneralRules(generalSection({}))).toBeUndefined();
        expect(parseAresAIGeneralRules(generalSection({ VeteranRatio: "3", BuildSpeed: ".7" }))).toBeUndefined();
        expect(parseAresAIGeneralRules(undefined)).toBeUndefined();
    });

    test("every documented AI key is read", () => {
        for (const key of ARES_AI_GENERAL_KEYS) {
            const parsed = parseAresAIGeneralRules(generalSection({ [key]: "yes" }));
            expect(parsed).toBeDefined();
            expect(parsed!.revealed).toBe(true);
        }
    });

    test("the flags default to the behaviour the AI already had", () => {
        const parsed = parseAresAIGeneralRules(generalSection({ AIHoldGround: "no" }));
        expect(parsed).toBeDefined();
        // Everything the AI did not author keeps its old behaviour.
        expect(parsed!.alwaysUsesShield).toBe(false);
        expect(parsed!.holdGround).toBe(false);
        expect(parsed!.treatyForWar).toBe(false);
        expect(parsed!.attackDelay).toBe(0);
        expect(parsed!.canRepair).toBe(false);
        expect(parsed!.buildPower).toBe(false);
        expect(parsed!.canBuildExtraPower).toBe(false);
        expect(parsed!.baseNormal).toBe(false);
        expect(parsed!.firstTimeInit).toBe(false);
        expect(parsed!.noTibFactor).toBe(1);
        expect(parsed!.canMakeWall).toBe(false);
        expect(parsed!.canWallCheat).toBe(false);
    });

    test("booleans accept Ares' yes/no/1/0 spellings and ignore key case", () => {
        const parsed = parseAresAIGeneralRules(generalSection({
            aialwaysusesshield: "yes",
            AICANREPAIR: "1",
            aiHoldGround: "true",
            aiAttackDelay: "0",
        }));
        expect(parsed!.alwaysUsesShield).toBe(true);
        expect(parsed!.canRepair).toBe(true);
        expect(parsed!.holdGround).toBe(true);
    });

    test("the attack delay is read as a whole number of ticks", () => {
        expect(parseAresAIGeneralRules(generalSection({ AIAttackDelay: "1500" }))!.attackDelay).toBe(1500);
        expect(parseAresAIGeneralRules(generalSection({ AIAttackDelay: "600.4" }))!.attackDelay).toBe(600);
        // A negative delay would open the attack before the bot is ready.
        expect(parseAresAIGeneralRules(generalSection({ AIAttackDelay: "-10" }))!.attackDelay).toBe(0);
    });

    test("the tiberium factor is read as a multiplier", () => {
        expect(parseAresAIGeneralRules(generalSection({ AINoTibFactor: "2" }))!.noTibFactor).toBe(2);
        expect(parseAresAIGeneralRules(generalSection({ AINoTibFactor: "0.5" }))!.noTibFactor).toBe(0.5);
    });
});

describe("the built-in AI reads the Ares [General] AI flags", () => {
    const withoutRules = {} as any;

    test("an absent payload leaves the AI exactly as it was", () => {
        expect(shouldAiHoldGround(withoutRules)).toBe(false);
        expect(shouldAiHoldGround({ getGeneralRules: () => undefined })).toBe(false);
        expect(getAiAttackDelay(withoutRules)).toBe(0);
        expect(canAiRepair(withoutRules)).toBe(false);
        expect(canAiMakeWall(withoutRules)).toBe(false);
        expect(canAiWallCheat(withoutRules)).toBe(false);
        expect(shouldAiUseNormalBase(withoutRules)).toBe(false);
        expect(getAiNoTibFactor(withoutRules)).toBe(1);
        expect(shouldAiAlwaysUseShield(withoutRules)).toBe(false);
        expect(shouldAiTreatyForWar(withoutRules)).toBe(false);
        expect(shouldAiBuildExtraPower(withoutRules)).toBe(false);
        // The first-time setup is part of the bot's normal behaviour, so it
        // stays on unless the content turns it off.
        expect(shouldAiFirstTimeInit(withoutRules)).toBe(true);
    });

    test("the authored flags reach the bot", () => {
        const rules = {
            aresAI: parseAresAIGeneralRules(generalSection({
                AIHoldGround: "yes",
                AIAttackDelay: "900",
                AICanRepair: "yes",
                AICanMakeWall: "yes",
                CanWallCheat: "yes",
                AIBaseNormal: "yes",
                AINoTibFactor: "3",
                AIAlwaysUsesShield: "yes",
                AIPreatyForWar: "yes",
                AIBuildPower: "yes",
            })) as AresAIGeneralRules,
        };
        expect(shouldAiHoldGround(rules)).toBe(true);
        expect(getAiAttackDelay(rules)).toBe(900);
        expect(canAiRepair(rules)).toBe(true);
        expect(canAiMakeWall(rules)).toBe(true);
        expect(canAiWallCheat(rules)).toBe(true);
        expect(shouldAiUseNormalBase(rules)).toBe(true);
        expect(getAiNoTibFactor(rules)).toBe(3);
        expect(shouldAiAlwaysUseShield(rules)).toBe(true);
        expect(shouldAiTreatyForWar(rules)).toBe(true);
        expect(shouldAiBuildExtraPower(rules)).toBe(true);
    });

    test("the first-time setup is skipped when the content turns it off", () => {
        const rules = {
            aresAI: parseAresAIGeneralRules(generalSection({ AIFirstTimeInit: "no" })),
        };
        expect(shouldAiFirstTimeInit(rules)).toBe(false);
        const enabled = {
            aresAI: parseAresAIGeneralRules(generalSection({ AIFirstTimeInit: "yes" })),
        };
        expect(shouldAiFirstTimeInit(enabled)).toBe(true);
    });
});
