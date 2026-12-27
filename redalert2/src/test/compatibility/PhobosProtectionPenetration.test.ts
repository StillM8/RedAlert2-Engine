import {test,expect} from "bun:test";
import {protectionPenetrationBattle,type PenetrationConfig} from "../helpers/PhobosProtectionPenetration";
import {Replay} from "@/network/gamestate/Replay";

const variants:[string,PenetrationConfig,boolean][]=[
    ["IC yes",{protection:"iron",iron:"yes"},true],
    ["IC false",{protection:"iron",iron:"no",force:"yes"},false],
    ["IC default",{protection:"iron"},false],
    ["FS iron fallback",{protection:"force",iron:"yes"},true],
    ["FS explicit false overrides iron",{protection:"force",iron:"yes",force:"no"},false],
    ["FS explicit yes overrides iron",{protection:"force",iron:"no",force:"yes"},true],
    ["FS malformed fallback",{protection:"force",iron:"yes",force:"invalid"},true],
    ["FS default",{protection:"force"},false],
    ["IC stock ignores yes",{protection:"iron",iron:"yes",stock:true},false],
    ["FS NPatch-only ignores flags",{protection:"force",force:"yes",stock:true,npatch:true},false],
    ["IC combined profile",{protection:"iron",iron:"yes",npatch:true},true],
    ["zero Verses actual shot",{protection:"iron",iron:"yes",verses:0},false],
];
for(const [name,cfg,penetrates] of variants)test("actual protection activation then actual player fire: "+name,()=>{
    const b=protectionPenetrationBattle(cfg);
    try{
        b.protect();const before=b.read(),index=cfg.protection==="force"?1:0;
        expect(before.active[index]).toBe(true);expect(before.protection[index].source).toBe(index?"force-shield":"iron-curtain");
        b.hitWait();const after=b.read();expect(b.events.shots).toHaveLength(1);expect(b.events.impacts).toHaveLength(1);
        expect(after.hp[index]).toBe(penetrates?460:500);expect(after.active[index]).toBe(true);
        expect(after.protection[index].source).toBe(before.protection[index].source);
        if(penetrates)expect(b.events.impacts[0].animation).toBe("HITFX");
    }finally{b.dispose();}
},30000);
test("ordinary unprotected body damage remains unchanged",()=>{
    const b=protectionPenetrationBattle({protection:"none",iron:"yes",force:"yes"});
    try{b.hitWait();expect(b.read().hp).toEqual([460,500,500]);expect(b.read().active).toEqual([false,false,false]);}
    finally{b.dispose();}
});
for(const [iron,force,expected] of [["yes","no",[460,500,460]],["no","yes",[500,460,460]]] as const)
test("one actual area impact independently respects iron/force and ordinary targets: "+iron+"/"+force,()=>{
    const b=protectionPenetrationBattle({protection:"both",iron,force,area:true});
    try{
        b.protect("iron");b.protect("force");expect(b.read().active).toEqual([true,true,false]);
        b.hitWait();const after=b.read();expect(after.hp).toEqual(expected);expect(after.active).toEqual([true,true,false]);
    }finally{b.dispose();}
});
test("penetrating body damage does not opt a separate named effect into bypassing protection",()=>{
    const b=protectionPenetrationBattle({iron:"yes",protection:"iron",effects:"blocked"});
    try{
        b.protect();b.hitWait();expect(b.read().hp[0]).toBe(460);expect(b.read().effects[0]).toBe(0);expect(b.read().active[0]).toBe(true);
    }finally{b.dispose();}
});
test("separately opted-in named effect may apply even when body damage cannot penetrate",()=>{
    const b=protectionPenetrationBattle({iron:"no",protection:"iron",effects:"allowed"});
    try{
        b.protect();b.hitWait();expect(b.read().hp[0]).toBe(500);expect(b.read().effects[0]).toBe(1);expect(b.read().active[0]).toBe(true);
    }finally{b.dispose();}
});
test("ordinary mind-control weapon remains subject to its own invulnerability eligibility",()=>{
    const b=protectionPenetrationBattle({iron:"yes",protection:"iron",mindControl:true});
    try{
        b.protect();b.control();b.step(30);expect(b.events.shots.some(x=>x.name==="Control")).toBe(true);
        expect(b.read().owners[0]).toBe("Guard");expect(b.read().linked[0]).toBe(false);expect(b.read().hp[0]).toBe(500);
    }finally{b.dispose();}
});

