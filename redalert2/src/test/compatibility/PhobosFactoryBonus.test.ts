import {test,expect} from "bun:test";
import {factoryBonusBattle,type FactoryBonusConfig} from "../helpers/PhobosFactoryBonus";
import {Replay} from "@/network/gamestate/Replay";

const matrix:[string,FactoryBonusConfig,number,number][]=[
    ["one ordinary",{factories:["NORM"]},69,436],
    ["two ordinary",{factories:["NORM","NORM"]},138,220],
    ["three ordinary",{factories:["NORM","NORM","NORM"]},277,112],
    ["one ordinary one flagged",{factories:["NORM","AUX"]},69,436],
    ["flagged primary still delivers",{factories:["AUX","NORM"]},69,436],
    ["two ordinary one flagged",{factories:["NORM","NORM","AUX"]},138,220],
    ["only flagged still produces",{factories:["AUX"]},69,436],
    ["two flagged receive no multiple-factory bonus",{factories:["AUX","AUX"]},69,436],
    ["explicit false",{factories:["NORM","AUX"],flag:"no"},138,220],
    ["omission",{factories:["NORM","AUX"],flag:null},138,220],
    ["malformed",{factories:["NORM","AUX"],flag:"invalid"},138,220],
    ["stock ignores flag",{factories:["NORM","AUX"],stock:true},138,220],
    ["NPatch-only ignores flag",{factories:["NORM","AUX"],stock:true,npatch:true},138,220],
    ["combined selected Phobos",{factories:["NORM","AUX"],npatch:true},69,436],
    ["Ares nominal cost/time formula composes",{factories:["NORM","AUX"],ares:true},69,436],
    ["other factory category not subtracted",{factories:["NORM","NORM"],extraCategory:true},138,220],
    ["actual land vehicle purchase from mixed factories",{product:"TRACK",factories:["AUX","NORM"]},69,436],
    ["marked naval category does not subtract from land bonus",{product:"TRACK",factories:["NORM","NORM"],extraCategory:true},138,220],
];
for(const [name,cfg,spent,finish] of matrix)test("actual purchase rate and delivery: "+name,()=>{
    const b=factoryBonusBattle(cfg);
    try{const before=b.ready();expect(before.count).toBe(cfg.factories!.length);expect(before.otherCount).toBe(cfg.extraCategory?1:0);expect(before.credits).toBe(2000);
        b.purchase();b.step(60);const partial=b.read();expect(partial.queue?.price).toBe(500);expect(partial.queue?.spent).toBe(spent);
        b.until(()=>b.events.produced.length===1);const after=b.read();
        expect(after.tick).toBe(finish);expect(after.credits).toBe(1500);expect(after.queue).toBeNull();expect(after.count).toBe(before.count);
        expect(after.products).toHaveLength(1);expect(b.events.produced[0].cell).toEqual(before.factories.find(x=>x.id===before.primary)!.cell);
    }finally{b.dispose();}
},30000);
test("actual player can select flagged secondary as primary and it still produces at normal rate",()=>{
    const b=factoryBonusBattle({factories:["NORM","AUX"]});
    try{const before=b.ready();const aux=before.factories.find(x=>x.name==="AUX")!;b.setPrimary("AUX");b.step();
        expect(b.read().primary).toBe(aux.id);b.purchase();b.until(()=>b.events.produced.length===1);
        expect(b.read().tick).toBe(437);expect(b.read().credits).toBe(1500);expect(b.read().count).toBe(2);
        expect(b.events.produced[0].cell).toEqual(aux.cell);
    }finally{b.dispose();}
},30000);
const changes:[string,FactoryBonusConfig,"sale"|"capture","NORM"|"AUX",number,number][]=[
    ["selling flagged does not remove a speed bonus",{factories:["NORM","AUX"]},"sale","AUX",69,35],
    ["selling an ordinary bonus provider slows remaining progress",{factories:["NORM","NORM","AUX"]},"sale","NORM",138,35],
    ["capturing flagged provider does not accelerate",{factories:["NORM","AUX"],capture:"AUX"},"capture","AUX",69,35],
    ["capturing ordinary provider accelerates remaining progress",{factories:["NORM","AUX"],capture:"NORM"},"capture","NORM",69,69],
];
for(const [name,cfg,kind,type,firstSpent,afterSpend] of changes)test("actual queue and factory ownership change: "+name,()=>{
    const b=factoryBonusBattle(cfg);
    try{const before=b.ready();b.purchase();b.step(60);const partial=b.read();expect(partial.queue?.spent).toBe(firstSpent);
        if(kind==="sale"){b.sell(type);b.until(()=>b.read().count===before.count-1);}
        else {b.capture();b.until(()=>b.read().count===before.count+1);}
        const changed=b.read();expect(changed.queue?.price).toBe(500);expect(changed.queue!.spent).toBeGreaterThanOrEqual(firstSpent);
        b.step(30);const delta=b.read().queue!.spent-changed.queue!.spent;
        expect(Math.abs(delta-afterSpend)).toBeLessThanOrEqual(1);
        b.until(()=>b.events.produced.length===1);const after=b.read();expect(after.products).toHaveLength(1);
        expect(after.credits).toBe(kind==="sale"?1600:1500);expect(after.queue).toBeNull();
        expect(b.events.produced[0].cell).toEqual(after.factories.find(x=>x.id===after.primary)!.cell);
    }finally{b.dispose();}
},30000);
for(const kind of ["sale","capture"] as const)test("strict partial production then real "+kind+" and continued rate/payment",()=>{
    const cfg:FactoryBonusConfig={factories:["NORM","AUX"],capture:kind==="capture"?"NORM":undefined},b=factoryBonusBattle(cfg);
    let cold:ReturnType<typeof factoryBonusBattle>|undefined;
    try{b.ready();b.purchase();b.step(60);const first=b.read();
        expect(first.queue?.spent).toBe(69);expect(first.count).toBe(2);expect(first.products).toEqual([]);
        const r=new Replay();r.unserialize(b.snapshot());cold=factoryBonusBattle(cfg,r);cold.step(first.tick);expect(cold.read()).toEqual(first);
        if(kind==="sale"){b.sell("AUX");cold.sell("AUX");}else{b.capture();cold.capture();}
        let countChanged=false;
        for(let i=0;i<420;i++){b.step();cold.step();const now=b.read();expect(cold.read()).toEqual(now);
            if(now.count===(kind==="sale"?1:3))countChanged=true;if(b.events.produced.length===1)break;}
        expect(countChanged).toBe(true);expect(b.read().products).toHaveLength(1);expect(b.read().queue).toBeNull();
        expect(b.read().credits).toBe(kind==="sale"?1600:1500);expect(cold.events.produced).toEqual(b.events.produced);
    }finally{b.dispose();cold?.dispose();}
},30000);
