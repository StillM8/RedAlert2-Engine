import {describe,test} from "bun:test";
import {hostileAssaultCases,hostileAssaultSkirmish} from "../helpers/AresHostileAssaultSkirmish";
import {assertHostileAssault} from "../helpers/AresHostileAssaultAssertions";
describe("Ares nonoccupier hostile garrison assault",()=>{
    for(const mode of hostileAssaultCases)test(mode,()=>assertHostileAssault(mode,hostileAssaultSkirmish(mode)),30000);
});
