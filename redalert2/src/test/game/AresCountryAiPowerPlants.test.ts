import {test,expect} from "bun:test";
import {runCountryPower,countryPowerCases,countryPowerPlanCases} from "../helpers/AresCountryAiPowerPlants";

for(const [name,probe,want] of countryPowerCases)test("actual paid country power choice "+name,()=>{
 const r=runCountryPower(probe);console.log("COUNTRY POWER "+name+" "+JSON.stringify(r));
 expect(r.initial.ai).toBe(true);expect(r.initial.country).toBe("Ochre");
 expect(r.initial.power).toEqual({total:0,drain:300,low:true});expect(r.initial.available).toContain("MODGEN");
 expect(r.initial.available).not.toContain("LOCKEDGEN");expect(r.initial.available).not.toContain("FOREIGNGEN");
 const count=want===null?0:3;
 expect(r.placements.map(p=>p.name)).toEqual(want===null?[]:[want,want,want]);expect(r.bank).toBe(2000-100*count);
 expect(r.power).toEqual({total:200*count,drain:300,low:count===0});expect(r.queue).toBe(0);
 expect(r.orders.filter(c=>c.includes("Add to queue "))).toHaveLength(count);
 expect(r.orders.filter(c=>c.includes("Place building "))).toHaveLength(count);
 expect(r.orders.some(c=>c.includes("Cancel"))).toBe(false);
 if(want!==null)expect(r.placements.map(p=>[p.tick,p.x,p.y,p.bank,p.power])).toEqual([[67,21,23,1900,200],[127,24,20,1800,400],[196,24,26,1700,600]]);
 if(name==="human-manual"){
  expect(r.human?.available).toContain("NAPOWR");expect(r.human?.before).toBe(2000);expect(r.human?.after).toBe(1900);
  expect(r.human?.name).toBe("NAPOWR");expect(r.human?.owner).toBe("Blue");expect(r.human?.at).toEqual([20,15]);
  expect(r.human?.power).toBe(200);expect(r.human?.drain).toBe(300);expect(r.human?.queue).toBe(0);
 }
},30000);
for(const [name,probe,stockCount] of countryPowerPlanCases)test("independent AI plan still pays for nonlisted generator "+name,()=>{
 const r=runCountryPower(probe);console.log("COUNTRY PLAN "+name+" "+JSON.stringify(r));
 expect(r.placements.filter(p=>p.name==="NAPOWR")).toHaveLength(stockCount);
 expect(r.placements[0]?.name).toBe("MODGEN");expect(r.power.low).toBe(false);
 expect(r.placements.every(p=>p.name==="MODGEN"||p.name==="NAPOWR")).toBe(true);
 expect(r.bank).toBe(2000-r.placements.length*100);expect(r.power.total).toBe(r.placements.length*200);expect(r.queue).toBe(0);
},30000);
test("actual eligible multi-plant choice preserves deterministic existing option-order, not native random",()=>{
 const first=runCountryPower({list:"MODGEN,NAPOWR"}),second=runCountryPower({list:"NAPOWR,MODGEN"});
 console.log("COUNTRY MULTI "+JSON.stringify(first));
 expect(second).toEqual(first);expect(first.placements).toHaveLength(3);expect(first.bank).toBe(1700);expect(first.power.total).toBe(600);
 expect(first.placements.every(p=>p.name==="MODGEN"||p.name==="NAPOWR")).toBe(true);
},30000);
