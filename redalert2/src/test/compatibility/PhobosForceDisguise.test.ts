import {test,expect} from "bun:test";
import {forceDisguiseBattle,type ForceDisguiseConfig} from "../helpers/PhobosForceDisguise";
import {Replay} from "@/network/gamestate/Replay";

const matrix:[string,ForceDisguiseConfig,"Main"|"Alternate"|null,number][]=[
    ["forced secondary",{slot:"1"},"Alternate",460],
    ["signed integer secondary",{slot:"+1"},"Alternate",460],
    ["forced primary",{slot:"0"},"Main",490],
    ["unset",{},"Main",490],
    ["disabled",{slot:"-1"},"Main",490],
    ["malformed",{slot:"invalid"},"Main",490],
    ["stock ignores slot",{slot:"1",stock:true},"Main",490],
    ["NPatch-only ignores slot",{slot:"1",stock:true,npatch:true},"Main",490],
    ["combined selected profile",{slot:"1",npatch:true},"Alternate",460],
    ["undisguised target retains ordinary selection",{slot:"1",plain:true},"Main",490],
    ["forced secondary fails its armor eligibility without fallback",{slot:"1",blocked:true},null,500],
    ["ordinary primary remains available when alternate armor forbids",{slot:"-1",blocked:true},"Main",490],
    ["forced primary fails its armor eligibility without fallback",{slot:"0",blockedPrimary:true},null,500],
    ["disabled override allows ordinary fallback",{slot:"-1",blockedPrimary:true},"Alternate",460],
];
for(const [name,cfg,weapon,hp] of matrix)test("actual player target order: "+name,()=>{
    const b=forceDisguiseBattle(cfg);
    try{b.step(2);const before=b.read();expect(before.hp).toBe(500);expect(before.disguise).toBe(!cfg.plain);
        expect(before.detected).toBe(!cfg.plain);expect(before.appearance).toBe(cfg.plain?null:"FACE");
        b.hit();b.step(60);expect(b.read().hp).toBe(hp);
        expect(b.events.shots.map(s=>s.name)).toEqual(weapon?[weapon]:[]);
        expect(b.events.damage.map(x=>x.amount)).toEqual(weapon?[500-hp]:[]);
        expect(b.read().disguise).toBe(weapon?false:!cfg.plain);
    }finally{b.dispose();}
},30000);

test("actual zero damage RemoveDisguise order clears logical disguise then ordinary primary is selected",()=>{
    const b=forceDisguiseBattle({slot:"1"});try{
        b.step(2);expect(b.read().disguise).toBe(true);b.remove();b.until(()=>!b.read().disguise);
        expect(b.read().hp).toBe(500);expect(b.events.shots.map(x=>x.name)).toEqual(["RemoveLook"]);expect(b.events.impacts).toEqual(["RemoveWH"]);
        b.hit();b.step(60);expect(b.read().hp).toBe(490);expect(b.events.shots.map(x=>x.name)).toEqual(["RemoveLook","Main"]);
    }finally{b.dispose();}
});
test("actual forced alternate damage reveals disguise; later ordinary order fires primary again",()=>{
    const b=forceDisguiseBattle({slot:"1"});try{
        b.step(2);expect(b.read().disguise).toBe(true);b.hit();b.step(60);
        expect(b.read().hp).toBe(460);expect(b.read().disguise).toBe(false);
        b.hit();b.step(60);expect(b.read().hp).toBe(450);expect(b.events.shots.map(x=>x.name)).toEqual(["Alternate","Main"]);
    }finally{b.dispose();}
});
test("strict save actual forced alternate shot already airborne preserves chosen weapon and impact",()=>{
    const cfg={slot:"1",delay:true},b=forceDisguiseBattle(cfg);let cold:ReturnType<typeof forceDisguiseBattle>|undefined;
    try{b.step(2);b.hit();b.until(()=>b.read().projectiles.length===1);const first=b.read();
        expect(first.disguise).toBe(true);expect(first.hp).toBe(500);
        expect(first.projectiles.map(x=>x.name)).toEqual(["ShotB"]);expect(b.events.shots.map(x=>x.name)).toEqual(["Alternate"]);
        const r=new Replay();r.unserialize(b.snapshot());cold=forceDisguiseBattle(cfg,r);cold.step(first.tick);expect(cold.read()).toEqual(first);
        for(let i=0;i<70;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().hp).toBe(460);expect(b.read().disguise).toBe(false);
        expect(cold.events.damage).toEqual(b.events.damage);expect(cold.events.impacts).toEqual(b.events.impacts);
        b.hit();cold.hit();for(let i=0;i<55;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().hp).toBe(450);expect(cold.events.shots.filter(x=>x.tick>=first.tick).map(x=>x.name)).toEqual(["Main"]);
    }finally{b.dispose();cold?.dispose();}
},30000);
