import {test,expect} from "bun:test";
import {EngineType} from "@/engine/EngineType";
import {playPaidNavalRepair,replayPaidNavalRepair,type RepairCase} from "../helpers/YrPaidNavalRepairStep";
const cases:readonly [string,RepairCase,number,number,number,number][]=[
 ["selected ordinary fully funded",{},8,6,12,600],
 ["unmounted",{profile:null},6,8,16,600],
 ["RA2",{profile:{id:"ra2",engine:EngineType.RedAlert2,activeEngine:EngineType.RedAlert2}},6,8,16,600],
 ["named mod",{profile:{id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge,activeMod:"mental-omega"}},6,8,16,600],
 ["Phobos",{phobos:"0.4.0.2"},6,8,16,600],
 ["NPatch",{npatch:"extended-169"},6,8,16,600],
 ["underfunded",{bank:1},3,1,1,555],
 ["near-full",{damage:4},4,1,2,600],
 ["different native fee quote",{cost:1040,percent:"37%"},7,7,35,600],
 ["older exact-fee underfunded hold",{cost:1500,percent:"25%",bank:4},0,0,0,552],
 ["discounted",{discount:true},6,8,8,600],
 ["already full step",{cost:1500,percent:"25%"},8,6,30,600],
 ["organic",{organic:true},6,8,16,600],
];
for(const [name,c,first,count,fee,hp] of cases)test(name+" actual paid naval dock repair and independent viewer",()=>{
 const r=playPaidNavalRepair(c);
 expect(r.births).toHaveLength(1);expect(r.births[0]).toMatchObject({id:r.paid.ship.id,paid:true,price:r.paid.ship.price,hp:600});
 expect(r.hits).toEqual([{tick:r.fires[0].tick,target:r.paid.ship.id,source:5,amount:c.damage??48,hp:600-(c.damage??48)}]);
 expect(r.wire).toBe(r.injured.tick);expect(r.docked.ship).toMatchObject({hp:r.injured.ship.hp,cell:r.docked.berth,dock:r.docked.depot,occupied:true,zone:2});
 expect(r.pulses).toHaveLength(count);expect(r.pulses.length?r.pulses[0].hp-r.injured.ship.hp:0).toBe(first);expect(r.paid.bank-r.final.bank).toBe(fee);
 expect(r.final.ship.hp).toBe(hp);expect(r.final.ship.dock).toBe(hp===600?null:r.docked.depot);
 for(const [i,p] of r.pulses.entries()){expect(p.tick).toBe(r.docked.tick+1+i*19);expect(p.dock).toBe(r.docked.depot);expect(p.occupied).toBe(true);}
 expect(replayPaidNavalRepair(c,r.serial)).toEqual(r.rows);
},30000);
