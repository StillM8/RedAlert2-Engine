import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { IniFile } from "@/data/IniFile";
import {
    aiTeamAppliedVeteranLevel,
    aiTeamAvoidsThreats,
    aiTeamGuardsSlower,
    aiTeamMembersRecruitable,
    aiTeamRecruitsStragglers,
    resolveAiTeamBehaviour,
    resolveAiTeamVeteranRank,
} from "@/game/ai/thirdpartbot/builtIn/bot/logic/ai-ini/aiTeamDiscipline";
import {
    aiTeamAvoidsThreatsOf,
    aiTeamBehaviourKeysOf,
    aiTeamGuardsSlowerOf,
    aiTeamRecruitsStragglersOf,
    aiTeamVeteranRankOf,
    resolveAiTeamBehaviourOf,
} from "@/game/ai/thirdpartbot/builtIn/bot/logic/ai-ini/aiTeamKeys";
import { AiTriggerDatabase, type AiTeamType } from "@/game/ai/thirdpartbot/builtIn/bot/logic/ai-ini/aiTriggerDb";

function teamType(overrides: Partial<AiTeamType> = {}): AiTeamType {
    return {
        id: "TEAM",
        name: "Team",
        priority: 0,
        max: 1,
        isBaseDefense: false,
        autocreate: false,
        taskForceId: "TF",
        scriptId: "SCRIPT",
        veteranLevel: 0,
        guardSlower: false,
        avoidThreats: false,
        aggressive: false,
        suicide: false,
        recruiter: false,
        looseRecruit: false,
        areTeamMembersRecruitable: false,
        annoyance: false,
        whiner: false,
        reinforce: false,
        prebuild: false,
        droppod: false,
        loadable: false,
        full: false,
        ...overrides,
    };
}

