import {test,expect} from "bun:test";
import {defaultDisguiseBattle,type DefaultDisguiseConfig} from "../helpers/PhobosDefaultDisguise";
import {Replay} from "@/network/gamestate/Replay";

const cases:[string,DefaultDisguiseConfig,string,string,string][]=[
    ["type beats side",{tag:"TYPEFACE",side:true},"TYPEFACE","TYPEFACE","FACE"],
    ["type beats stock",{tag:"TYPEFACE"},"TYPEFACE","TYPEFACE","FACE"],
    ["lowercase reference",{tag:"typeface",side:true},"TYPEFACE","TYPEFACE","FACE"],
    ["omitted side fallback",{side:true},"SIDEFACE","SIDENOD","FACE"],
    ["empty side fallback",{tag:"",side:true},"SIDEFACE","SIDENOD","FACE"],
    ["invalid side fallback",{tag:"MISSING",side:true},"SIDEFACE","SIDENOD","FACE"],
    ["wrong object category",{tag:"VAN",side:true},"SIDEFACE","SIDENOD","FACE"],
    ["default General without side",{},"FACE","FACE","FACE"],
    ["stock ignores type",{tag:"TYPEFACE",stock:true,side:true},"SIDEFACE","SIDENOD","SIDEFACE"],
];
for(const [name,cfg,own,enemy,other] of cases)test(name,()=>{
    const b=defaultDisguiseBattle(cfg);
    try{
        b.step(2);const s=b.read();
        expect(s.owned[0]).toMatchObject({type:"SPY",owner:"Lead",hp:500,disguise:own,disguiseOwner:"Lead",active:true});
        expect(s.enemy).toMatchObject({type:"SPY",owner:"Guard",hp:500,disguise:enemy,disguiseOwner:"Guard",active:true});
        expect(s.other.disguise).toBe(other);
        expect(s.mirage.disguise).toBe("PROP");
    }finally{b.dispose();}
});
test("paid production gives per-type disguise without changing ownership, type or price",()=>{
    const b=defaultDisguiseBattle({tag:"TYPEFACE",side:true});
    try{
        b.step(2);const before=b.read();b.produce();
        b.until(()=>b.read().owned.length===2);b.step(40);
        const after=b.read();
        expect(before.credits-after.credits).toBe(160);
        expect(after.owned[1]).toMatchObject({type:"SPY",owner:"Lead",hp:500,disguise:"TYPEFACE",disguiseOwner:"Lead",active:true});
        expect(b.events.produced).toEqual([after.owned[1].id]);
        expect(after.queue).toBeNull();
    }finally{b.dispose();}
});

test("real movement keeps the initial disguise, then copy and remove use existing gameplay lifecycle",()=>{
    const b=defaultDisguiseBattle({tag:"TYPEFACE",side:true});
    try{
        b.step(2);const id=b.startId;b.move(id,24,20);
        b.until(()=>b.read().owned[0].cell.join(",")==="24,20");
        b.step(20);expect(b.read().owned[0]).toMatchObject({disguise:"TYPEFACE",disguiseOwner:"Lead"});
        b.copy(id);b.until(()=>b.read().owned[0].disguise==="MODEL");
        let current=b.read().owned[0];expect(current).toMatchObject({type:"SPY",owner:"Lead",disguise:"MODEL",disguiseOwner:"Guard",hp:500});
        b.move(id,23,21);b.until(()=>b.read().owned[0].cell.join(",")==="23,21");b.step(10);
        b.reveal(id);b.until(()=>!b.read().owned[0].active);b.step(30);
        current=b.read().owned[0];expect(current).toMatchObject({type:"SPY",owner:"Lead",disguise:null,disguiseOwner:null,hp:500,active:false});
        expect(b.read().enemy.disguise).toBe("TYPEFACE");
        expect(b.events.disguise.some(e=>e.id===id&&e.name==="MODEL")).toBe(true);
        expect(b.events.disguise.some(e=>e.id===id&&e.name===null)).toBe(true);
        b.produce();b.until(()=>b.read().owned.length===2);b.step(40);
        expect(b.read().owned.map(o=>o.disguise)).toEqual([null,"TYPEFACE"]);
    }finally{b.dispose();}
},30000);

