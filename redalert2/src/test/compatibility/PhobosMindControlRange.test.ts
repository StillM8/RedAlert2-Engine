import {expect,test} from "bun:test";
import {controlRangeBattle} from "@/test/helpers/PhobosControlRange";
for(const [name,cfg,stay] of [
    ["range 3, at equality then beyond",{limit:"3"},false],
    ["stock ignores limit",{limit:"3",stock:true},true],
    ["nonpositive limit",{limit:"0"},true],
    ["negative limit",{limit:"-1"},true],
    ["malformed limit",{limit:"oops"},true],
    ["victim's own limit is not its controller's",{victimLimit:"1"},true],
    ["permanent capture has no temporary link",{limit:"3",permanent:true},true],
] as const)test("actual capture and victim movement: "+name,()=>{
    const b=controlRangeBattle(cfg);try{
        b.capture();b.step(15);const before=b.read();expect(before.distances[0]).toBe(768);expect(before.controlled[0]).toBe(true);
        b.moveSubject(0,25,22);b.step(90);const after=b.read();
        expect(after.distances[0]).toBeGreaterThan(768);expect(after.controlled[0]).toBe(stay);
        expect(after.linked[0]).toBe(stay&&!("permanent" in cfg));expect(after.roster.includes(after.ids[0])).toBe(stay&&!("permanent" in cfg));
        expect(b.events.released.length).toBe(stay?0:1);
        if(!stay)expect(b.events.released[0].distance).toBeGreaterThan(768);
    }finally{b.dispose();}
});
test("one controller movement breaks only the out-of-range victim link",()=>{
    const b=controlRangeBattle({limit:"3"});try{
        b.capture(0);b.step(12);b.capture(1);b.step(12);const before=b.read();
        expect(before.controlled).toEqual([true,true,false]);
        b.moveController(20,25);b.step(100);const after=b.read();
        expect(after.tiles[0]).toEqual([20,25]);expect(after.controlled).toEqual([false,true,false]);
        expect(after.roster).toEqual([after.ids[1]]);expect(b.events.released.map(x=>x.id)).toEqual([after.ids[0]]);
        expect(after.distances[1]).toBeLessThan(768);
    }finally{b.dispose();}
});
import {Replay} from "@/network/gamestate/Replay";
import {readMindControlRangeLimit,exceedsMindControlRange} from "@/extensions/phobos/MindControlRange";
test("positive integral-lepton thresholds, disabled malformed and nonpositive values, equality retained",()=>{
    expect(readMindControlRangeLimit("3.125")).toBe(800);expect(readMindControlRangeLimit("2.5")).toBe(640);
    for(const raw of ["0","-1","bogus","1junk","1e99","Infinity",""])expect(readMindControlRangeLimit(raw)).toBe(0);
    expect(exceedsMindControlRange(800,{x:0,z:0},{x:800,z:0})).toBe(false);
    expect(exceedsMindControlRange(800,{x:0,z:0},{x:801,z:0})).toBe(true);
    expect(exceedsMindControlRange(0,{x:0,z:0},{x:9999,z:0})).toBe(false);
});
test("fractional cell leash lets victim move within radius and releases only on a later farther order",()=>{
    const b=controlRangeBattle({limit:"3.5"});try{
        b.capture();b.step(15);expect(b.read().controlled[0]).toBe(true);b.moveSubject(0,22,23);
        b.step(80);const inside=b.read();expect(inside.tiles[1]).toEqual([22,23]);
        expect(inside.distances[0]).toBeGreaterThan(768);expect(inside.distances[0]).toBeLessThan(896);expect(inside.linked[0]).toBe(true);
        b.moveSubject(0,23,23);b.step(80);const out=b.read();
        expect(out.linked[0]).toBe(false);expect(b.events.released.length).toBe(1);
        expect(Math.trunc(b.events.released[0].distance)).toBeGreaterThan(896);
    }finally{b.dispose();}
});
test("capture beyond leash is actually performed by the weapon, then next victim early update releases it",()=>{
    const b=controlRangeBattle({limit:"2"});try{
        b.capture(2);for(let i=0;i<30&&!b.events.captured.length;i++)b.step();
        expect(b.events.captured.length).toBe(1);const caught=b.events.captured[0];expect(caught.distance).toBeGreaterThan(512);
        expect(b.read().controlled[2]).toBe(true);expect(b.read().linked[2]).toBe(true);
        b.stopController();b.step(3);
        expect(b.read().controlled[2]).toBe(false);expect(b.read().roster).toEqual([]);
        expect(b.events.released.length).toBe(1);expect(b.events.released[0].tick).toBeGreaterThan(caught.tick);
    }finally{b.dispose();}
});
test("single-slot controller whose victim escaped may actually capture another",()=>{
    const b=controlRangeBattle({limit:"3",single:true});try{
        b.capture(0);b.step(20);expect(b.read().roster).toEqual([b.read().ids[0]]);
        b.moveSubject(0,25,22);b.step(75);expect(b.read().roster).toEqual([]);
        b.capture(1);b.step(20);expect(b.read().controlled).toEqual([false,true,false]);expect(b.read().roster).toEqual([b.read().ids[1]]);
    }finally{b.dispose();}
});
for(const who of ["victim","controller"])test("strict moving "+who+" checkpoint preserves active links until the actual range crossing",()=>{
    const cfg={limit:who==="victim"?"4.5":"3"},b=controlRangeBattle(cfg);let cold:ReturnType<typeof controlRangeBattle>|undefined;
    try{
        b.capture(0);b.step(15);b.capture(1);b.step(15);
        const start=b.read(),moving=who==="victim"?1:0;expect(start.controlled).toEqual([true,true,false]);
        if(who==="victim")b.moveSubject(0,26,22);else b.moveController(20,25);
        for(let i=0;i<20&&b.read().positions[moving].join(",")===start.positions[moving].join(",");i++)b.step();
        const first=b.read();expect(first.positions[moving]).not.toEqual(start.positions[moving]);
        expect(first.controlled).toEqual([true,true,false]);
        const replay=new Replay();replay.unserialize(b.snapshot());cold=controlRangeBattle(cfg,replay);cold.step(first.tick);
        expect(cold.read()).toEqual(first);
        for(let i=0;i<95;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().controlled).toEqual([false,true,false]);expect(b.events.released.map(x=>x.id)).toEqual([first.ids[0]]);
    }finally{b.dispose();cold?.dispose();}
},30000);
test("post-release strict checkpoint preserves former owner, then an actual new capture uses the freed slot",()=>{
    const cfg={limit:"3",single:true},b=controlRangeBattle(cfg);let cold:ReturnType<typeof controlRangeBattle>|undefined;
    try{b.capture(0);b.step(12);b.moveSubject(0,25,22);b.step(80);
        const first=b.read();expect(first.roster).toEqual([]);expect(first.controlled[0]).toBe(false);
        const r=new Replay();r.unserialize(b.snapshot());cold=controlRangeBattle(cfg,r);cold.step(first.tick);expect(cold.read()).toEqual(first);
        b.capture(1);cold.capture(1);
        for(let i=0;i<25;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().roster).toEqual([first.ids[1]]);expect(b.read().controlled).toEqual([false,true,false]);
    }finally{b.dispose();cold?.dispose();}
},30000);
test("ordinary infantry controller and foot victim release through actual player movement too",()=>{
    const b=controlRangeBattle({limit:"3.5",foot:true});
    try{b.capture(0);b.step(15);expect(b.controller.isInfantry()).toBe(true);expect(b.subjects[0].isInfantry()).toBe(true);
        expect(b.read().linked[0]).toBe(true);expect(b.read().distances[0]).toBeLessThan(896);
        b.moveSubject(0,25,22);b.step(100);
        expect(b.read().linked[0]).toBe(false);expect(b.events.released.length).toBe(1);expect(b.events.released[0].distance).toBeGreaterThan(896);}
    finally{b.dispose();}
});
