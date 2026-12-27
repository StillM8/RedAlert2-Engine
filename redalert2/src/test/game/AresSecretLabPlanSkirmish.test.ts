import { describe, test } from "bun:test";
import { secretLabPlanSkirmish,secretLabCases } from "../helpers/AresSecretLabPlanSkirmish";
import { assertSecretLabPlan } from "../helpers/AresSecretLabPlanAssertions";
describe("Ares 3.0 capturable production-plan Secret Labs",()=>{
    for(const mode of secretLabCases)test(mode,()=>assertSecretLabPlan(mode,secretLabPlanSkirmish(mode)),30000);
});
