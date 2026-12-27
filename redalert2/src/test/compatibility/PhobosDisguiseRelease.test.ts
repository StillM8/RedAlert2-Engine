import {expect,test} from "bun:test";
import {disguiseReleaseBattle} from "@/test/helpers/PhobosDisguiseRelease";
for(const [name,cfg,wanted] of [
    ["default permanently disguised enemy",{target:"enemy"},[true,false,true,true]],
    ["own permanently disguised infantry",{target:"own"},[false,true,true,true]],
    ["still vehicle disguise",{target:"mirage"},[true,true,false,true]],
    ["splash reveals eligible disguised targets",{splash:true},[false,false,false,true]],
    ["standalone area",{area:true},[false,false,false,true]],
    ["stock ignores tag",{stock:true,area:true},[true,true,true,true]],
    ["turned off",{disabled:true,area:true},[true,true,true,true]],
    ["owner excluded",{noOwner:true,area:true},[true,false,false,true]],
    ["enemies excluded",{noEnemies:true,area:true},[false,true,true,true]],
    ["zero armor factor",{area:true,bodyVerses:0},[true,true,true,true]],
    ["zero armor factor with override",{area:true,bodyVerses:0,requireVerses:false},[false,false,false,true]]
] as const)test("actual disguise-reveal order: "+name,()=>{
    const b=disguiseReleaseBattle(cfg);try{
        b.step(3);const before=b.read();expect(before.names).toEqual(["FACE","FACE","PROP","FACE"]);
        b.reveal();for(let i=0;i<35&&b.events.impacts===0;i++)b.step();
        const after=b.read();expect(b.events.impacts).toBe(1);expect(after.active).toEqual(wanted);expect(after.hp).toEqual([500,500,500,500]);
        expect(b.events.reveals.slice().sort((a,b)=>a-b)).toEqual(after.ids.filter((_,i)=>!wanted[i]).sort((a,b)=>a-b));
    }finally{b.dispose();}
});
import {Replay} from "@/network/gamestate/Replay";
for(const [name,cfg,expected] of [
    ["active shield armor resists",{bodyVerses:100,shieldVerses:0},[true,true,true,true]],
    ["shield allows despite zero hull response",{bodyVerses:0,shieldVerses:100},[false,false,false,true]],
    ["penetration uses hull factor",{bodyVerses:100,shieldVerses:0,penetrate:true},[false,false,false,true]],
    ["penetration with zero hull factor",{bodyVerses:0,shieldVerses:100,penetrate:true},[true,true,true,true]],
    ["explicit effects override ignores zero armor factor",{bodyVerses:0,shieldVerses:0,requireVerses:false},[false,false,false,true]]
] as const)test("shield and disguise: "+name,()=>{
    const b=disguiseReleaseBattle({area:true,shield:true,...cfg});try{
        b.step(3);expect(b.read().shields).toEqual([30,30,30,30]);b.reveal();
        for(let i=0;i<25&&b.events.impacts===0;i++)b.step();expect(b.events.impacts).toBe(1);
        const end=b.read();expect(end.active).toEqual(expected);expect(end.hp).toEqual([500,500,500,500]);expect(end.shields).toEqual([30,30,30,30]);
    }finally{b.dispose();}
});
test("real player copy-disguise order changes identity, then opted-in warhead removes that acquired disguise",()=>{
    const b=disguiseReleaseBattle({target:"own"});try{
        b.step(3);expect(b.read().names[0]).toBe("FACE");b.copy();
        for(let i=0;i<80&&b.read().names[0]!=="MASK";i++)b.step();
        expect(b.read().names[0]).toBe("MASK");expect(b.read().owners[0]).not.toBe(b.local.name);
        b.reveal();for(let i=0;i<40&&b.events.impacts===0;i++)b.step();
        expect(b.events.impacts).toBe(1);expect(b.read().names[0]).toBe(null);expect(b.read().hp[0]).toBe(500);
    }finally{b.dispose();}
});
test("still vehicle may reacquire terrain disguise through existing lifecycle; permanent infantry stay revealed",()=>{
    const b=disguiseReleaseBattle({area:true});try{
        b.step(3);b.reveal();for(let i=0;i<25&&b.events.impacts===0;i++)b.step();
        const reveal=b.read();expect(reveal.active).toEqual([false,false,false,true]);expect(reveal.cooldowns[2]).toBeGreaterThan(0);
        b.step(20);expect(b.read().names).toEqual([null,null,"PROP","FACE"]);expect(b.read().hp).toEqual(reveal.hp);
    }finally{b.dispose();}
});
test("strict in-flight restore keeps acquired disguise until actual zero-damage impact and matches recovery",()=>{
    const cfg={target:"mirage" as const,delay:true},b=disguiseReleaseBattle(cfg);let cold:ReturnType<typeof disguiseReleaseBattle>|undefined;
    try{
        b.step(3);b.reveal();for(let i=0;i<10&&!b.read().shots;i++)b.step();const first=b.read();
        expect(first.shots).toBe(1);expect(first.names).toEqual(["FACE","FACE","PROP","FACE"]);
        const r=new Replay();r.unserialize(b.snapshot());cold=disguiseReleaseBattle(cfg,r);cold.step(first.tick);
        expect(cold.read()).toEqual(first);
        let seenReveal=false;
        for(let i=0;i<70;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());seenReveal ||= !b.read().active[2];}
        expect(seenReveal).toBe(true);expect(b.read().active).toEqual([true,true,true,true]);
    }finally{b.dispose();cold?.dispose();}
},30000);
test("strict post-impact restore keeps removed infantry identities and mirage countdown with repeatable reenactment",()=>{
    const cfg={area:true},b=disguiseReleaseBattle(cfg);let cold:ReturnType<typeof disguiseReleaseBattle>|undefined;
    try{b.step(3);b.reveal();for(let i=0;i<20&&b.events.impacts===0;i++)b.step();
        const first=b.read();expect(first.active).toEqual([false,false,false,true]);expect(first.cooldowns[2]).toBeGreaterThan(0);
        const r=new Replay();r.unserialize(b.snapshot());cold=disguiseReleaseBattle(cfg,r);cold.step(first.tick);
        expect(cold.read()).toEqual(first);
        for(let i=0;i<35;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().names).toEqual([null,null,"PROP","FACE"]);
    }finally{b.dispose();cold?.dispose();}
},30000);