test("strict checkpoint while actual paid spy is in queue, then delivery without extra debit",()=>{
    const cfg={tag:"TYPEFACE",side:true},b=defaultDisguiseBattle(cfg);let cold:ReturnType<typeof defaultDisguiseBattle>|undefined;
    try{
        b.step(2);b.produce();b.until(()=>!!b.read().queue&&b.read().queue!.spent>=32);
        const first=b.read();expect(first.queue!.spent).toBeGreaterThan(0);expect(first.queue!.spent).toBeLessThan(160);
        expect(first.owned).toHaveLength(1);
        const r=new Replay();r.unserialize(b.snapshot());cold=defaultDisguiseBattle(cfg,r);cold.step(first.tick);
        expect(cold.read()).toEqual(first);
        for(let i=0;i<180;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().owned).toHaveLength(2);expect(b.read().credits).toBe(840);
        expect(b.read().owned[1].disguise).toBe("TYPEFACE");expect(b.read().queue).toBeNull();
    }finally{b.dispose();cold?.dispose();}
},30000);

test("strict save honors copied, revealed and newly produced identities without reapplying defaults on load",()=>{
    const cfg={tag:"TYPEFACE",side:true},b=defaultDisguiseBattle(cfg);let cold:ReturnType<typeof defaultDisguiseBattle>|undefined,again:ReturnType<typeof defaultDisguiseBattle>|undefined;
    try{
        b.step(2);b.produce();b.until(()=>b.read().owned.length===2);b.step(40);
        const id=b.startId;b.copy(id);b.until(()=>b.read().owned[0].disguise==="MODEL");
        b.move(id,24,21);b.until(()=>b.read().owned[0].cell.join(",")==="24,21");b.step(20);
        const copied=b.read();expect(copied.owned.map(o=>o.disguise)).toEqual(["MODEL","TYPEFACE"]);
        const r=new Replay();r.unserialize(b.snapshot());cold=defaultDisguiseBattle(cfg,r);cold.step(copied.tick);expect(cold.read()).toEqual(copied);
        b.reveal(id);cold.reveal(id);
        for(let i=0;i<45;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        const revealed=b.read();expect(revealed.owned.map(o=>o.disguise)).toEqual([null,"TYPEFACE"]);
        const second=new Replay();second.unserialize(cold.snapshot());again=defaultDisguiseBattle(cfg,second);again.step(revealed.tick);expect(again.read()).toEqual(revealed);
        b.move(id,24,23);again.move(id,24,23);
        for(let i=0;i<65;i++){b.step();again.step();expect(again.read()).toEqual(b.read());}
        expect(b.read().owned[0]).toMatchObject({active:false,disguise:null,cell:[24,23]});
        expect(b.read().owned[1].disguise).toBe("TYPEFACE");
    }finally{b.dispose();cold?.dispose();again?.dispose();}
},30000);
for(const [cfg,face] of [[{tag:"TYPEFACE",side:true,stock:true},"SIDEFACE"],[{tag:"MISSING",side:true},"SIDEFACE"],[{},"FACE"]] as const)
test("paid stock or missing type retains expected legacy default "+JSON.stringify(cfg),()=>{
    const b=defaultDisguiseBattle(cfg);
    try{
        b.step(2);const before=b.read();b.produce();b.until(()=>b.read().owned.length===2);b.step(40);
        const after=b.read();expect(before.credits-after.credits).toBe(160);
        expect(after.owned[1]).toMatchObject({type:"SPY",owner:"Lead",disguise:face,disguiseOwner:"Lead",active:true});
        expect(b.events.produced).toEqual([after.owned[1].id]);
    }finally{b.dispose();}
},30000);
