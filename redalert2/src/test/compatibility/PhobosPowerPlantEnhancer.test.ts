import {test,expect} from "bun:test";
import { plantEnhancerBattle, type PlantConfig } from "../helpers/PhobosPowerPlantEnhancer";
import {Replay} from "@/network/gamestate/Replay";

const matrix:[string,PlantConfig,number,number][]=[
    ["named plant rounds before flat addition",{},180,101],
    ["two copies stack", {local:2},262,101],
    ["two types combine", {different:true},341,101],
    ["two copies plus different type", {local:2,different:true},500,101],
    ["each generator rounds and adds independently",{secondPlant:true},339,101],
    ["flat and multiplier apply to base health-scaled output",{damaged:true},105,101],
    ["multiple targets and duplicates",{targets:" PLANT,plant, other "},198,101],
    ["other house does not share", {local:0,enemy:true},122,159],
    ["stock ignores tags",{stock:true,enemy:true},122,101],
    ["NPatch alone", {stock:true,npatch:true},122,101],
    ["combined explicit profiles",{npatch:true},180,101],
    ["unresolved type ignored",{targets:"NOTREAL"},122,101],
    ["empty list",{targets:""},122,101],
    ["negative adjustment",{amount:"-10",factor:"0.5"},62,101],
    ["zero multiplier",{amount:"6",factor:"0"},27,101],
    ["malformed independent defaults",{factor:"2oops",amount:"oops"},122,101],
];
for(const [name,cfg,power,enemy] of matrix)test("housing and real training: "+name,()=>{
    const b=plantEnhancerBattle(cfg);try{
        b.step(3);const start=b.read();expect(start.power).toBe(power);expect(start.enemy).toBe(enemy);
        expect(start.drain).toBe(150);expect(start.low).toBe(power<150);b.train();b.step(30);
        const partial=b.read();expect(partial.infantry?.spent).toBe(power<150?34:69);
        b.wait(()=>b.read(false).workers.length===1);expect(b.read().credits).toBe(1500);expect(b.read().tick).toBe(power<150?436:220);
    }finally{b.dispose();}
},30000);
test("paid placement, sale, genuine engineer transfer, and a strict continuation with a paid queue",()=>{
    const cfg:PlantConfig={local:0,enemy:true},b=plantEnhancerBattle(cfg);let cold:typeof b|undefined;
    try{
        b.step(3);expect(b.read().power).toBe(122);expect(b.read().low).toBe(true);
        b.purchase();b.wait(()=>!!b.read(false).structure?.ready);expect(b.read().credits).toBe(1900);
        expect(b.read().power).toBe(122);b.place();b.wait(()=>b.read(false).power===180);
        b.train();b.step(20);const start=b.read();expect(start.amps).toHaveLength(1);expect(start.infantry!.spent).toBeGreaterThan(0);
        const r=new Replay();r.unserialize(b.snapshot());cold=plantEnhancerBattle(cfg,r);cold.step(start.tick);expect(cold.read()).toEqual(start);
        for(const x of [b,cold])x.sell();
        let sawDrop=false;for(let i=0;i<90;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());
            if(b.read().low&&b.read().amps.length===0){sawDrop=true;break;}}expect(sawDrop).toBe(true);expect(b.read().power).toBe(122);
        for(const x of [b,cold])x.capture();
        let sawTransfer=false;for(let i=0;i<110;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());
            if(b.read().power===180&&b.read().enemy===101){sawTransfer=true;break;}}expect(sawTransfer).toBe(true);
        while(!b.read().workers.length&&b.game.currentTick<1000){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().workers).toHaveLength(1);expect(b.read().credits).toBe(1450);expect(b.read().amps).toHaveLength(1);
        expect(b.ownershipEvents).toEqual([{what:"appear",power:180,enemy:159},{what:"leave",power:122,enemy:159},{what:"capture",power:180,enemy:101}]);
        expect(cold.ownershipEvents.filter(e=>e.what!=="appear")).toEqual(b.ownershipEvents.slice(1));
    }finally{b.dispose();cold?.dispose();}
},30000);

for(const type of ["AMPLIFIER","PLANT","OTHER"])test("actual destruction recomputes budget: "+type,()=>{
    const b=plantEnhancerBattle({demolition:true});try{
        b.step(3);expect(b.read().power).toBe(180);b.train();b.step(20);
        b.demolish(type);const expected=type==="AMPLIFIER"?122:type==="PLANT"?21:159;
        b.wait(()=>b.read(false).power===expected);expect(b.read().low).toBe(expected<150);
        if(type==="AMPLIFIER")expect(b.read().amps).toHaveLength(0);
        b.wait(()=>b.read(false).workers.length===1);expect(b.read().credits).toBe(1500);expect(b.read().enemy).toBe(101);
    }finally{b.dispose();}
},30000);
