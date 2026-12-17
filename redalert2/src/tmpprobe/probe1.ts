import { AiTriggerDatabase } from "@/game/ai/thirdpartbot/builtIn/bot/logic/ai-ini/aiTriggerDb";
import { IniFile } from "@/data/IniFile";

// A retail-shaped AITriggerTypes row, exactly as the retail game writes it
// (YRpp AITriggerTypeClass::FormatForSaving): Name,Team1,House,TechLevel,
// ConditionType,ConditionName,ConditionString,Wcur,Wmin,Wmax,Skirmish,0,
// Side,BaseDef,Team2,Easy,Normal,Hard
const row = "Pacific - Hard Mixers 2,MYTEAMSECTION,Pacific,9,1,GATECH,0100000003000000000000000000000000000000000000000000000000000000,40.000000,20.000000,50.000000,1,0,1,0,<none>,0,0,1";
const ini = new IniFile([
    "[AITriggerTypes]",
    `MYTRIGGER=${row}`,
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
    "0=0,1",
].join("\n")) as any;

const db = new AiTriggerDatabase(ini, () => 100);
console.log("entries:", db.entries.length);
for (const e of db.entries) {
    console.log(JSON.stringify({
        name: e.trigger.name,
        teamTypeId: e.trigger.teamTypeId,
        side: e.trigger.side,
        conditionType: e.trigger.conditionType,
        conditionObject: e.trigger.conditionObject,
        comparatorValue: e.trigger.comparatorValue,
        comparatorOp: e.trigger.comparatorOp,
        startWeight: e.trigger.startWeight,
        minWeight: e.trigger.minWeight,
        maxWeight: e.trigger.maxWeight,
        forSkirmish: e.trigger.forSkirmish,
        isBaseDefense: e.trigger.isBaseDefense,
        easy: e.trigger.enabledInEasy,
        medium: e.trigger.enabledInMedium,
        hard: e.trigger.enabledInHard,
        currentWeight: e.currentWeight,
    }, null, 1));
}
