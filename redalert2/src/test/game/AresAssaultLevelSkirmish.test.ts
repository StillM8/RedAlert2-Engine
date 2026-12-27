import {describe,test} from "bun:test";
import {assaultLevelCases,assaultLevelSkirmish} from "../helpers/AresAssaultLevelSkirmish";
import {assertAssaultLevel} from "../helpers/AresAssaultLevelAssertions";
describe("Ares negative Assaulter.Level does not veto ordinary occupancy",()=>{
    for(const mode of assaultLevelCases)test(mode,()=>assertAssaultLevel(mode,assaultLevelSkirmish(mode)),30000);
});
