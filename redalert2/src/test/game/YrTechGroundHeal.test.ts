import {test,expect} from "bun:test";
import {EngineType} from "@/engine/EngineType";
import {playTechGroundHeal,replayTechGroundHeal,type TechHealCase} from "../helpers/YrTechGroundHeal";
const cases:readonly [string,TechHealCase,number,number,number][]=[
 ["selected capture and hostile loss",{},175,100,5],
 ["selected recapture transfer",{loss:"transfer",damage:100},163,128,9],
 ["selected final short cap",{damage:13},200,100,2],
 ["uncaptured",{leaveNeutral:true},140,100,0],
 ["unmounted",{profile:null},140,100,0],
 ["RA2",{profile:{id:"ra2",engine:EngineType.RedAlert2,activeEngine:EngineType.RedAlert2}},140,100,0],
 ["named mod",{profile:{id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge,activeMod:"mental-omega"}},140,100,0],
 ["Phobos",{phobos:"0.4.0.2"},140,100,0],
 ["NPatch",{npatch:"extended-169"},140,100,0],
 ["organic",{organic:true},140,100,0],
 ["personal self-heal",{personal:true},141,103,1],
 ["multiple grant providers",{multi:true},140,100,0],
 ["initially owned provider",{initialOwned:true},140,100,0],
 ["no grant",{grant:0},140,100,0],
 ["non-unit grant count",{grant:2},140,100,0],
 ["fractional cadence",{frames:"7.5"},140,100,0],
 ["zero amount",{amount:"0"},140,100,0],
];
for(const [label,c,hp,foreign,count] of cases)test(label+" actual paid ground vehicle, captured workshop and independent viewer",()=>{
 const r=playTechGroundHeal(c);
 expect(r.births).toHaveLength(1);expect(r.births[0]).toMatchObject({id:r.bought.tank.id,hp:200,paid:true,price:400});
 expect(r.hits[0]).toMatchObject({target:r.bought.tank.id,amount:c.damage??60,hp:200-(c.damage??60)});
 expect(r.bought.bank).toEqual([600,1000]);expect(r.final.bank).toEqual([600,1000]);
 if(!c.initialOwned&&!c.leaveNeutral){expect(r.captureWire).toBe(r.beforeCapture.tick);expect(r.captures[0]).toMatchObject({old:"@@NEUTRAL@@",owner:"Blue",id:r.bought.provider.id});
  expect(r.afterCapture.provider).toMatchObject({origin:2,country:"Civilian",ready:1});expect(r.afterCapture.engineers[0]).toBe(false);}
 if(c.loss==="transfer"){expect(r.captures).toHaveLength(2);expect(r.captures[1]).toMatchObject({old:"Blue",owner:"Amber",id:r.bought.provider.id});expect(r.loss.engineers[1]).toBe(false);}
 else if(!c.leaveNeutral){expect(r.losses).toHaveLength(1);expect(r.loss.provider).toMatchObject({destroyed:true,spawned:false,hp:0});}
 expect(r.final.tank.hp).toBe(hp);expect(r.final.foreign.hp).toBe(foreign);expect(r.final.infantry).toBe(100);expect(r.final.aircraft).toBe(c.npatch==="extended-169"?135:100);
 expect(r.heals).toHaveLength(count);
 if(label.startsWith("selected")){
  expect(r.beforeCapture.tank.hp).toBe(r.injured.tank.hp);
  expect(r.heals.every(p=>(p.tick-1)%7===0&&p.tick>r.afterCapture.tick&&p.tick<=r.loss.tick&&p.provider==="Blue"&&p.providerAlive&&p.hp-p.from===Math.min(7,200-p.from))).toBe(true);
  expect(r.heals[0].tick).toBe(Math.ceil(r.afterCapture.tick/7)*7+1);
  expect(r.loss.tank.hp).toBe(r.final.tank.hp);
  expect(r.rows.filter(p=>p.tick<=r.loss.tick).every(p=>p.foreign.hp===100)).toBe(true);
 }
 expect(replayTechGroundHeal(c,r.serial)).toEqual(r.rows);
},30000);
