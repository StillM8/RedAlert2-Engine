import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { startOpenTransportScenario } from "@/test/helpers/OpenTransportScenario";

// The vehicle fires the passenger's secondary. Target HP records real projectile
// damage (the authored warhead yields a tenth of its listed damage on this target).
const fixtures = [
    {title:"per-vehicle multiplier changes actual target damage independently",range:"",multiplier:"2.5",expectedRange:6,delta:10},
    {title:"transport overrides the global range and damage",range:"3",multiplier:"2.5",expectedRange:8,delta:10},
    {title:"explicit zero range bonus and half damage stay distinct from unset",range:"0",multiplier:"0.5",expectedRange:5,delta:2},
    {title:"passenger's own transport overrides do not change the carrier",range:"",multiplier:"",expectedRange:6,delta:6},
    {title:"invalid overrides fall back to global values",range:"nan",multiplier:"invalid",expectedRange:6,delta:6},
];
for(const f of fixtures)test(f.title,()=>{
    const rules=new IniFile(`[VAN]
OpenTopped.RangeBonus=${f.range}
OpenTopped.DamageMultiplier=${f.multiplier}
[RIDER]
OpenTopped.RangeBonus=18
OpenTopped.DamageMultiplier=18`);
    const g=startOpenTransportScenario("secondary-bonus", {overlay: rules});
    try {
        expect(g.read().range).toBe(8);
        g.board();const loaded=g.step(100);
        expect(loaded.passengers).toBe(1);
        expect(loaded.weapon).toBe("RiderSecondary");
        expect(loaded.range).toBe(f.expectedRange);
        g.attack();
        for(let i=0;i<110 && g.read().hp===loaded.hp;i++)g.step();
        expect(g.read().hp).toBe(loaded.hp-f.delta);
        g.evacuate(); const empty=g.step(100);
        expect(empty.passengers).toBe(0);
        expect(empty.weapon).toBe("OwnShot");
        expect(empty.range).toBe(8);
        g.attack();
        for(let i=0;i<110 && g.read().hp===empty.hp;i++)g.step();
        expect(g.read().hp).toBe(empty.hp-1);
    } finally { g.dispose(); }
},15000);
