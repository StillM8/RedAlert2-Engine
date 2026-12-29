import {expect,test} from "bun:test";
import {runParadropPlacement} from "../helpers/NpatchParadropPlacement";
import {assertParadropPlacement,paradropPlacementCases} from "../helpers/NpatchParadropPlacementAssertions";
for(const cfg of paradropPlacementCases)test("B93 actual authored paradrop and cell reuse "+JSON.stringify(cfg),()=>{
    const first=runParadropPlacement(cfg);
    assertParadropPlacement(cfg,first);
    expect(runParadropPlacement(cfg)).toEqual(first);
});
