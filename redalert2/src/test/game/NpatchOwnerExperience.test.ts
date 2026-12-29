import {expect,test} from "bun:test";
import {rebindOwnerExperience,runOwnerExperience} from "../helpers/NpatchOwnerExperience";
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

test("B55: a strict fresh-instance rebind restores fractional XP after sale and matches every subsequent tick",()=>{
    const r=rebindOwnerExperience();expect(r.displaced).toBe(true);expect(r.restored).toBe(true);
    expect(r.snapshotEqual).toBe(true);expect(r.rebound).toEqual(r.source);
    expect(r.left.length).toBeGreaterThan(40);expect(r.right).toEqual(r.left);
});

test("B55: an exact owner-priced threshold promotes on that kill, not the next one",()=>{
    // Nominal 14 + 1 = 15, discounted floor(14 * .75) + 1 = 11.
    const states=run("extended-169",true,false,false,undefined,{vehicle:14,infantry:11,unitsBonus:0.75});
    expect(states).toEqual([{level:1,xp:0},{level:2,xp:0}]);
});
