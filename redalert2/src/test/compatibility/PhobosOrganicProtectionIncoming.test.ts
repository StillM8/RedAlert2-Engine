import {test,expect} from "bun:test";
import {organicProtectionBattle,type OrganicProtectionConfig} from "../helpers/PhobosOrganicProtection";
import {Replay} from "@/network/gamestate/Replay";

type Effect="kill"|"ignore"|"invulnerable";
const matrix:[string,OrganicProtectionConfig,Effect,number|null,boolean][]=[
    ["IC default kills current organic HP",{partial:true},"kill",1,true],
    ["IC global ignore",{ironGlobal:"ignore"},"ignore",null,false],
    ["IC global invulnerable",{ironGlobal:"invulnerable"},"invulnerable",null,false],
    ["IC type invulnerable overrides kill",{ironGlobal:"kill",ironType:"invulnerable"},"invulnerable",null,false],
    ["IC type ignore overrides invulnerable",{ironGlobal:"invulnerable",ironType:"ignore"},"ignore",null,false],
    ["IC type kill overrides ignore",{ironGlobal:"ignore",ironType:"kill"},"kill",1,true],
    ["IC global kill warhead defaults to selected global",{ironKillGlobal:"GlobalKill",partial:true},"kill",2,true],
    ["IC type kill warhead takes precedence",{ironKillGlobal:"GlobalKill",ironKillType:"TypeKill",partial:true},"kill",3,true],
    ["IC organic vehicle protect",{target:"organicVehicle",ironGlobal:"invulnerable"},"invulnerable",null,false],
    ["IC organic vehicle ignore",{target:"organicVehicle",ironType:"ignore"},"ignore",null,false],
    ["IC organic vehicle default kill",{target:"organicVehicle",partial:true},"kill",null,true],
    ["IC kill disposition bypasses an actual named shield pool",{target:"organicVehicle",partial:true,shield:true},"kill",null,true],
    ["IC nonorganic early bypass",{target:"mechanical",ironGlobal:"kill",ironType:"ignore"},"invulnerable",null,false],
    ["IC stock ignores config",{stock:true,ironGlobal:"invulnerable"},"kill",1,false],
    ["IC NPatch-only ignores config",{stock:true,npatch:true,ironGlobal:"ignore"},"kill",1,false],
    ["IC combined selected profile",{npatch:true,ironGlobal:"invulnerable"},"invulnerable",null,false],
    ["FS default kills organic under unit-target filter",{kind:"force",partial:true},"kill",1,true],
    ["FS global invulnerable",{kind:"force",forceGlobal:"invulnerable",ironGlobal:"ignore"},"invulnerable",null,false],
    ["FS global ignore",{kind:"force",forceGlobal:"ignore",ironGlobal:"invulnerable"},"ignore",null,false],
    ["FS type invulnerable overrides kill",{kind:"force",forceGlobal:"kill",forceType:"invulnerable"},"invulnerable",null,false],
    ["FS type ignore overrides invulnerable",{kind:"force",forceGlobal:"invulnerable",forceType:"ignore"},"ignore",null,false],
    ["FS type kill overrides ignore and uses own global warhead",{kind:"force",forceGlobal:"ignore",forceType:"kill",forceKillGlobal:"GlobalKill",ironKillGlobal:"TypeKill"},"kill",2,true],
    ["FS type kill warhead takes precedence",{kind:"force",forceKillGlobal:"GlobalKill",forceKillType:"TypeKill",partial:true},"kill",3,true],
    ["FS organic vehicle ignore",{kind:"force",target:"organicVehicle",forceType:"ignore"},"ignore",null,false],
    ["FS organic vehicle default kill",{kind:"force",target:"organicVehicle",partial:true},"kill",null,true],
    ["FS organic vehicle protect",{kind:"force",target:"organicVehicle",forceType:"invulnerable"},"invulnerable",null,false],
    ["FS nonorganic bypass",{kind:"force",target:"mechanical",forceType:"kill"},"invulnerable",null,false],
    ["FS stock existing authored unit route unchanged",{kind:"force",stock:true,forceGlobal:"kill"},"invulnerable",null,false],
    ["FS building-only filter still excludes infantry",{kind:"force",buildingFilter:true,forceGlobal:"kill"},"ignore",null,false],
    ["FS owner filter still excludes enemy infantry",{kind:"force",enemy:true,forceGlobal:"kill"},"ignore",null,false],
    ["FS NPatch-only ignores Phobos organic kill",{kind:"force",stock:true,npatch:true,forceType:"kill"},"invulnerable",null,false],
    ["FS combined profile applies its own ignore",{kind:"force",npatch:true,forceType:"ignore",ironType:"kill"},"ignore",null,false],
    ["IC and FS type overrides are independent",{ironType:"ignore",forceType:"invulnerable"},"ignore",null,false],
    ["FS direct kill bypasses actual named shield pool",{kind:"force",target:"organicVehicle",partial:true,shield:true},"kill",null,true],
];
for(const [name,cfg,effect,death,bodyKill] of matrix)test("actual protection SW launch and affected unit disposition: "+name,()=>{
    const b=organicProtectionBattle(cfg);
    try{const before=b.read();expect(before.hp).toBe(cfg.partial?250:500);expect(before.active).toBe(false);expect(before.shield).toBe(cfg.shield?80:null);
        b.activate();b.step(2);const after=b.read();expect(b.events.launches).toHaveLength(1);
        if(effect==="kill"){
            expect(after.destroyed).toBe(true);expect(after.present).toBe(false);expect(after.hp).toBe(0);expect(after.active).toBe(false);
            expect(b.events.deaths).toHaveLength(1);expect(b.events.deaths[0].death).toBe(death);expect(b.events.deaths[0].source).toBe("Lead");
            expect(b.events.damage.map(x=>[x.amount,x.source])).toEqual(bodyKill?[[before.hp,"Lead"]]:[]);
        }else{
            expect(after.present).toBe(true);expect(after.destroyed).toBe(false);expect(after.hp).toBe(before.hp);
            expect(after.active).toBe(effect==="invulnerable");
            if(effect==="invulnerable")expect(after.protection.source).toBe(cfg.kind==="force"?"force-shield":"iron-curtain");
            expect(b.events.damage).toEqual([]);expect(b.events.deaths).toEqual([]);
            b.hit();b.until(()=>b.events.impacts.length===1);expect(b.events.shots).toHaveLength(1);
            expect(b.read().hp).toBe(effect==="invulnerable"?before.hp:before.hp-40);
        }
    }finally{b.dispose();}
},30000);

