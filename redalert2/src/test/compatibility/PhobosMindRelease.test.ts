import {expect,test} from "bun:test";
import {mindReleaseBattle} from "@/test/helpers/PhobosMindRelease";
for(const [name,cfg,expected] of [
    ["ordinary zero-damage forced attack",{},[false,true,true]],
    ["ordinary splash", {splash:true},[false,false,true]],
    ["player-activated standalone area", {area:true},[false,false,true]],
    ["permanent control cannot be released", {permanent:true,area:true},[true,true,true]],
    ["disabled edition", {stock:true,area:true},[true,true,true]],
    ["disabled key", {disabled:true,area:true},[true,true,true]],
    ["current owner blocked", {noOwner:true,area:true},[true,true,true]],
    ["zero armor verses requires effects", {area:true,bodyVerses:0},[true,true,true]],
    ["zero armor verses override", {area:true,bodyVerses:0,requireVerses:false},[false,false,true]],
] as const)test("actual captured units: "+name,()=>{
    const b=mindReleaseBattle(cfg);try{b.captureAll();const start=b.read();
        expect(start.controlled).toEqual([true,true,true]);
        b.release();b.step(30);const end=b.read();
        expect(b.events.impacts).toBeGreaterThan(0);expect(end.controlled).toEqual(expected);expect(end.hp).toEqual([500,500,500]);expect(b.events.releases).toBe(expected.filter(v=>!v).length);
        expect(end.linked).toEqual("permanent" in cfg?[false,false,false]:expected);
        expect(end.roster).toEqual("permanent" in cfg?[]:end.ids.filter((_,i)=>expected[i]));
    }finally{b.dispose();}
});
import {Replay} from "@/network/gamestate/Replay";
for(const [name,cfg,expected] of [
    ["active shield armor resists release",{bodyVerses:100,shieldVerses:0},[true,true,true]],
    ["shield armor allows release despite zero body verses",{bodyVerses:0,shieldVerses:100},[false,false,true]],
    ["penetration returns to configured body armor",{bodyVerses:100,shieldVerses:0,penetrate:true},[false,false,true]],
    ["penetration uses zero body verses",{bodyVerses:0,shieldVerses:100,penetrate:true},[true,true,true]],
    ["explicit verses override applies independent of shield armor",{bodyVerses:0,shieldVerses:0,requireVerses:false},[false,false,true]],
] as const)test(name,()=>{
    const b=mindReleaseBattle({area:true,shield:true,...cfg});
    try{b.captureAll();const initial=b.read();expect(initial.controlled).toEqual([true,true,true]);expect(initial.shield).toEqual([30,30,30]);
        b.release();b.step(18);const end=b.read();expect(end.controlled).toEqual(expected);expect(end.shield).toEqual([30,30,30]);
        expect(end.hp).toEqual([500,500,500]);expect(end.roster).toEqual(end.ids.filter((_,i)=>expected[i]));}
    finally{b.dispose();}
});
test("released former victim can actually be recaptured into freed roster",()=>{
    const b=mindReleaseBattle();try{b.captureAll();b.release();b.step(15);const end=b.read();expect(end.controlled).toEqual([false,true,true]);
        b.capture(0);b.step(15);const after=b.read();expect(after.controlled).toEqual([true,true,true]);
        expect(after.roster).toEqual([after.ids[1],after.ids[2],after.ids[0]]);expect(new Set(after.roster).size).toBe(3);}
    finally{b.dispose();}
});
test("strict mid-projectile save restores the existing controller roster and releases once on arrival",()=>{
    const cfg={delay:true},b=mindReleaseBattle(cfg);let cold:ReturnType<typeof mindReleaseBattle>|undefined;
    try{b.captureAll();b.release();b.step();const first=b.read();
        expect(first.controlled).toEqual([true,true,true]);expect(first.shots).toBe(1);expect(first.roster).toEqual(first.ids);
        const r=new Replay();r.unserialize(b.snapshot());cold=mindReleaseBattle(cfg,r);cold.step(first.tick);
        expect(cold.read()).toEqual(first);
        for(let i=0;i<60;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().controlled).toEqual([false,true,true]);expect(b.events.releases).toBe(1);
    }finally{b.dispose();cold?.dispose();}
},30000);
for(const [name,sourceChange,noEnemies,expected] of [
    ["new enemy house may release","capture",false,[false,true,true]],
    ["enemy house gate after capture denies", "capture",true,[true,true,true]],
    ["absent firer retains original disallowed house","destroy",false,[true,true,true]]
] as const)test(name,()=>{
    const b=mindReleaseBattle({delay:true,noOwner:true,noEnemies,sourceChange});
    try{
        b.captureAll();b.release();b.step();expect(b.read().shots).toBe(1);
        b.switchSource();b.step();expect(b.read().shots).toBe(1);
        if(sourceChange==="capture")expect(b.breaker.owner).not.toBe(b.local);else expect(b.breaker.isDestroyed).toBe(true);
        b.step(60);expect(b.read().controlled).toEqual(expected);expect(b.read().hp).toEqual([500,500,500]);
    }finally{b.dispose();}
});
test("post-release checkpoint restores original house and remaining roster then allows new capture",()=>{
    const cfg={},b=mindReleaseBattle(cfg);let cold:ReturnType<typeof mindReleaseBattle>|undefined;
    try{b.captureAll();b.release();b.step(12);const first=b.read();expect(first.controlled).toEqual([false,true,true]);
        const r=new Replay();r.unserialize(b.snapshot());cold=mindReleaseBattle(cfg,r);cold.step(first.tick);
        expect(cold.read()).toEqual(first);
        b.capture(0);cold.capture(0);
        for(let i=0;i<35;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().controlled).toEqual([true,true,true]);expect(b.read().roster).toEqual([first.ids[1],first.ids[2],first.ids[0]]);
    }finally{b.dispose();cold?.dispose();}
},30000);

test("second save from a resumed battle retains the original capture-and-release action prefix",()=>{
    const cfg={delay:true},b=mindReleaseBattle(cfg);let cold:ReturnType<typeof mindReleaseBattle>|undefined,again:typeof cold;
    try{b.captureAll();b.release();b.step();const first=b.read();
        const r=new Replay();r.unserialize(b.snapshot());cold=mindReleaseBattle(cfg,r);cold.step(first.tick);
        cold.step(60);const release=cold.read();expect(release.controlled).toEqual([false,true,true]);
        expect(cold.replay.actionRecords.length).toBe(r.actionRecords.length);
        const saved=new Replay();saved.unserialize(cold.snapshot());again=mindReleaseBattle(cfg,saved);again.step(release.tick);
        expect(again.read()).toEqual(release);again.capture(0);cold.capture(0);
        for(let i=0;i<25;i++){again.step();cold.step();expect(again.read()).toEqual(cold.read());}
        expect(again.read().controlled).toEqual([true,true,true]);
    }finally{b.dispose();cold?.dispose();again?.dispose();}
},30000);
