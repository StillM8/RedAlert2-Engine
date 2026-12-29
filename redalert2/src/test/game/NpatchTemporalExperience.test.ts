import {expect,test} from "bun:test";
import {runTemporalExperience} from "../helpers/NpatchTemporalExperience";
import {assertTemporalExperience,temporalExperienceCases} from "../helpers/NpatchTemporalExperienceAssertions";

for(const cfg of temporalExperienceCases){
    test("B07 authored temporal XP: "+JSON.stringify(cfg),()=>{
        const first=runTemporalExperience(cfg);
        assertTemporalExperience(cfg,first);
        expect(runTemporalExperience(cfg)).toEqual(first);
    });
}