for(const kind of ["iron","force"] as const)test("strict actual protection timer and airborne body hit before expiry, then ordinary post-expiry hit: "+kind,()=>{
    const cfg:OrganicProtectionConfig={kind,ironType:"invulnerable",forceType:"invulnerable",delay:true,duration:90},b=organicProtectionBattle(cfg);
    let cold:ReturnType<typeof organicProtectionBattle>|undefined;
    try{b.activate();b.step(2);expect(b.read().active).toBe(true);b.hit();b.until(()=>b.read().inFlight.length===1);const first=b.read();
        expect(first.hp).toBe(500);expect(first.active).toBe(true);expect(first.protection.source).toBe(kind==="iron"?"iron-curtain":"force-shield");
        const r=new Replay();r.unserialize(b.snapshot());cold=organicProtectionBattle(cfg,r);cold.step(first.tick);expect(cold.read()).toEqual(first);
        for(let i=0;i<105;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().hp).toBe(500);expect(b.read().active).toBe(false);
        expect(cold.events.impacts.filter(x=>x>=first.tick)).toEqual(b.events.impacts.filter(x=>x>=first.tick));
        expect(b.events.impacts).toHaveLength(1);expect(b.events.damage).toEqual([]);
        b.hit();cold.hit();for(let i=0;i<70;i++){b.step();cold.step();expect(cold.read()).toEqual(b.read());}
        expect(b.read().hp).toBe(460);expect(b.events.impacts).toHaveLength(2);expect(cold.events.damage).toEqual(b.events.damage);
    }finally{b.dispose();cold?.dispose();}
},30000);
