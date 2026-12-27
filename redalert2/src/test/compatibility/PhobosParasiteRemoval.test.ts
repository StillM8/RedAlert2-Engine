import {expect,test} from "bun:test";
import {parasiteRemovalBattle} from "@/test/helpers/PhobosParasiteRemoval";
for(const [name,cfg,want] of [
    ["positive explicit removal",{remove:"yes",damage:10},false],
    ["zero explicit removal",{remove:"yes",damage:0},false],
    ["healing explicit retention",{remove:"no",damage:-20},true],
    ["ordinary negative default",{damage:-20},false],
    ["positive default",{damage:10},true],
    ["positive explicit retention",{damage:10,remove:"no"},true],
    ["stock ignores positive removal",{stock:true,damage:10,remove:"yes"},true],
    ["stock ignores negative retention",{stock:true,damage:-20,remove:"no"},false],
    ["direct area positive removal",{area:true,damage:10,remove:"yes"},false],
    ["negative before zero body verses",{area:true,damage:-20,verses:0},false],
    ["positive becoming healing before verses",{area:true,damage:20,verses:-100},true],
    ["explicit retention area repair",{area:true,damage:-20,remove:"no"},true],
    ["negative becoming positive before verses",{area:true,damage:-20,verses:-100},false],
    ["owner not affected by positive cleanse",{area:true,damage:10,remove:"yes",noOwner:true},true],
    ["malformed mask retains default negative gate",{area:true,damage:-20,remove:"invalid"},false],
    ["malformed mask retains default positive gate",{area:true,damage:20,remove:"invalid"},true],
] as const)test("actual parasite infestation and care order: "+name,()=>{
    const b=parasiteRemovalBattle(cfg);try{
        b.infect();for(let i=0;i<40&&!b.host.parasiteableTrait.getParasite();i++)b.step();
        b.step(2);const before=b.read();
        expect(before.parasiteId).toBe(b.drone.id);expect(before.infested).toBe(true);expect(before.droneSpawned).toBe(false);
        expect(before.paralyzed).toBe(true);expect(before.moveDisabled).toBe(true);expect(before.hostHP).toBeLessThan(500);
        b.clean();for(let i=0;i<50&&b.events.impacts===0;i++)b.step();
        const after=b.read();expect(b.events.impacts).toBe(1);expect(after.infested).toBe(want);expect(after.moveDisabled).toBe(want);
        expect(after.droned).toBe(!want);expect(after.droneOwned).toBe(want);expect(b.events.killed).toBe(want?0:1);
    }finally{b.dispose();}
});
import {Replay} from "@/network/gamestate/Replay";
test("a host can resume ordinary drive movement only after explicit cleansing",()=>{
    for(const remove of ["yes","no"]){
        const b=parasiteRemovalBattle({remove,damage:10});
        try{b.infect();for(let i=0;i<40&&!b.read().infested;i++)b.step();b.step(3);
            expect(b.read().moveDisabled).toBe(true);b.clean();
            for(let i=0;i<60&&!b.events.impacts;i++)b.step();
            b.move();for(let i=0;i<150&&b.read().hostTile.join(",")!=="24,24";i++)b.step();
            expect(b.read().hostTile).toEqual(remove==="yes"?[24,24]:[22,22]);
            expect(b.events.killed).toBe(remove==="yes"?1:0);}
        finally{b.dispose();}
    }
});
test("repair HP changes do not trigger a second removal when the raw sign is intentionally retained",()=>{
    const b=parasiteRemovalBattle({remove:"no",damage:-20});
    try{b.infect();for(let i=0;i<40&&!b.host.parasiteableTrait.getParasite();i++)b.step();b.step(2);
        const before=b.read();expect(before.hostHP).toBe(492);b.clean();
        for(let i=0;i<30&&!b.events.impacts;i++)b.step();
        const healed=b.read();expect(healed.hostHP).toBe(500);expect(healed.parasiteId).toBe(b.drone.id);
        expect(healed.parasiteState.damageTickCooldown).toBeLessThan(before.parasiteState.damageTickCooldown as number);
        b.step(135);expect(b.read().hostHP).toBeLessThan(500);expect(b.read().infested).toBe(true);expect(b.events.killed).toBe(0);
    }finally{b.dispose();}
});
for(const remove of ["yes","no"])test("strict midflight cleanse checkpoint with existing hidden parasite, "+remove,()=>{
    const cfg={remove,damage:-20,delay:true},b=parasiteRemovalBattle(cfg);let cold:ReturnType<typeof parasiteRemovalBattle>|undefined;
    try{
        b.infect();for(let i=0;i<40&&!b.host.parasiteableTrait.getParasite();i++)b.step();b.step(2);
        b.clean();for(let i=0;i<20&&!b.read().shots;i++)b.step();const first=b.read();
        expect(first.shots).toBe(1);expect(first.infested).toBe(true);expect(first.droneSpawned).toBe(false);
        const r=new Replay();r.unserialize(b.snapshot());cold=parasiteRemovalBattle(cfg,r);cold.step(first.tick);
        expect(cold.read()).toEqual(first);
        for(let i=0;i<145;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().infested).toBe(remove==="no");expect(b.read().droned).toBe(remove==="yes");
        expect(b.events.killed).toBe(remove==="yes"?1:0);
    }finally{b.dispose();cold?.dispose();}
},30000);
test("strict resume after actual cleansing restores the absent parasite then allows host movement",()=>{
    const cfg={remove:"yes",damage:0},b=parasiteRemovalBattle(cfg);let cold:ReturnType<typeof parasiteRemovalBattle>|undefined;
    try{b.infect();for(let i=0;i<40&&!b.host.parasiteableTrait.getParasite();i++)b.step();b.step(2);
        b.clean();for(let i=0;i<40&&!b.events.impacts;i++)b.step();const first=b.read();
        expect(first.droned).toBe(true);expect(first.infested).toBe(false);expect(first.moveDisabled).toBe(false);
        const r=new Replay();r.unserialize(b.snapshot());cold=parasiteRemovalBattle(cfg,r);cold.step(first.tick);
        expect(cold.read()).toEqual(first);b.move();cold.move();
        for(let i=0;i<65;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().hostTile).toEqual([24,24]);
    }finally{b.dispose();cold?.dispose();}
},30000);
