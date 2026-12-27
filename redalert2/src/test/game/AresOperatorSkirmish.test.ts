import { describe,test } from "bun:test";
import { operatorSkirmish,operatorCases } from "../helpers/AresOperatorSkirmish";
import { assertOperatorGameplay } from "../helpers/AresOperatorAssertions";
describe("Ares Operator none removal and genuine passenger controls",()=>{
    for(const mode of operatorCases)test(mode,()=>assertOperatorGameplay(mode,operatorSkirmish(mode)),30000);
});
