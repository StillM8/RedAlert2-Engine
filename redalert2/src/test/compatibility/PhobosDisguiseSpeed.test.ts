import {test,expect} from "bun:test";
import {disguiseSpeedBattle,type DisguiseSpeedConfig,travel} from "../helpers/PhobosDisguiseSpeed";
import {Replay} from "@/network/gamestate/Replay";

const variants:[string,DisguiseSpeedConfig,number][]=[
    ["fast",{tag:"yes",defaultLook:"FAST"},30],
    ["slow",{tag:"yes",defaultLook:"SLOW"},7],
    ["stock",{tag:"yes",stock:true,defaultLook:"FAST"},15],
    ["false",{tag:"no",defaultLook:"FAST"},15],
    ["omitted",{defaultLook:"SLOW"},15],
    ["malformed",{tag:"invalid",defaultLook:"FAST"},15],
];
for(const [name,cfg,expected] of variants)test("actual movement speed uses only logical disguise when enabled: "+name,()=>{
    const b=disguiseSpeedBattle(cfg);
    try{
        b.step(2);const before=b.read();b.move();const trace=b.trace(35);
        const max=Math.max(...trace.slice(1).map((s,i)=>travel(s.spy.pos,trace[i].spy.pos)));
        expect(max).toBeCloseTo(expected,7);
        expect(trace.at(-1)!.spy.trueSpeed).toBe(before.spy.trueSpeed);
        expect(trace.at(-1)!.spy.appearance).toBe(cfg.defaultLook);
        expect(trace.at(-1)!.spy.owner).toBe("Lead");
    }finally{b.dispose();}
});
test("real spy movement is still disguise-speed when enemy detection reveals its identity",()=>{
    const b=disguiseSpeedBattle({tag:"yes",defaultLook:"FAST",detector:true});
    try{
        b.step(2);const before=b.read();expect(before.spy.detected).toBe(false);b.move();const trace=b.trace(70);
        const detected=trace.findIndex(s=>s.spy.detected);
        expect(detected).toBeGreaterThan(0);expect(trace[detected].spy.active).toBe(true);
        expect(trace[detected].spy.appearance).toBe("FAST");
        const steps=trace.slice(1).map((s,i)=>({d:travel(s.spy.pos,trace[i].spy.pos),seen:s.spy.detected}));
        expect(Math.max(...steps.filter(s=>!s.seen).map(s=>s.d))).toBeCloseTo(30,7);
        expect(Math.max(...steps.filter(s=>s.seen).map(s=>s.d))).toBeCloseTo(30,7);
    }finally{b.dispose();}
});
test("copy actual enemy slow infantry changes the moving spy speed, RemoveDisguise reverts true movement speed",()=>{
    const b=disguiseSpeedBattle({tag:"yes",defaultLook:"FAST"});
    try{
        b.step(2);b.copy("SLOW");b.until(()=>b.read().spy.appearance==="SLOW");
        expect(b.read().spy.appearanceOwner).toBe("Guard");b.move();
        const slow=b.trace(30);
        expect(Math.max(...slow.slice(1).map((s,i)=>travel(s.spy.pos,slow[i].spy.pos)))).toBeCloseTo(7,7);
        b.remove();b.until(()=>!b.read().spy.active);const clear=b.read(),normal=b.trace(35);
        expect(clear.spy.hp).toBe(500);expect(clear.spy.appearance).toBeNull();expect(clear.spy.taskTypes).toContain("move");
        expect(Math.max(...normal.slice(1).map((s,i)=>travel(s.spy.pos,normal[i].spy.pos)))).toBeCloseTo(15,7);
    }finally{b.dispose();}
});
test("terrain camouflage is never used as a Techno speed override",()=>{
    const b=disguiseSpeedBattle({tag:"yes"});
    try{
        b.step(2);const before=b.read();expect(before.mirage.appearance).toBe("PROP");
        expect(before.mirage.baseSpeed).toBe(before.mirage.trueSpeed);
        b.moveMirage();const trace=b.trace(80),after=trace.at(-1)!;
        expect(after.mirage.baseSpeed).toBe(before.mirage.trueSpeed);
        expect(after.mirage.pos).not.toEqual(before.mirage.pos);
    }finally{b.dispose();}
});