test("force-only penetration still observes zero Verses and actual force-fire eligibility",()=>{
    const b=protectionPenetrationBattle({protection:"force",force:"yes",verses:0});
    try{b.protect();b.hitWait();expect(b.events.shots).toHaveLength(1);expect(b.read().hp[1]).toBe(500);expect(b.read().active[1]).toBe(true);}
    finally{b.dispose();}
});
test("separately opted-in named effect passes Force Shield while independent body penetration is false",()=>{
    const b=protectionPenetrationBattle({protection:"force",iron:"yes",force:"no",effects:"allowed"});
    try{b.protect();b.hitWait();expect(b.read().hp[1]).toBe(500);expect(b.read().effects[1]).toBe(1);expect(b.read().active[1]).toBe(true);}
    finally{b.dispose();}
});
test("separate named-pool shield without invulnerability is not bypassed by either status flag",()=>{
    const b=protectionPenetrationBattle({protection:"none",iron:"yes",force:"yes",shield:true});
    try{expect(b.read().shield[0]).toBe(80);b.hitWait();expect(b.read().hp[0]).toBe(500);expect(b.read().shield[0]).toBe(40);}
    finally{b.dispose();}
});
test("unqualified combined active named-pool plus Iron Curtain retains prior conservative protection",()=>{
    const b=protectionPenetrationBattle({protection:"iron",iron:"yes",shield:true});
    try{b.protect();b.hitWait();expect(b.read().hp[0]).toBe(500);expect(b.read().shield[0]).toBe(80);expect(b.read().active[0]).toBe(true);}
    finally{b.dispose();}
});
for(const kind of ["iron","force"] as const)
test("strict checkpoint with actual "+kind+" protection timer and airborne penetrating shot",()=>{
    const cfg={protection:kind,iron:"yes",force:"yes",delay:true,duration:150},b=protectionPenetrationBattle(cfg);
    let cold:ReturnType<typeof protectionPenetrationBattle>|undefined;
    try{
        b.protect();b.hit();b.until(()=>b.read().inFlight.length===1);
        const index=kind==="iron"?0:1,first=b.read();expect(first.active[index]).toBe(true);expect(first.hp[index]).toBe(500);
        const r=new Replay();r.unserialize(b.snapshot());cold=protectionPenetrationBattle(cfg,r);cold.step(first.tick);expect(cold.read()).toEqual(first);
        let hit=false;
        for(let i=0;i<100;i++){b.step();cold.step();const now=b.read();expect(cold.read()).toEqual(now);if(now.hp[index]===460){hit=true;expect(now.active[index]).toBe(true);}}
        expect(hit).toBe(true);expect(b.read().hp[index]).toBe(460);expect(b.read().inFlight).toEqual([]);
    }finally{b.dispose();cold?.dispose();}
},30000);
test("actual Iron Curtain expires after shot was emitted; ordinary nonpenetrating damage then lands",()=>{
    const cfg={protection:"iron" as const,iron:"no",delay:true,duration:12},b=protectionPenetrationBattle(cfg);
    let cold:ReturnType<typeof protectionPenetrationBattle>|undefined;
    try{
        b.protect();b.hit();b.until(()=>b.read().inFlight.length===1);const first=b.read();
        expect(first.active[0]).toBe(true);expect(first.hp[0]).toBe(500);
        const r=new Replay();r.unserialize(b.snapshot());cold=protectionPenetrationBattle(cfg,r);cold.step(first.tick);expect(cold.read()).toEqual(first);
        let expired=false;
        for(let i=0;i<60;i++){b.step();cold.step();const now=b.read();expect(cold.read()).toEqual(now);if(!now.active[0]&&now.hp[0]===500)expired=true;}
        expect(expired).toBe(true);expect(b.read().hp[0]).toBe(460);expect(b.read().active[0]).toBe(false);
    }finally{b.dispose();cold?.dispose();}
},30000);
for(const kind of ["iron","force"] as const)
test("actual "+kind+" activated after a nonpenetrating shot was already airborne blocks that impact",()=>{
    const b=protectionPenetrationBattle({protection:kind,iron:"no",force:"no",delay:true});
    try{
        const index=kind==="iron"?0:1;b.hit();b.until(()=>b.read().inFlight.length===1);
        expect(b.read().active[index]).toBe(false);b.protect();expect(b.read().inFlight.length).toBe(1);
        expect(b.read().active[index]).toBe(true);b.until(()=>b.events.impacts.length===1);
        expect(b.read().active[index]).toBe(true);expect(b.read().hp[index]).toBe(500);
    }finally{b.dispose();}
},30000);

for(const kind of ["iron","force"] as const)
test("actual lethal body shot through matching "+kind+" protection destroys the techno",()=>{
    const index=kind==="iron"?0:1,b=protectionPenetrationBattle({protection:kind,iron:"yes",force:"yes",damage:600});
    try{
        b.protect();expect(b.read().active[index]).toBe(true);b.hitWait();
        const after=b.read();expect(after.hp[index]).toBe(0);expect(after.destroyed[index]).toBe(true);expect(after.present[index]).toBe(false);
    }finally{b.dispose();}
});
test("ordinary lethal attempt without matching flag keeps the protected techno alive",()=>{
    const b=protectionPenetrationBattle({protection:"force",iron:"yes",force:"no",damage:600});
    try{b.protect();b.hitWait();const after=b.read();expect(after.hp[1]).toBe(500);expect(after.destroyed[1]).toBe(false);expect(after.present[1]).toBe(true);}
    finally{b.dispose();}
});
