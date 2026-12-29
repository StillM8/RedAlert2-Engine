import {expect,test} from "bun:test";
import {SuperWeaponStatus} from "@/game/SuperWeapon";
import {runB76CampaignSequence} from "@/test/helpers/NpatchB76CampaignIsolation";

for(const edition of ["extended-169","none"] as const) test(`B76 actual menu handoff preserves campaign special availability (${edition})`,async()=>{
    const {preferenceBefore,preferenceAfter,serialized,mapFile,launch,off,played,againOff,on}=await runB76CampaignSequence(edition);
    expect(preferenceBefore).toBe(false);expect(preferenceAfter).toBe(serialized);
    expect(mapFile).toBe("sample.map");
    expect(launch).toEqual({superWeapons:true,isCampaign:true});
    expect(off.campaign).toBe(false);expect(off.option).toBe(false);
    expect(off.pre.names).toEqual(["CONTROL"]);expect(off.pre.shroud).toEqual([true,true]);
    expect(off.ready).toEqual({CONTROL:SuperWeaponStatus.Ready});
    expect(off.afterSurvey.shroud).toEqual([true,true]);expect(off.afterSurvey.events).toEqual([]);
    expect(off.afterControl.shroud).toEqual([true,false]);expect(off.afterControl.events).toEqual([{name:"CONTROL",at:[30,33],owner:"Blue"}]);
    expect(played.campaign).toBe(true);expect(played.option).toBe(true);
    expect(played.pre.names).toEqual(["CONTROL","SURVEY"]);expect(played.pre.shroud).toEqual([true,true]);
    expect(played.ready).toEqual({SURVEY:SuperWeaponStatus.Ready,CONTROL:SuperWeaponStatus.Ready});
    expect(played.afterSurvey.shroud).toEqual([false,true]);expect(played.afterSurvey.state.SURVEY).toBe(SuperWeaponStatus.Charging);
    expect(played.afterSurvey.events).toEqual([{name:"SURVEY",at:[33,30],owner:played.owner}]);
    expect(played.afterControl.shroud).toEqual([false,false]);expect(played.afterControl.events).toEqual([
        {name:"SURVEY",at:[33,30],owner:played.owner},{name:"CONTROL",at:[30,33],owner:played.owner}]);
    expect(againOff).toEqual(off);
    expect(on.pre.names).toEqual(["CONTROL","SURVEY"]);expect(on.afterSurvey.shroud).toEqual([false,true]);expect(on.afterControl.shroud).toEqual([false,false]);
    console.log(JSON.stringify({edition,off,played,againOff,on}));
});
