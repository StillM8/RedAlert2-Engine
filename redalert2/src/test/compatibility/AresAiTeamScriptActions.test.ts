import { describe, expect, test } from "bun:test";
import { AiTriggerDatabase } from "@/game/ai/thirdpartbot/builtIn/bot/logic/ai-ini/aiTriggerDb";
import { IniFile } from "@/data/IniFile";

/**
 * The retail team script's Iron Curtain action.
 *
 * Retail team script action 60 fires the Iron Curtain of the group the
 * argument names, and Ares lets a superweapon name its group with
 * `SW.Group`. The engine reads the group out of the script so the AI and
 * the script agree on which curtain fires.
 *
 * Ares team script action 65 grants the house auxiliary power, which the
 * house keeps until the power is recalculated.
 */
describe("the retail and Ares team script actions", () => {
    /**
     * A trigger database over a team whose script is the given text.
     *
     * The retail `AITriggerTypes` entry names the team in its second field,
     * and the entry is a skirmish trigger with a start weight.
     */
    function databaseOver(scriptActions: string): AiTriggerDatabase {
        return new AiTriggerDatabase(new IniFile([
            "[AITriggerTypes]",
            "MYTRIGGER=MYTRIGGER,MYTEAMSECTION,0,0,0,0,0,10,1,100,1,0,0,0,0,1,1,1",
            "",
            "[TaskForces]",
            "MYTASK=MYTASKFORCE",
            "",
            "[MYTASKFORCE]",
            "1=1,E1",
            "",
            "[TeamTypes]",
            "MYTEAM=MYTEAMSECTION",
            "",
            "[MYTEAMSECTION]",
            "TaskForce=MYTASKFORCE",
            "Script=MYSCRIPT",
            "",
            "[MYSCRIPT]",
            scriptActions,
        ].join("\n")) as any, () => 100);
    }

    test("the group the script names is read", () => {
        const db = databaseOver("0=60,7");
        const entry = db.entries.find((candidate) => candidate.teamType.id === "MYTEAMSECTION");
        expect(entry).toBeDefined();
        expect(entry!.ironCurtainGroup).toBe(7);
    });

    test("the auxiliary power the script grants is read", () => {
        const db = databaseOver("0=65,50");
        const entry = db.entries.find((candidate) => candidate.teamType.id === "MYTEAMSECTION");
        expect(entry).toBeDefined();
        expect(entry!.auxiliaryPower).toBe(50);
    });

    test("the Kill Drivers action is read", () => {
        const db = databaseOver("0=66,0");
        const entry = db.entries.find((candidate) => candidate.teamType.id === "MYTEAMSECTION");
        expect(entry).toBeDefined();
        expect(entry!.killDrivers).toBe(true);
    });

    test("the Sonar Reveal action is read", () => {
        const db = databaseOver("0=69,12");
        const entry = db.entries.find((candidate) => candidate.teamType.id === "MYTEAMSECTION");
        expect(entry).toBeDefined();
        expect(entry!.sonarRevealSeconds).toBe(12);
    });

    test("the Convert Type action is read", () => {
        const db = databaseOver("0=68,0");
        const entry = db.entries.find((candidate) => candidate.teamType.id === "MYTEAMSECTION");
        expect(entry).toBeDefined();
        expect(entry!.convertType).toBe(true);
    });

    test("the Take Vehicles action is read", () => {
        const db = databaseOver("0=67,0");
        const entry = db.entries.find((candidate) => candidate.teamType.id === "MYTEAMSECTION");
        expect(entry).toBeDefined();
        expect(entry!.takeVehicles).toBe(true);
    });

    test("the Garrison Structure action is read", () => {
        const db = databaseOver("0=64,0");
        const entry = db.entries.find((candidate) => candidate.teamType.id === "MYTEAMSECTION");
        expect(entry).toBeDefined();
        expect(entry!.garrisonStructure).toBe(true);
    });

    test("the Disable Weapons action is read", () => {
        const db = databaseOver("0=70,8");
        const entry = db.entries.find((candidate) => candidate.teamType.id === "MYTEAMSECTION");
        expect(entry).toBeDefined();
        expect(entry!.disableWeaponsSeconds).toBe(8);
    });

    test("a script that names no group carries none", () => {
        const db = databaseOver("0=0,5");
        const entry = db.entries.find((candidate) => candidate.teamType.id === "MYTEAMSECTION");
        expect(entry).toBeDefined();
        expect(entry!.ironCurtainGroup).toBeUndefined();
    });
});