test("own slow default can really copy a faster enemy model and move at that model's pace",()=>{
    const b=disguiseSpeedBattle({tag:"yes",defaultLook:"SLOW"});
    try{
        b.step(2);b.copy("FAST");b.until(()=>b.read().spy.appearance==="FAST");b.move();
        const rows=b.trace(35);expect(rows[34].spy.appearanceOwner).toBe("Guard");
        expect(Math.max(...rows.slice(1).map((s,i)=>travel(s.spy.pos,rows[i].spy.pos)))).toBeCloseTo(30,7);
    }finally{b.dispose();}
});
test("logical zero-speed appearance is not a missing override, actual removal enables normal movement",()=>{
    const b=disguiseSpeedBattle({tag:"yes",defaultLook:"STILL"});
    try{
        b.step(2);const before=b.read();expect(before.spy.baseSpeed).toBe(0);
        b.move();b.step(35);expect(b.read().spy.pos).toEqual(before.spy.pos);
        b.remove();b.until(()=>!b.read().spy.active);expect(b.read().spy.baseSpeed).toBeCloseTo(before.spy.trueSpeed,9);
        b.move();const after=b.trace(35);
        expect(Math.max(...after.slice(1).map((s,i)=>travel(s.spy.pos,after[i].spy.pos)))).toBeCloseTo(15,7);
    }finally{b.dispose();}
});
test("existing automatic Ares speed multiplier applies to substituted speed, not lost or applied twice",()=>{
    const b=disguiseSpeedBattle({tag:"yes",defaultLook:"SLOW",speedMultiplier:0.5});
    try{
        b.step(2);const before=b.read();expect(before.spy.aresSpeed).toBe(0.5);
        b.move();const rows=b.trace(35);
        expect(Math.max(...rows.slice(1).map((s,i)=>travel(s.spy.pos,rows[i].spy.pos)))).toBeCloseTo(3,7);
        b.remove();b.until(()=>!b.read().spy.active);const clear=b.read();expect(clear.spy.aresSpeed).toBe(0.5);
        const normal=b.trace(35);
        expect(Math.max(...normal.slice(1).map((s,i)=>travel(s.spy.pos,normal[i].spy.pos)))).toBeCloseTo(7,7);
    }finally{b.dispose();}
});
test("strict moving checkpoint preserves logical disguise speed through actual enemy detection and later removal",()=>{
    const cfg={tag:"yes",defaultLook:"FAST" as const,detector:true},b=disguiseSpeedBattle(cfg);let cold:ReturnType<typeof disguiseSpeedBattle>|undefined;
    try{
        b.step(2);const start=b.read();b.move();b.until(()=>travel(start.spy.pos,b.read().spy.pos)>0);
        const first=b.read();expect(first.spy.active).toBe(true);expect(first.spy.detected).toBe(false);
        const r=new Replay();r.unserialize(b.snapshot());cold=disguiseSpeedBattle(cfg,r);cold.step(first.tick);expect(cold.read()).toEqual(first);
        let saw=false;
        for(let i=0;i<35;i++){b.step();cold.step();const now=b.read();expect(cold.read()).toEqual(now);saw ||=now.spy.detected;expect(now.spy.active).toBe(true);}
        expect(saw).toBe(true);expect(b.read().spy.appearance).toBe("FAST");
        b.remove();cold.remove();let clear=false;
        for(let i=0;i<60;i++){b.step();cold.step();const now=b.read();expect(cold.read()).toEqual(now);clear ||=!now.spy.active;}
        expect(clear).toBe(true);expect(b.read().spy.baseSpeed).toBe(b.read().spy.trueSpeed);
    }finally{b.dispose();cold?.dispose();}
},30000);
test("copied slower appearance and then cleared appearance survive successive strict mid-motion checkpoints",()=>{
    const cfg={tag:"yes",defaultLook:"FAST" as const},b=disguiseSpeedBattle(cfg);let cold:ReturnType<typeof disguiseSpeedBattle>|undefined,again:ReturnType<typeof disguiseSpeedBattle>|undefined;
    try{
        b.step(2);b.copy("SLOW");b.until(()=>b.read().spy.appearance==="SLOW");b.move();b.step(20);
        const first=b.read();expect(first.spy.appearanceOwner).toBe("Guard");expect(first.spy.taskTypes).toContain("move");
        const r=new Replay();r.unserialize(b.snapshot());cold=disguiseSpeedBattle(cfg,r);cold.step(first.tick);expect(cold.read()).toEqual(first);
        for(let i=0;i<40;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        b.remove();cold.remove();
        for(let i=0;i<55;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        const clear=b.read();expect(clear.spy.active).toBe(false);expect(clear.spy.baseSpeed).toBe(clear.spy.trueSpeed);
        const r2=new Replay();r2.unserialize(cold.snapshot());again=disguiseSpeedBattle(cfg,r2);again.step(clear.tick);expect(again.read()).toEqual(clear);
        b.copy("FAST");again.copy("FAST");
        for(let i=0;i<35;i++){b.step();again.step();expect(again.read()).toEqual(b.read());}
        expect(b.read().spy.active).toBe(true);expect(b.read().spy.appearance).toBe("FAST");
        b.move(26,22);again.move(26,22);for(let i=0;i<50;i++){b.step();again.step();expect(again.read()).toEqual(b.read());}
    }finally{b.dispose();cold?.dispose();again?.dispose();}
},30000);
