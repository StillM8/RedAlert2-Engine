import {test,expect} from "bun:test";
import {multiReleaseBattle,type MultiReleaseConfig} from "../helpers/PhobosMultiControlRelease";
import {Replay} from "@/network/gamestate/Replay";

function fill(b:ReturnType<typeof multiReleaseBattle>){b.captureWait(2);b.captureWait(0);b.captureWait(3);expect(b.read().roster).toEqual([2,0,3]);}
for(const [cfg,release] of [
    [{release:"yes"},true],[{release:"no"},false],[{},false],[{release:"invalid"},false],[{release:"no",npatch:true},false],
] as [MultiReleaseConfig,boolean][])test("actual fourth capture in finite multi controller "+JSON.stringify(cfg),()=>{
    const b=multiReleaseBattle(cfg);
    try{
        fill(b);const before=b.read(),shots=b.events.shots.length,changes=b.events.changes.length;
        expect(before.capacity).toBe(3);expect(b.canAttack(1)).toBe(release);
        b.capture(1);b.step(45);
        const after=b.read();
        expect(after.roster).toEqual(release?[0,3,1]:[2,0,3]);
        expect(after.controlled).toEqual(release?[true,true,false,true,false]:before.controlled);
        expect(after.linked).toEqual(after.controlled);expect(after.hp).toEqual(before.hp);
        expect(b.events.shots.length-shots).toBe(release?1:0);
        expect(b.events.changes.slice(changes).map(({index,owned})=>[index,owned])).toEqual(release?[[2,false],[1,true]]:[]);
    }finally{b.dispose();}
});
for(const npatch of [false,true])test("nonselected stock or NPatch-only keeps original engine manual replacement path and order "+npatch,()=>{
    const b=multiReleaseBattle({stock:true,release:"no",npatch});
    try{
        fill(b);expect(b.canAttack(1)).toBe(true);const before=b.events.changes.length;b.captureWait(1);
        expect(b.read().roster).toEqual([0,3,1]);
        expect(b.events.changes.slice(before).map(({index,owned})=>[index,owned])).toEqual([[1,true],[2,false]]);
    }finally{b.dispose();}
});
test("enabled full controller never drops old target when actual new target is immune or already controlled",()=>{
    const b=multiReleaseBattle({release:"yes",immune:true});
    try{
        fill(b);const before=b.read(),changes=b.events.changes.length,shots=b.events.shots.length;
        expect(b.canAttack(4)).toBe(false);b.capture(4);b.step(25);
        expect(b.canAttack(0)).toBe(false);b.capture(0);b.step(25);
        expect(b.events.shots.length).toBe(shots);expect(b.events.changes.length).toBe(changes);
        expect(b.read().roster).toEqual(before.roster);
    }finally{b.dispose();}
});
for(const tag of ["yes","no"])test("single controller ignores multi-release flag "+tag,()=>{
    const b=multiReleaseBattle({release:tag,single:true});
    try{
        b.captureWait(2);expect(b.read().capacity).toBe(1);b.captureWait(0);
        expect(b.read().roster).toEqual([0]);expect(b.read().controlled).toEqual([true,false,false,false,false]);
    }finally{b.dispose();}
});
test("existing infinite controller is not converted into finite FIFO",()=>{
    const b=multiReleaseBattle({release:"yes",infinite:true});
    try{
        fill(b);b.captureWait(1);b.captureWait(4);expect(b.read().capacity).toBeNull();
        expect(b.read().roster).toEqual([2,0,3,1,4]);expect(b.events.changes.every(e=>e.owned)).toBe(true);
    }finally{b.dispose();}
});
test("Ares permanent capture is separate from finite temporary roster",()=>{
    const b=multiReleaseBattle({release:"no",permanent:true});
    try{
        for(const i of [2,0,3,1,4])b.captureWait(i);
        expect(b.read().capacity).toBe(3);expect(b.read().permanent).toEqual([true,true,true,true,true]);expect(b.read().roster).toEqual([]);
    }finally{b.dispose();}
});

