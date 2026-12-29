import {test,expect} from "bun:test";
import {nonprovocativeBattle,type NonprovocativeConfig} from "../helpers/PhobosNonprovocative";
import {parasiteRemovalBattle} from "../helpers/PhobosParasiteRemoval";
import {Replay} from "@/network/gamestate/Replay";
import {RadarEventType} from "@/game/rules/general/RadarRules";

const variants:[string,NonprovocativeConfig,boolean][]=[
    ["defender opts out",{flag:"yes"},true],
    ["defender explicit false",{flag:"no"},false],
    ["defender default",{},false],
    ["defender malformed",{flag:"invalid"},false],
    ["stock ignores Phobos",{flag:"yes",stock:true},false],
    ["NPatch-only ignores Phobos",{flag:"yes",stock:true,npatch:true},false],
    ["combined profile",{flag:"yes",npatch:true},true],
    ["building opts out",{kind:"building",flag:"yes"},true],
    ["building default",{kind:"building"},false],
    ["harvester opts out",{kind:"miner",flag:"yes"},true],
    ["harvester explicit false",{kind:"miner",flag:"no"},false],
    ["damaged threshold is retained",{flag:"yes",trigger:38},true],
    ["ordinary first damaged",{flag:"no",trigger:38},false],
    ["attacked by specific house opts out",{kind:"building",flag:"yes",trigger:44},true],
    ["ordinary attacked by specific house",{kind:"building",flag:"no",trigger:44},false],
    ["building first damaged retained",{kind:"building",flag:"yes",trigger:38},true],
];
for(const [name,cfg,silent] of variants)test("actual hostile player order: "+name,()=>{
    const b=nonprovocativeBattle(cfg);
    try{
        b.step(2);expect(b.read().hp).toEqual([500,500]);expect(b.read().observed).toBe(false);
        b.hit();b.until(()=>b.events.damage.length===1);b.step(35);
        const kind=cfg.kind??"defender",retaliation=kind==="defender"&&!silent;
        expect(b.read().hp).toEqual([retaliation?475:500,460]);
        expect(b.events.shots.map(s=>s.name)).toEqual(retaliation?["Strike","Response"]:["Strike"]);
        expect(b.events.damage.map(d=>d.amount)).toEqual([40]);
        expect(b.events.attacked).toHaveLength(silent?0:1);
        expect(b.read().observed).toBe(cfg.trigger===38||!silent);
        const alert=kind==="building"?RadarEventType.BaseUnderAttack:kind==="miner"?RadarEventType.HarvesterUnderAttack:null;
        expect(b.events.radar.map(e=>e.type)).toEqual(silent||alert===null?[]:[alert]);
    }finally{b.dispose();}
},30000);

test("disabled retaliation does not imply that actual attacked event disappears",()=>{
    const b=nonprovocativeBattle({flag:"no",retaliate:false});
    try{b.hit();b.until(()=>b.events.damage.length===1);b.step(35);
        expect(b.read().hp).toEqual([500,460]);expect(b.events.shots.map(x=>x.name)).toEqual(["Strike"]);
        expect(b.events.attacked).toHaveLength(1);expect(b.read().observed).toBe(true);
    }finally{b.dispose();}
});

test("a later ordinary shot still triggers response and the original armed attacked tag",()=>{
    const b=nonprovocativeBattle({flag:"yes",followup:true});
    try{b.hit();b.until(()=>b.events.damage.length===1);b.step(20);expect(b.read().hp).toEqual([500,460]);
        expect(b.read().observed).toBe(false);expect(b.events.attacked).toEqual([]);
        b.ordinaryHit();b.until(()=>b.events.damage.length===2);b.step(35);expect(b.read().hp).toEqual([500,420]);
        expect(b.read().ordinaryHP).toBe(475);expect(b.read().observed).toBe(true);
        expect(b.events.shots.map(x=>x.name)).toEqual(["Strike","OrdinaryStrike","Response"]);expect(b.events.attacked).toHaveLength(1);
    }finally{b.dispose();}
});
test("independent Ares Malicious suppression keeps ordinary attack event",()=>{
    const b=nonprovocativeBattle({flag:"no",kind:"miner",malicious:"no"});
    try{b.hit();b.until(()=>b.events.damage.length===1);b.step(2);expect(b.read().hp).toEqual([500,460]);
        expect(b.events.attacked).toHaveLength(1);expect(b.read().observed).toBe(true);expect(b.events.radar).toEqual([]);
    }finally{b.dispose();}
});
for(const kind of ["defender","building"] as const)for(const flag of ["yes","no"])test("strict live arcing hit then continuing response/events: "+kind+" "+flag,()=>{
    const cfg:NonprovocativeConfig={flag,kind,delay:true},b=nonprovocativeBattle(cfg);let cold:ReturnType<typeof nonprovocativeBattle>|undefined;
    try{
        b.hit();b.until(()=>b.read().inFlight.length===1);const first=b.read();
        expect(first.hp).toEqual([500,500]);expect(first.observed).toBe(false);
        const r=new Replay();r.unserialize(b.snapshot());cold=nonprovocativeBattle(cfg,r);cold.step(first.tick);expect(cold.read()).toEqual(first);
        for(let n=0;n<70;n++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().hp).toEqual([flag==="yes"||kind==="building"?500:475,460]);expect(b.read().observed).toBe(flag==="no");
        expect(b.events.attacked).toHaveLength(flag==="yes"?0:1);expect(cold.events.attacked).toEqual(b.events.attacked);
        expect(cold.events.damage).toEqual(b.events.damage);
        expect(cold.events.radar).toEqual(b.events.radar);
        expect(b.events.radar.map(e=>e.type)).toEqual(kind==="building"&&flag==="no"?[RadarEventType.BaseUnderAttack]:[]);
    }finally{b.dispose();cold?.dispose();}
},30000);

for(const sonicFlag of ["yes","no"])test("actual sonic damage still invokes local hit processing and frees an infested vehicle: "+sonicFlag,()=>{
    const b=parasiteRemovalBattle({sonicFlag,damage:10,remove:"no"});
    try{b.infect();for(let i=0;i<40&&!b.read().infested;i++)b.step();b.step(2);
        const before=b.read();expect(before.infested).toBe(true);expect(before.droneSpawned).toBe(false);
        expect(before.hostHP).toBe(492);
        b.clean();for(let i=0;i<50&&b.read().infested;i++)b.step();
        const after=b.read();expect(after.hostHP).toBe(482);expect(after.infested).toBe(false);
        expect(after.moveDisabled).toBe(false);expect(after.droneSpawned).toBe(true);expect(after.droned).toBe(false);
    }finally{b.dispose();}
});
