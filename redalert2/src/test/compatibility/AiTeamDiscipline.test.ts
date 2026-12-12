import { describe, expect, test } from "bun:test";
import {
    aiDisciplineMayRetreat,
    resolveAiTeamDiscipline,
} from "@/game/ai/thirdpartbot/builtIn/bot/logic/ai-ini/aiTeamDiscipline";
import { IniSection } from "@/data/IniSection";

describe("AI team discipline", () => {
    test("a team with no discipline keys behaves as before", () => {
        expect(resolveAiTeamDiscipline(undefined)).toBe("standard");
        expect(resolveAiTeamDiscipline(null)).toBe("standard");
        expect(resolveAiTeamDiscipline({})).toBe("standard");
        expect(aiDisciplineMayRetreat("standard")).toBe(true);
    });

    test("an aggressive team presses on instead of breaking off", () => {
        expect(resolveAiTeamDiscipline({ aggressive: true })).toBe("aggressive");
        expect(aiDisciplineMayRetreat("aggressive")).toBe(false);
    });

    test("a suicidal team never breaks off", () => {
        expect(resolveAiTeamDiscipline({ suicide: true })).toBe("suicidal");
        expect(aiDisciplineMayRetreat("suicidal")).toBe(false);
    });

    test("suicide wins over aggressive", () => {
        expect(resolveAiTeamDiscipline({ suicide: true, aggressive: true })).toBe("suicidal");
    });

    test("the retail team keys are read from the ai ini team section", () => {
        // The parser reads these keys straight from the team's ini section, so
        // an authored value has to reach the discipline resolver.
        const section = new IniSection("AggressiveTeam");
        section.set("Aggressive", "yes");
        expect(resolveAiTeamDiscipline({
            aggressive: section.getBool("Aggressive"),
        })).toBe("aggressive");

        const suicidal = new IniSection("SuicidalTeam");
        suicidal.set("Suicide", "yes");
        expect(resolveAiTeamDiscipline({
            suicide: suicidal.getBool("Suicide"),
        })).toBe("suicidal");

        const ordinary = new IniSection("OrdinaryTeam");
        ordinary.set("Aggressive", "no");
        ordinary.set("Suicide", "no");
        expect(resolveAiTeamDiscipline({
            aggressive: ordinary.getBool("Aggressive"),
            suicide: ordinary.getBool("Suicide"),
        })).toBe("standard");
    });
});
