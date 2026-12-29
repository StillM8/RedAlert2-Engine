import {expect,test} from "bun:test";
import {runParadropShrapnel} from "../helpers/NpatchParadropShrapnel";
import {assertParadropShrapnel,paradropShrapnelCases} from "../helpers/NpatchParadropShrapnelAssertions";
for(const cfg of paradropShrapnelCases)test("B48 authored child-effect descent eligibility "+JSON.stringify(cfg),()=>{
    const first=runParadropShrapnel(cfg);
    assertParadropShrapnel(cfg,first);
    expect(runParadropShrapnel(cfg)).toEqual(first);
});