test("explicit release=no full tower can use a genuinely freed slot without replacing another victim",()=>{
    const b=multiReleaseBattle({release:"no"});
    try{
        fill(b);expect(b.canAttack(1)).toBe(false);b.cleanse(0);b.until(()=>!b.read().linked[0]);
        expect(b.read().roster).toEqual([2,3]);expect(b.read().controlled[0]).toBe(false);expect(b.canAttack(1)).toBe(true);
        b.captureWait(1);expect(b.read().roster).toEqual([2,3,1]);expect(b.read().hp).toEqual([500,500,500,500,500]);
    }finally{b.dispose();}
});
test("strict full roster preserves non-ID acquisition order and repeated FIFO replacement",()=>{
    const cfg={release:"yes"},b=multiReleaseBattle(cfg);let cold:ReturnType<typeof multiReleaseBattle>|undefined,again:ReturnType<typeof multiReleaseBattle>|undefined;
    try{
        fill(b);const first=b.read();const r=new Replay();r.unserialize(b.snapshot());cold=multiReleaseBattle(cfg,r);cold.step(first.tick);expect(cold.read()).toEqual(first);
        expect(cold.read().roster).toEqual([2,0,3]);const e=cold.events.changes.length;
        b.capture(1);cold.capture(1);
        for(let i=0;i<40;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        const second=b.read();expect(second.roster).toEqual([0,3,1]);
        expect(cold.events.changes.slice(e).map(({index,owned})=>[index,owned])).toEqual([[2,false],[1,true]]);
        const r2=new Replay();r2.unserialize(cold.snapshot());again=multiReleaseBattle(cfg,r2);again.step(second.tick);expect(again.read()).toEqual(second);
        const e2=again.events.changes.length;b.capture(2);again.capture(2);
        for(let i=0;i<40;i++){b.step();again.step();expect(again.read()).toEqual(b.read());}
        expect(b.read().roster).toEqual([3,1,2]);
        expect(again.events.changes.slice(e2).map(({index,owned})=>[index,owned])).toEqual([[0,false],[2,true]]);
    }finally{b.dispose();cold?.dispose();again?.dispose();}
},30000);
for(const release of ["yes","no"])test("strict two simultaneously airborne capture projectiles recheck finite capacity at actual impact: "+release,()=>{
    const cfg={release,delay:true},b=multiReleaseBattle(cfg);let cold:ReturnType<typeof multiReleaseBattle>|undefined;
    try{
        b.captureWait(2);b.captureWait(0);expect(b.read().roster).toEqual([2,0]);
        const shots=b.events.shots.length,changes=b.events.changes.length;b.capture(3);
        b.until(()=>b.events.shots.length===shots+1);expect(b.read().incoming.some(p=>p.target===3)).toBe(true);
        b.capture(4);b.until(()=>b.read().incoming.length===2);const both=b.read();
        expect(both.roster).toEqual([2,0]);expect(both.incoming.map(p=>p.target)).toEqual([3,4]);
        expect(b.events.shots.length).toBe(shots+2);
        const r=new Replay();r.unserialize(b.snapshot());cold=multiReleaseBattle(cfg,r);cold.step(both.tick);expect(cold.read()).toEqual(both);
        for(let i=0;i<100;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        const yes=release==="yes",after=b.read();expect(after.incoming).toEqual([]);
        expect(after.roster).toEqual(yes?[0,3,4]:[2,0,3]);expect(after.controlled).toEqual(yes?[true,false,false,true,true]:[true,false,true,true,false]);
        expect(b.events.changes.slice(changes).map(({index,owned})=>[index,owned])).toEqual(yes?[[3,true],[2,false],[4,true]]:[[3,true]]);
    }finally{b.dispose();cold?.dispose();}
},30000);
test("two actual airborne shots on one eligible candidate cannot evict two victims after the first capture",()=>{
    const b=multiReleaseBattle({release:"yes",delay:true});
    try{
        fill(b);const before=b.events.changes.length,shots=b.events.shots.length;
        b.capture(1);b.until(()=>b.events.shots.length===shots+1);
        b.capture(1);b.until(()=>b.read().incoming.length===2);
        expect(b.read().incoming.map(p=>p.target)).toEqual([1,1]);expect(b.read().roster).toEqual([2,0,3]);
        b.step(100);expect(b.read().incoming).toEqual([]);expect(b.read().roster).toEqual([0,3,1]);
        expect(b.events.changes.slice(before).map(({index,owned})=>[index,owned])).toEqual([[2,false],[1,true]]);
    }finally{b.dispose();}
},30000);
