import { expect, test } from "bun:test";
import { academyCases, academySkirmish } from "../helpers/AresAcademySkirmish";
const expected:any={building:[0,75.75],aircraft:[1,25.25],infantry:[0,50.5],organic:[0,50.5],plain:[0,25.25],considered:[1,25.25],both:[1,25.25],
    "veteran-country":[1,0],"country-vat":[1,0],"elite-academy":[2,0],"middle-academy":[1,50.5],cap:[1,0],exclude:[0,0],stock:[0,0],cold:[0,50.5]};
for(const mode of academyCases)test("paid academy trainee: "+mode,()=>{
    const r=academySkirmish(mode);
    expect(r.accepted).toBe(1);expect(r.spent).toBe(100);
    if(mode==="not-trainable"){expect(r.start?.xp??0).toBe(0);expect(r.start?.level??0).toBe(0);return;}
    const [level,xp]=expected[mode];expect(r.start).toEqual({level,xp});
    if(mode==="country-vat")expect(r.deliveries).toEqual([{level:1,xp:0},{level:1,xp:0}]);
    if(mode==="stock"||mode==="cold"||mode==="infantry"){
        expect(r.destroyed).toBe(true);
        expect(r.end).toEqual(mode==="stock"?{level:0,xp:51}:{level:1,xp:0.5});
        if(mode==="cold"){expect(r.restored.beforeRestore).toEqual(r.start);expect(r.restored.recovered).toEqual(r.end);expect(r.restored.end).toEqual(r.end);expect(r.restored.destroyed).toBe(true);expect(r.afterSecond).toEqual({level:1,xp:51.5});expect(r.restored.afterSecond).toEqual(r.afterSecond);}
    }
});
