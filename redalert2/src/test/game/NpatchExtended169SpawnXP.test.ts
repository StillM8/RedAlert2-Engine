import { expect, test } from "bun:test";
import { resolveKillRecipients, createKillAttribution } from "@/game/KillExperience";
import { startNpatchSpawnXPScenario } from "@/test/helpers/NpatchSpawnXPScenario";

function battle(...args:Parameters<typeof startNpatchSpawnXPScenario>){
    const g=startNpatchSpawnXPScenario(...args);
    try{
        const before=g.read();
        expect(before.stored).toBe(1);
        expect(before.childId).toBeNull();
        expect(before.targetHp).toBe(10);
        g.attack();
        for(let i=0;i<350&&!g.read().dead;i++)g.step();
        const after=g.read();
        expect(after.dead).toBe(true);
        expect(after.linked).toBe(true);
        expect(after.shots.map(s=>s.unit)).toEqual(["VAN","TESTFLYER"]);
        expect(after.shots[1].zone).toBe(1);
        expect(after.defeats.length).toBe(1);
        expect(after.defeats[0].linked).toBe(true);
        expect(after.defeats[0].unit).toBe("TESTFLYER");
        return after.xp;
    }finally{g.dispose();}
}
test("F22: spawned aircraft kill gives full XP to both trainable aircraft and vehicle carrier",()=>{
    expect(battle("extended-169").map(x=>x.xp)).toEqual([1200,1200]);
});
test("non-#169 and single-trainable controls retain ordinary XP",()=>{
    expect(battle("none").map(x=>x.xp)).toEqual([0,1200]);
    expect(battle("extended-169",false,true).map(x=>x.xp)).toEqual([0,1200]);
    expect(battle("extended-169",true,false).map(x=>x.xp)).toEqual([0,0]);
});
test("elite carrier stays capped without preventing rookie aircraft credit",()=>{
    const state=battle("extended-169",true,true,true);
    expect(state[0].level).toBe(2);
    expect(state[0].xp).toBe(0);
    expect(state[1].xp).toBe(1200);
});

test("Ares explicit spawn-owner multiplier remains independent outside #169",()=>{
    expect(battle("none",true,true,false,"50%").map(x=>x.xp)).toEqual([600,1200]);
    // A selected edition's own carrier rule must not double-award the
    // separate Ares modifier. Native mixed-extension interaction is not known.
    expect(battle("extended-169",true,true,false,"50%").map(x=>x.xp)).toEqual([1200,1200]);
});
test("stale carrier reference or non-vehicle parent does not manufacture #169 XP",()=>{
    // A direct resolver guard in addition to the real action tests. This is
    // not a full carrier-destroyed-in-flight battle.
    const parent={isVehicle:()=>true,rules:{trainable:true},veteranTrait:{},isDestroyed:false,isDisposed:false};
    let link:any=parent;
    const child={isTechno:()=>true,isAircraft:()=>true,rules:{trainable:true,spawned:true},veteranTrait:{},
        spawnLinkTrait:{getParent:()=>link}};
    const game={rules:{npatchEdition:"extended-169" as const}};
    const recipients=()=>resolveKillRecipients(createKillAttribution({obj:child}),game).map(x=>x.object);
    expect(recipients()).toEqual([child,parent]);
    parent.isDestroyed=true;
    expect(recipients()).toEqual([child]);
    parent.isDestroyed=false;parent.isDisposed=true;
    expect(recipients()).toEqual([child]);
    parent.isDisposed=false;parent.isVehicle=()=>false;
    expect(recipients()).toEqual([child]);
    link=undefined;
    expect(recipients()).toEqual([child]);
});
