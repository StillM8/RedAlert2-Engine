import { expect, test } from "bun:test";
import { buildingSurvivors, survivorCases } from "@/test/helpers/AresBuildingSurvivorSide";
for (const mode of survivorCases) test("building survivor: "+mode,()=>{
    const result=buildingSurvivors(mode);
    const owner=mode==="capture"?"Blue":"Amber";
    const type=mode==="capture"?"RIGGER":mode==="original"?"STEWARD":"BASIC";
    expect(result).toEqual({initial:"Amber",owner,crew:mode==="uncrewed"?[]:[{type,owner,owned:true,health:65}],
        shots:mode==="sale"?0:1,sales:mode==="sale"?1:0,deaths:mode==="sale"?0:1});
});
