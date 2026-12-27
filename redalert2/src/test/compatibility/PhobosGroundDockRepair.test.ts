import {test,expect} from "bun:test";
import {groundDockRepairBattle,type DockRepairConfig} from "../helpers/PhobosGroundDockRepair";

const cases:[name:string,cfg:DockRepairConfig,step:number,fee:number,period:number,blocked?:boolean][]=[
    ["selected uses list price and authored pulse",{},25,12,10],
    ["selected full purchase cost still same repair price",{discount:false},25,12,10],
    ["combined NPatch selected conventional vehicle",{npatch:true},25,12,10],
    ["stock ignores overrides",{stock:true},10,2,19],
    ["NPatch alone ignores overrides",{stock:true,npatch:true},10,2,19],
    ["selected without authored options keeps ordinary dock",{authored:false},10,2,19],
    ["stock no options unchanged",{authored:false,stock:true},10,2,19],
    ["second unconfigured dock in same map is ordinary",{secondary:true},10,2,19],
    ["explicit no cost after paid purchase exhausts wallet",{useCost:"no",credits:120},25,0,10],
    ["only explicit no-cost flag falls back to global cadence",{depotTags:"Units.UseRepairCost=no",credits:120},10,0,19],
    ["stock no cost ignored",{useCost:"no",credits:120,stock:true},0,0,0,true],
    ["fee enabled with exhausted wallet",{credits:120},0,0,0,true],
    ["fee enabled with sub-fee wallet",{credits:125},0,0,0,true],
    ["zero percent costs minimum 1",{percent:"0"},25,1,10],
    ["tiny fraction costs minimum 1",{percent:"0.00001"},25,1,10],
    ["percent notation",{percent:"60%"},25,12,10],
    ["larger final short pulse remains whole step fee",{step:"30",percent:"0.5",rate:"0.02"},30,12,19],
    ["different independent timer and fraction",{step:"20",percent:"0.25",rate:"0.03"},20,4,28],
    ["step-only falls back to global rate and fraction",{depotTags:"Units.RepairStep=25"},25,10,19],
    ["invalid step uses global step but retains valid overrides",{step:"-5"},10,4,10],
    ["all malformed inputs preserve ordinary behavior",{step:"-5",percent:"bad",rate:"bad",useCost:"maybe"},10,2,19],
];
for(const [name,cfg,step,fee,period,blocked] of cases)test("actual paid vehicle repair and release: "+name,()=>{
    const b=groundDockRepairBattle(cfg);try{
        b.step(3);const start=b.read();b.buy();const paid=b.read();expect(paid.price).toBe(cfg.discount===false?240:120);
        expect(start.credits-paid.credits).toBe(paid.price!);expect(paid.health).toBe(300);
        b.damage();const damaged=b.read();expect(damaged.health).toBe(200);expect(damaged.credits).toBe(paid.credits);
        b.dock();const docked=b.read();expect(docked.cell).toEqual(docked.dock);expect(docked.docked).toBe(true);expect(docked.health).toBe(200);
        const trace=b.trace(260),changes=trace.filter((row,i)=>row.health!>(i?trace[i-1].health!:docked.health!));
        const end=trace.at(-1)!;
        if(blocked){
            expect(changes).toEqual([]);expect(end.health).toBe(200);expect(end.credits).toBe(paid.credits);expect(end.docked).toBe(true);
        }else{
            const count=Math.ceil(100/step);
            expect(changes.map(r=>r.health)).toEqual(Array.from({length:count},(_,i)=>Math.min(300,200+step*(i+1))));
            expect(changes.map(r=>r.credits)).toEqual(Array.from({length:count},(_,i)=>paid.credits-fee*(i+1)));
            expect(changes.map(r=>r.tick-docked.tick)).toEqual(Array.from({length:count},(_,i)=>1+period*i));
            expect(changes.every(r=>r.docked&&r.cell?.join()===r.dock.join())).toBe(true);
            expect(end.health).toBe(300);expect(end.credits).toBe(paid.credits-fee*count);expect(end.docked).toBe(false);expect(end.cell).not.toEqual(end.dock);
        }
    }finally{b.dispose();}
},30000);
