import {test,expect} from "bun:test";
import {factoryPlantFilterBattle,type PlantFilterConfig,type Item} from "../helpers/PhobosFactoryPlantFilter";
import {Replay} from "@/network/gamestate/Replay";
const items:Item[]=["SCOUT","WORKER","STEEL","ORGAN","LAB","WALL","PLANE"];
const matrix:[string,PlantFilterConfig,number[]][]=[
    ["per-type selection",{},[100,200,100,100,100,200,200]],
    ["deny beats allow",{deny:"SCOUT,LAB"},[200,200,100,100,200,200,200]],
    ["deny only",{allow:"",deny:"WORKER,STEEL"},[100,200,200,100,100,100,100]],
    ["empty lists are ordinary",{allow:""},[100,100,100,100,100,100,100]],
    ["unresolved list entries are not types",{allow:"UNKNOWN"},[100,100,100,100,100,100,100]],
    ["normalized type names",{allow:"scout, SCOUT, worker "},[100,100,200,200,200,200,200]],
    ["stock ignores restrictions",{stock:true},[100,100,100,100,100,100,100]],
    ["NPatch only excludes organic vehicle",{stock:true,npatch:true},[100,100,100,200,100,100,100]],
    ["both profiles keep NPatch organic exclusion",{npatch:true},[100,200,100,200,100,200,200]],
    ["flag off",{plantFlag:"no"},[200,200,200,200,200,200,200]],
    ["per-type Ares modifier",{multiplier:"0.5"},[150,200,150,150,150,200,200]],
    ["zero modifier",{multiplier:"0"},[200,200,200,200,200,200,200]],
    ["signed Ares modifier",{multiplier:"-1"},[300,200,300,300,300,200,200]],
    ["two restricted plants",{plants:2,multiplier:"0.5"},[125,200,125,125,125,200,200]],
    ["separate restricted and ordinary group multiplier",{ordinary:true,multiplier:"0.5"},[120,160,120,120,120,160,160]],
    ["two distinct restricted providers",{ordinary:true,secondaryAllow:"SCOUT,WORKER",multiplier:"0.5"},[130,160,150,150,150,200,200]],
    ["second provider denies only its contribution",{ordinary:true,secondaryAllow:"SCOUT,WORKER",secondaryDeny:"SCOUT",multiplier:"0.5"},[150,160,150,150,150,200,200]],
    ["mixed stock unchanged",{ordinary:true,multiplier:"0.5",stock:true},[130,130,130,130,130,130,130]],
];
for(const [name,cfg,want] of matrix)test("actual price and paid units: "+name,()=>{
    const b=factoryPlantFilterBattle(cfg);try{
        b.step(3);const initial=b.read();
        expect(items.map(x=>initial.quotes[x])).toEqual(want);
        expect(b.tooltip("SCOUT")).toBe("SCOUT\n$"+want[0]);expect(b.tooltip("WORKER")).toBe("WORKER\n$"+want[1]);
        b.purchase("SCOUT");b.purchase("WORKER");b.step();
        expect(b.read().queues.flat().map(q=>q.price)).toEqual(want.slice(0,2));
        b.wait(()=>b.produced("SCOUT")&&b.produced("WORKER"));
        const final=b.read();expect(final.credits).toBe(5000-want[0]-want[1]);
        expect(final.items.map(i=>i.paid)).toEqual(want.slice(0,2));expect(final.queues.flat()).toEqual([]);
    }finally{b.dispose();}
},30000);
test("actual sale retains committed tickets, capture restores selected prices and cold continuation matches",()=>{
    const cfg:PlantFilterConfig={enemy:true},b=factoryPlantFilterBattle(cfg);let cold:typeof b|undefined;
    try{
        b.step(3);expect(b.read().enemyQuotes.SCOUT).toBe(100);b.purchase("SCOUT");b.step(3);const saved=b.read();
        expect(saved.queues.flat()[0].price).toBe(100);expect(saved.queues.flat()[0].spent).toBeGreaterThan(0);
        const r=new Replay();r.unserialize(b.snapshot());cold=factoryPlantFilterBattle(cfg,r);cold.step(saved.tick);expect(cold.read()).toEqual(saved);
        for(const x of [b,cold])x.sell();
        for(let i=0;i<60;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());if(!b.read(false).filters.length)break;}
        expect(b.read().quotes.SCOUT).toBe(200);expect(b.read().filters).toHaveLength(0);
        for(const x of [b,cold])x.purchase("SCOUT");
        for(const x of [b,cold])x.capture();
        for(let i=0;i<220;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());if(b.produced("SCOUT",2)&&b.read(false).filters.length===1)break;}
        const end=b.read();expect(end.quotes.SCOUT).toBe(100);expect(end.enemyQuotes.SCOUT).toBe(200);
        expect(end.items.map(x=>x.paid)).toEqual([100,200]);expect(end.credits).toBe(4750);expect(end.queues.flat()).toEqual([]);
    }finally{b.dispose();cold?.dispose();}
},30000);
test("actual building ticket retains paid value and normal human refund after filter sold",()=>{
    const b=factoryPlantFilterBattle();try{
        b.step(3);b.purchase("LAB");b.step();expect(b.read().queues.flat()[0].price).toBe(100);
        b.sell();b.wait(()=>b.read(false).filters.length===0);expect(b.read().quotes.LAB).toBe(200);
        b.place("LAB");b.wait(()=>b.produced("LAB"));b.step(50);expect(b.read().items[0].paid).toBe(100);
        expect(b.refund("LAB")).toBe(50);b.sell("LAB");b.wait(()=>!b.produced("LAB"));expect(b.read().credits).toBe(5000);
    }finally{b.dispose();}
},30000);

for(const [cfg,steel,organic] of [[{},100,100],[{npatch:true},100,200],[{stock:true},100,100],[{stock:true,npatch:true},100,200],[{deny:"STEEL"},200,100],[{deny:"STEEL",npatch:true},200,200]] as [PlantFilterConfig,number,number][])test("actual vehicle orders and paid organic exception: "+JSON.stringify(cfg),()=>{
    const b=factoryPlantFilterBattle(cfg);try{
        b.step(3);expect(b.tooltip("STEEL")).toBe("STEEL\n$"+steel);expect(b.tooltip("ORGAN")).toBe("ORGAN\n$"+organic);
        b.purchase("ORGAN");b.purchase("STEEL");b.step();expect(b.read().queues.flat().map(i=>i.price)).toEqual([organic,steel]);
        b.waitDelivered("ORGAN");b.move("ORGAN");b.wait(()=>b.read(false).items.find(i=>i.name==="ORGAN")?.cell.join(",")==="25,23");
        b.waitDelivered("STEEL");const end=b.read();expect(end.items.map(i=>[i.name,i.paid])).toEqual([["STEEL",steel],["ORGAN",organic]]);
        expect(end.credits).toBe(5000-steel-organic);expect(end.queues.flat()).toEqual([]);
        expect(b.refund("STEEL")).toBe(steel/2);expect(b.refund("ORGAN")).toBe(organic/2);
    }finally{b.dispose();}
},30000);
