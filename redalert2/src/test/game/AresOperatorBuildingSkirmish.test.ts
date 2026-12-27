import { describe,test } from "bun:test";
import { operatorBuildingSkirmish,operatorBuildingCases } from "../helpers/AresOperatorBuildingSkirmish";
import { operatorSkirmish } from "../helpers/AresOperatorSkirmish";
import { assertOperatorBuilding,assertPreplacedOperatorBuilding,preplacedBuildingOperatorCases } from "../helpers/AresOperatorBuildingAssertions";
describe("Ares operator-controlled building weapon eligibility",()=>{
    for(const mode of preplacedBuildingOperatorCases)test(mode,()=>assertPreplacedOperatorBuilding(mode,operatorSkirmish(mode)),30000);
    for(const mode of operatorBuildingCases)test(mode,()=>assertOperatorBuilding(mode,operatorBuildingSkirmish(mode)),30000);
});