describe("Ares AI team keys", () => {
    test("a team with no authored keys behaves exactly as before", () => {
        const behaviour = resolveAiTeamBehaviour({});
        expect(behaviour.discipline).toBe("standard");
        expect(behaviour.veteranRank).toBe("none");
        expect(behaviour.veteranLevel).toBe(0);
        expect(behaviour.recruitsStragglers).toBe(false);
        expect(behaviour.avoidsThreats).toBe(false);
        expect(behaviour.guardsSlower).toBe(false);
        expect(behaviour.membersRecruitable).toBe(false);
        expect(aiTeamAppliedVeteranLevel(behaviour)).toBe(0);
        expect(aiTeamAppliedVeteranLevel(undefined)).toBe(0);
    });

    test("VeteranLevel decides the rank the team's members are created at", () => {
        expect(resolveAiTeamVeteranRank(0)).toBe("none");
        expect(resolveAiTeamVeteranRank(1)).toBe("veteran");
        expect(resolveAiTeamVeteranRank(undefined)).toBe("none");
        expect(resolveAiTeamVeteranRank(Number.NaN)).toBe("none");
        expect(resolveAiTeamBehaviour({ veteranLevel: 1 }).veteranLevel).toBe(1);
        expect(aiTeamVeteranRankOf(teamType({ veteranLevel: 1 }))).toBe(1);
        expect(aiTeamVeteranRankOf(teamType())).toBe(0);
    });

    test("Recruiter decides whether the team calls its stragglers back", () => {
        expect(aiTeamRecruitsStragglers({ recruiter: true })).toBe(true);
        expect(aiTeamRecruitsStragglers({ recruiter: false })).toBe(false);
        expect(aiTeamRecruitsStragglers({})).toBe(false);
        expect(aiTeamRecruitsStragglers(undefined)).toBe(false);
        // LooseRecruit is a neighbouring key: recruiting other teams' units is
        // not the same as re-joining its own stragglers.
        expect(aiTeamRecruitsStragglers({ looseRecruit: true })).toBe(false);
        expect(aiTeamRecruitsStragglersOf(teamType({ recruiter: true }))).toBe(true);
        expect(aiTeamRecruitsStragglersOf(teamType({ looseRecruit: true }))).toBe(false);
    });

    test("AreTeamMembersRecruitable is kept apart from Recruiter", () => {
        expect(aiTeamMembersRecruitable({ areTeamMembersRecruitable: true })).toBe(true);
        expect(aiTeamMembersRecruitable({ recruiter: true })).toBe(false);
        expect(aiTeamMembersRecruitable({})).toBe(false);
    });

    test("AvoidThreats decides whether the team routes around threat zones", () => {
        expect(aiTeamAvoidsThreats({ avoidThreats: true })).toBe(true);
        expect(aiTeamAvoidsThreats({ avoidThreats: false })).toBe(false);
        expect(aiTeamAvoidsThreats({})).toBe(false);
        expect(aiTeamAvoidsThreatsOf(teamType({ avoidThreats: true }))).toBe(true);
        expect(aiTeamAvoidsThreatsOf(teamType())).toBe(false);
    });

    test("GuardSlower decides whether the team waits for its slower members", () => {
        expect(aiTeamGuardsSlower({ guardSlower: true })).toBe(true);
        expect(aiTeamGuardsSlower({})).toBe(false);
        expect(aiTeamGuardsSlowerOf(teamType({ guardSlower: true }))).toBe(true);
    });

    test("the remaining retail team keys are consumed", () => {
        const behaviour = resolveAiTeamBehaviour({
            annoyance: true,
            whiner: true,
            reinforce: true,
            prebuild: true,
            droppod: true,
            loadable: true,
            full: true,
            autocreate: true,
        });
        expect(behaviour.annoyance).toBe(true);
        expect(behaviour.whiner).toBe(true);
        expect(behaviour.reinforce).toBe(true);
        expect(behaviour.prebuild).toBe(true);
        expect(behaviour.droppod).toBe(true);
        expect(behaviour.loadable).toBe(true);
        expect(behaviour.full).toBe(true);
        expect(behaviour.autocreate).toBe(true);
    });

    test("the team keys are read from the retail ai.ini team section", () => {
        const ini = new IniFile([
            "[TaskForces]",
            "MYTASK=MYTASKFORCE",
            "",
            "[MYTASKFORCE]",
            "1=E1",
            "",
            "[TeamTypes]",
            "MYTEAM=MYTEAMSECTION",
            "",
            "[MYTEAMSECTION]",
            "VeteranLevel=1",
            "Recruiter=yes",
            "AvoidThreats=yes",
            "GuardSlower=yes",
            "LooseRecruit=yes",
            "AreTeamMembersRecruitable=yes",
            "Annoyance=yes",
            "Whiner=yes",
            "Reinforce=yes",
            "Prebuild=yes",
            "Droppod=yes",
            "Loadable=yes",
            "Full=yes",
            "Autocreate=yes",
            "Aggressive=yes",
            "Suicide=no",
            "TaskForce=MYTASKFORCE",
            "Script=MYTEAMSECTION",
        ].join("\n"));

        const db = new AiTriggerDatabase(ini as any, () => 100);
        // The retail [TeamTypes] list maps a team id to its section, and the
        // parsed team type is keyed by the section it came from.
        const parsed = db.teamTypes.find((team) => team.id === "MYTEAMSECTION");
        expect(parsed).toBeDefined();

        const behaviour = resolveAiTeamBehaviourOf(parsed);
        expect(behaviour.veteranRank).toBe("veteran");
        expect(behaviour.veteranLevel).toBe(1);
        expect(behaviour.recruitsStragglers).toBe(true);
        expect(behaviour.avoidsThreats).toBe(true);
        expect(behaviour.guardsSlower).toBe(true);
        expect(behaviour.looseRecruit).toBe(true);
        expect(behaviour.membersRecruitable).toBe(true);
        expect(behaviour.annoyance).toBe(true);
        expect(behaviour.whiner).toBe(true);
        expect(behaviour.reinforce).toBe(true);
        expect(behaviour.prebuild).toBe(true);
        expect(behaviour.droppod).toBe(true);
        expect(behaviour.loadable).toBe(true);
        expect(behaviour.full).toBe(true);
        expect(behaviour.autocreate).toBe(true);
        expect(behaviour.discipline).toBe("aggressive");
    });

    test("the retail Extreme AI team section parses into the consumed keys", () => {
        // The retail section is the source of the key vocabulary: it names
        // VeteranLevel, GuardSlower, Recruiter, LooseRecruit, AvoidThreats
        // and the rest, and the parser has to read them all.
        const section = new IniSection("RAZERTT0");
        section.set("VeteranLevel", "1");
        section.set("GuardSlower", "no");
        section.set("Recruiter", "no");
        section.set("LooseRecruit", "no");
        section.set("AvoidThreats", "no");
        section.set("AreTeamMembersRecruitable", "no");
        section.set("Annoyance", "no");
        section.set("Whiner", "yes");
        section.set("Reinforce", "yes");
        section.set("Prebuild", "no");
        section.set("Droppod", "no");
        section.set("Loadable", "no");
        section.set("Full", "no");
        section.set("Autocreate", "yes");

        const keys = {
            veteranLevel: section.getNumber("VeteranLevel", 0),
            recruiter: section.getBool("Recruiter"),
            looseRecruit: section.getBool("LooseRecruit"),
            areTeamMembersRecruitable: section.getBool("AreTeamMembersRecruitable"),
            avoidThreats: section.getBool("AvoidThreats"),
            guardSlower: section.getBool("GuardSlower"),
            whiner: section.getBool("Whiner"),
            reinforce: section.getBool("Reinforce"),
            prebuild: section.getBool("Prebuild"),
            droppod: section.getBool("Droppod"),
            loadable: section.getBool("Loadable"),
            full: section.getBool("Full"),
            autocreate: section.getBool("Autocreate"),
        };
        const behaviour = resolveAiTeamBehaviour(keys);
        expect(behaviour.veteranLevel).toBe(1);
        expect(behaviour.whiner).toBe(true);
        expect(behaviour.reinforce).toBe(true);
        expect(behaviour.autocreate).toBe(true);
        expect(behaviour.recruitsStragglers).toBe(false);
    });

    test("an unknown team yields the default behaviour", () => {
        expect(resolveAiTeamBehaviourOf(undefined).veteranLevel).toBe(0);
        expect(aiTeamBehaviourKeysOf(undefined)).toEqual({});
        expect(resolveAiTeamBehaviourOf(teamType()).avoidsThreats).toBe(false);
    });
});
