import {test,expect} from "bun:test";
import {initialStrengthBattle,type InitialStrengthConfig,type InitialProduct} from "../helpers/PhobosInitialStrength";
import {Replay} from "@/network/gamestate/Replay";

const matrix:[string,InitialStrengthConfig,number][]=[
    ["infantry configured",{strength:"230"},230],
    ["infantry zero clamps",{strength:"0"},1],
    ["infantry negative clamps",{strength:"-5"},1],
    ["infantry above max clamps",{strength:"900"},500],
    ["infantry absent",{},500],
    ["infantry malformed",{strength:"bogus"},500],
    ["stock ignores configured",{strength:"230",stock:true},500],
    ["NPatch-only ignores configured",{strength:"230",stock:true,npatch:true},500],
    ["combined selected profile",{strength:"230",npatch:true},230],
    ["vehicle configured",{product:"TRACK",strength:"230"},230],
    ["vehicle low clamp",{product:"TRACK",strength:"0"},1],
    ["vehicle default",{product:"TRACK"},500],
    ["vehicle stock",{product:"TRACK",strength:"230",stock:true},500],
    ["building configured",{product:"FORT",strength:"230"},230],
    ["building low clamp",{product:"FORT",strength:"-12"},1],
    ["building max clamp",{product:"FORT",strength:"900"},500],
    ["building default",{product:"FORT"},500],
    ["building stock",{product:"FORT",strength:"230",stock:true},500],
];
for(const [name,cfg,hp] of matrix)test("actual purchase and creation-time strength: "+name,()=>{
    const b=initialStrengthBattle(cfg);
    try {
        b.ready();const before=b.read();expect(before.credits).toBe(1000);
        // Explicit map rows control starting HP, even on a type with InitialStrength.
        expect(before.map.map(x=>[x.hp,x.max,x.projected])).toEqual([[250,500,250],[500,500,500]]);
        expect(before.placed).toEqual([]);b.purchase();const ready=b.waitReady();
        expect(ready.credits).toBe(840);
        if(cfg.product==="FORT"){expect(ready.placed).toEqual([]);expect(ready.queue?.spent).toBe(160);b.place();b.until(()=>b.read().placed.length===1);}
        const after=b.read();expect(after.queue).toBeNull();expect(after.credits).toBe(840);expect(after.placed).toHaveLength(1);
        const unit=after.placed[0];expect([unit.hp,unit.max,unit.projected]).toEqual([hp,500,hp]);
        expect(unit.owner).toBe("Lead");expect(unit.destroyed).toBe(false);
        expect(b.events.produced).toEqual([{id:unit.id,hp,max:500,projected:hp}]);
        expect(after.map).toEqual(before.map);
    }finally{b.dispose();}
},30000);

for(const product of ["SCOUT","TRACK","FORT"] as InitialProduct[])test("strict replay partially paid queued "+product+" then real purchase and subsequent body damage",()=>{
    const cfg={product,strength:"230"},b=initialStrengthBattle(cfg);let cold:ReturnType<typeof initialStrengthBattle>|undefined;
    try{
        b.ready();b.purchase();b.until(()=>!!b.read().queue&&b.read().queue!.spent>30);const first=b.read();
        expect(first.queue!.spent).toBeLessThan(160);expect(first.credits).toBe(1000-first.queue!.spent);expect(first.placed).toEqual([]);
        const r=new Replay();r.unserialize(b.snapshot());cold=initialStrengthBattle(cfg,r);cold.step(first.tick);expect(cold.read()).toEqual(first);
        for(let i=0;i<85;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        if(product==="FORT"){expect(b.read().queue?.spent).toBe(160);b.place();cold.place();b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().placed).toHaveLength(1);expect(b.read().placed[0].hp).toBe(230);expect(b.read().placed[0].max).toBe(500);
        expect(b.read().credits).toBe(840);expect(cold.events.produced).toEqual(b.events.produced);
        if(product==="SCOUT"){b.move();cold.move();for(let i=0;i<120;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
            expect(b.read().placed[0].cell).toEqual([23,21]);}
        b.damage();cold.damage();
        for(let i=0;i<35;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().placed[0].hp).toBe(205);expect(b.read().placed[0].max).toBe(500);
        expect(cold.events.hits).toEqual(b.events.hits);expect(b.events.hits.map(x=>x.amount)).toEqual([25]);
        expect(b.read().map.map(x=>x.hp)).toEqual([250,500]);
    }finally{b.dispose();cold?.dispose();}
},30000);
test("strict post-damage checkpoint does not reapply initial health to existing object",()=>{
    const cfg={product:"SCOUT" as const,strength:"230"},b=initialStrengthBattle(cfg);let cold:ReturnType<typeof initialStrengthBattle>|undefined;
    try{b.ready();b.purchase();b.waitReady();b.move();b.until(()=>b.read().placed[0].cell.join(",")==="23,21");
        b.damage();b.until(()=>b.events.hits.length===1);b.step(5);const first=b.read();
        expect(first.placed[0].hp).toBe(205);expect(first.placed[0].max).toBe(500);
        const save=new Replay();save.unserialize(b.snapshot());cold=initialStrengthBattle(cfg,save);cold.step(first.tick);expect(cold.read()).toEqual(first);
        for(let i=0;i<50;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().placed[0].hp).toBe(205);expect(b.read().credits).toBe(840);
    }finally{b.dispose();cold?.dispose();}
},30000);
