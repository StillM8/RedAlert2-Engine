import {test,expect} from "bun:test";
import {decloakDamageBattle,type DecloakDamageConfig} from "../helpers/PhobosDecloakDamage";
import {Replay} from "@/network/gamestate/Replay";

const matrix:[string,DecloakDamageConfig,boolean,number,number|null][]=[
    ["explicit false",{flag:"no"},true,460,null],
    ["explicit true",{flag:"yes"},false,460,null],
    ["default",{},false,460,null],
    ["malformed defaults true",{flag:"invalid"},false,460,null],
    ["stock ignores false",{flag:"no",stock:true},false,460,null],
    ["NPatch-only ignores false",{flag:"no",stock:true,npatch:true},false,460,null],
    ["combined profile honors false",{flag:"no",npatch:true},true,460,null],
    ["true with zero damage",{flag:"yes",damage:0},true,500,null],
    ["false with zero damage",{flag:"no",damage:0},true,500,null],
    ["true with zero armor Verses",{flag:"yes",verses:0},true,500,null],
    ["true with shield absorbs all",{flag:"yes",shield:true},true,500,40],
    ["false with shield absorbs all",{flag:"no",shield:true},true,500,40],
    ["silent firing remains independent",{flag:"no",silentFire:true},true,460,null],
    ["sonar visibility remains independent",{flag:"no",sonar:true},true,460,null],
];
for(const [name,cfg,cloak,hp,shield] of matrix)test("actual forced tile hit on naturally cloaked unit: "+name,()=>{
    const b=decloakDamageBattle(cfg);
    try{
        const before=b.ready();expect(before.tick).toBe(36);expect(before.cloak.active).toBe(true);expect(before.firingCloak.active).toBe(true);
        b.hit();b.until(()=>b.events.impacts.length===1);const after=b.read();
        expect(b.events.shots.map(x=>x.name)).toEqual(["Strike"]);expect(after.hp).toBe(hp);expect(after.shield).toBe(shield);
        expect(after.cloak.active).toBe(cloak);expect(after.cloak.cooldownTicks).toBe(cloak?0:36);
        expect(b.events.cloak.filter(x=>x.name==="HIDDEN").map(x=>x.active)).toEqual(cloak?[true]:[true,false]);
        expect(b.events.damage.map(x=>x.amount)).toEqual(hp===500?[]:[40]);
        expect(after.firingCloak.active).toBe(!!cfg.silentFire);expect(after.sonar).toBe(!!cfg.sonar);
        if(cfg.sonar){b.step(65);expect(b.read().sonar).toBe(false);expect(b.read().cloak.active).toBe(true);}
    }finally{b.dispose();}
},30000);

for(const flag of ["yes","no"])test("ordinary positive hit before initial natural cloak preserves or resets the existing timer: "+flag,()=>{
    const b=decloakDamageBattle({flag});
    try{b.step(8);const before=b.read();expect(before.cloak.active).toBe(false);expect(before.cloak.cooldownTicks).toBe(28);
        b.hit();b.until(()=>b.events.impacts.length===1);const after=b.read();expect(after.hp).toBe(460);
        expect(after.cloak.active).toBe(false);expect(after.cloak.cooldownTicks).toBe(flag==="yes"?36:36-after.tick);
        b.until(()=>b.read().cloak.active);expect(b.read().tick).toBe(flag==="yes"?after.tick+36:36);
    }finally{b.dispose();}
});
test("later ordinary attack actually decloaks a target preserved by prior non-decloaking hit",()=>{
    const b=decloakDamageBattle({flag:"no",followup:true});
    try{b.ready();b.hit();b.until(()=>b.events.impacts.length===1);expect(b.read().cloak.active).toBe(true);expect(b.read().hp).toBe(460);
        b.ordinaryHit();b.until(()=>b.events.impacts.length===2);const after=b.read();expect(after.hp).toBe(420);
        expect(after.cloak.active).toBe(false);expect(after.cloak.cooldownTicks).toBe(36);
        expect(b.events.shots.map(x=>x.name)).toEqual(["Strike","OrdinaryStrike"]);
        expect(b.events.cloak.filter(x=>x.name==="HIDDEN").map(x=>x.active)).toEqual([true,false]);
    }finally{b.dispose();}
});
test("real enemy sensor moves into range and still decloaks the preserved target, without new damage",()=>{
    const b=decloakDamageBattle({flag:"no",sensor:true});
    try{b.ready();b.hit();b.until(()=>b.events.impacts.length===1);expect(b.read().cloak.active).toBe(true);expect(b.read().hp).toBe(460);
        b.detect();b.until(()=>b.read().sensorPos?.join(",")==="23,24");const after=b.read();
        expect(after.hp).toBe(460);expect(after.cloak.active).toBe(false);expect(b.events.shots).toHaveLength(1);
        expect(b.events.cloak.filter(x=>x.name==="HIDDEN").map(x=>x.active)).toEqual([true,false]);
    }finally{b.dispose();}
});
for(const flag of ["yes","no"])test("strict airborne snapshot, actual hit and subsequent recloaking: "+flag,()=>{
    const cfg={flag,delay:true},b=decloakDamageBattle(cfg);let cold:ReturnType<typeof decloakDamageBattle>|undefined;
    try{b.ready();b.hit();b.until(()=>b.read().inFlight.length===1);const first=b.read();
        expect(first.cloak.active).toBe(true);expect(first.hp).toBe(500);expect(first.firingCloak.active).toBe(false);
        const r=new Replay();r.unserialize(b.snapshot());cold=decloakDamageBattle(cfg,r);cold.step(first.tick);expect(cold.read()).toEqual(first);
        let hit=false,recloaked=false;
        for(let i=0;i<95;i++){b.step();cold.step();const now=b.read();expect(cold.read()).toEqual(now);
            if(now.hp===460&&!hit){hit=true;expect(now.cloak.active).toBe(flag==="no");}
            if(hit&&now.cloak.active)recloaked=true;}
        expect(hit).toBe(true);expect(recloaked).toBe(true);expect(b.read().hp).toBe(460);expect(b.read().cloak.active).toBe(true);
        expect(cold.events.damage).toEqual(b.events.damage);expect(cold.events.impacts).toEqual(b.events.impacts);
        expect(cold.events.cloak.filter(x=>x.tick>=first.tick)).toEqual(b.events.cloak.filter(x=>x.tick>=first.tick));
        expect(b.events.cloak.filter(x=>x.name==="HIDDEN").map(x=>x.active)).toEqual(flag==="yes"?[true,false,true]:[true]);
    }finally{b.dispose();cold?.dispose();}
},30000);

for(const flag of ["yes","no"])test("actual standalone generic-warhead superweapon uses its own damage decloaking policy: "+flag,()=>{
    const b=decloakDamageBattle({flag,sw:true});
    try{b.ready();b.pulse();b.until(()=>b.events.damage.length===1);const after=b.read();
        expect(after.hp).toBe(460);expect(after.cloak.active).toBe(flag==="no");expect(after.cloak.cooldownTicks).toBe(flag==="yes"?36:0);
        expect(after.firingCloak.active).toBe(true);expect(b.events.shots).toEqual([]);
        expect(b.events.cloak.filter(e=>e.name==="HIDDEN").map(e=>e.active)).toEqual(flag==="yes"?[true,false]:[true]);
    }finally{b.dispose();}
},30000);
