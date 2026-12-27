import {expect,test} from "bun:test";
import {runOwnerExperience} from "../helpers/NpatchOwnerExperience";
const run=(...args:Parameters<typeof runOwnerExperience>)=>{
    const r=runOwnerExperience(...args);expect(r.kills).toEqual(r.targets);return r.states;
};
test("B55: the target owner's infantry price reduces the kill award, not the shooter's vehicle threshold",()=>{
    expect(run("extended-169",false,true)).toEqual([{level:0,xp:60},{level:1,xp:19}]);
});
test("B55: an operating plant on the shooter's side reduces its threshold, not the hostile infantry award",()=>{
    expect(run("extended-169",true,false).map(s=>s.level)).toEqual([1,2]);
});
test("B55: each house independently supplies its own category ratio",()=>{
    expect(run("extended-169",true,true).map(s=>s.level)).toEqual([1,2]);
});
test("B55: ordinary no-plant and non-NPatch games retain legacy awards despite authored plants",()=>{
    for(const [edition,plants] of [["extended-169",false],["none",true]] as const)
        expect(run(edition,plants,plants)).toEqual([{level:0,xp:75},{level:1,xp:49}]);
});
test("B55: selling the killer's plant between kills preserves previously earned fractional rank",()=>{
    const [first,second]=run("extended-169",true,true,true);
    // The first 60-credit victim is priced against a 51-credit threshold,
    // in nominal 101-XP units. The second still gives 60 XP after sale.
    expect(first.level).toBe(1);
    expect(first.xp).toBeCloseTo(60*101/51-101,8);
    expect(second.level).toBe(1);
    expect(second.xp).toBeCloseTo(first.xp+60,8);
});
