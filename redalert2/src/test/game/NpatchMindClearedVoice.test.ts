import {test,expect} from "bun:test";
import {runMindClearedVoice as run} from "../helpers/NpatchMindClearedVoice";
for(const [release,thirdHostile] of [["replacement",false],["controller-kill",false],["replacement",true]] as const)test("#169 released unit notifies only actual controller and restored owner: "+release+" third hostile "+thirdHostile,()=>{
    const r=run({release,thirdHostile});
    expect(r.captured.owners).toEqual(["Blue","Amber"]);expect(r.captured.linked).toEqual([true,false]);expect(r.beforeNotices).toEqual([]);
    expect(r.after.owners[0]).toBe("Amber");expect(r.after.linked[0]).toBe(false);expect(r.after.dead[0]).toBe(false);expect(r.ally).toBe(!thirdHostile);
    const released=r.ownership.find(o=>o.subject===r.subjectIds[0]&&o.house==="Amber")!;
    expect(released).toBeDefined();
    expect(r.notices).toEqual([{tick:released.tick,house:"Blue",id:"ReleaseNotice"},{tick:released.tick,house:"Amber",id:"ReleaseNotice"}]);
    expect(r.after.controllerDead).toBe(release==="controller-kill");
    expect(r.releaseEvents).toEqual([{tick:released.tick,controller:"Blue",subject:"Amber",restored:true,linkCleared:true}]);
});
for(const cfg of [{stock:true},{missing:true},{release:"none" as const},{permanent:true,release:"controller-kill" as const},{release:"subject-kill" as const}])test("unchanged no notice control: "+JSON.stringify(cfg),()=>{
    const r=run(cfg);expect(r.captured.owners[0]).toBe("Blue");expect(r.notices).toEqual([]);
    if(cfg.stock||cfg.missing)expect(r.after.owners[0]).toBe("Amber");
    expect(r.releaseEvents.length).toBe(cfg.missing?1:0);
    if(cfg.permanent)expect(r.after.owners[0]).toBe("Blue");
    if(cfg.release==="subject-kill")expect(r.after.dead[0]).toBe(true);
});
test("sound key alone does not change 20 subsequent simulation hashes",()=>{
    expect(run().hashes).toEqual(run({missing:true}).hashes);
});

for(const keyMode of ["blank","none","bracket-none"] as const)test("explicit absent or disabled key never reaches either symbolic sound sink: "+keyMode,()=>{
    const r=run({keyMode});expect(r.after.owners[0]).toBe("Amber");expect(r.releaseEvents).toHaveLength(1);
    expect(r.notices).toEqual([]);expect(r.attemptedStrings).toEqual([]);
});
test("padded authored key plays exact normalized identifier only to two owners",()=>{
    const r=run({keyMode:"padded"});expect(r.notices.map(n=>n.house)).toEqual(["Blue","Amber"]);
    expect(r.attemptedStrings).toEqual(["ReleaseNotice","ReleaseNotice"]);
});
