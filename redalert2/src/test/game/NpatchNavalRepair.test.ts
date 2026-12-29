import {expect,test} from "bun:test";
import {runNavalRepair,startNavalRepair,type NavalRepairOptions} from "@/test/helpers/NpatchNavalRepair";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {OrderType} from "@/game/order/OrderType";

for(const cfg of [{},{explicit:true},{sub:true,explicit:true}] as NavalRepairOptions[])test("#169 B31 refuses repair for actual living naval vehicle "+JSON.stringify(cfg),()=>{
    const r=runNavalRepair(cfg);
    expect(r.before).toMatchObject({hp:50,credits:1000,zone:ZoneType.Water,available:1,dock:null,reserved:null,docked:false});
    expect(r.before.submerged).toBe(cfg.sub?true:null);
    expect(r.legal).toEqual({valid:false,allowed:false});expect(r.phases).toEqual([]);
    expect(r.after).toMatchObject({hp:50,credits:1000,zone:ZoneType.Water,dock:null,reserved:null,docked:false,occupied:false,available:1,tasks:[]});
    expect(r.after.tile).toEqual(r.before.tile);expect(r.after.position).toEqual(r.before.position);expect(r.events).toEqual([]);
});
for(const cfg of [{edition:"none"},{edition:"none",explicit:true},{edition:"none",sub:true,explicit:true},{organic:false},{organic:false,explicit:true},{land:true}] as NavalRepairOptions[])test("actual allowed paid service control "+JSON.stringify(cfg),()=>{
    const r=runNavalRepair(cfg);
    expect(r.before.submerged).toBe(cfg.sub?true:null);
    expect(r.legal).toEqual({valid:true,allowed:true});expect(r.before.hp).toBe(50);expect(r.before.credits).toBe(1000);
    const reservation=r.phases.find(s=>s.reserved===r.yard),arrival=r.phases.find(s=>s.dock===r.yard);
    expect(reservation).toBeDefined();expect(reservation!.docked).toBe(false);expect(reservation!.available).toBe(0);
    expect(arrival).toBeDefined();expect(arrival!.occupied).toBe(true);expect(arrival!.tile).toEqual(arrival!.berth);
    expect(r.phases.filter((s,i)=>s.hp!==(i?r.phases[i-1].hp:r.before.hp)).map(s=>[s.hp,s.credits])).toEqual([[60,996],[70,992],[80,988],[90,984],[100,980]]);
    expect(r.after.hp).toBe(100);expect(r.after.credits).toBe(980);expect(r.after.docked).toBe(false);expect(r.after.available).toBe(1);
    expect(r.events.map(e=>e.kind)).toEqual(["start","finish"]);
    console.log("allowed repair",JSON.stringify({cfg,arrived:arrival!.tick,paid:r.phases.filter(x=>x.hp>50).map(x=>[x.tick,x.hp,x.credits]),events:r.events}));
});
test("the same organic naval class can use an explicitly named nonrepair dock",()=>{
    const r=runNavalRepair({repair:false,explicit:true});
    expect(r.legal).toEqual({valid:true,allowed:true});expect(r.after).toMatchObject({hp:50,credits:1000,zone:ZoneType.Water,docked:true,dock:r.yard,occupied:true,available:0});
    expect(r.events).toEqual([]);
});
test("the refused explicit Dock does not become a movement order; a subsequent actual water Move works",()=>{
    const a=startNavalRepair({explicit:true});
    try{
        a.step(8);const before=a.read();a.issue();a.step(40);
        expect(a.read().tile).toEqual(before.tile);expect(a.read().tasks).toEqual([]);
        a.actions.orderUnits([a.vessel.id],OrderType.Move,21,24);
        for(let i=0;i<220&&a.read().tile.join(",")!=="21,24";i++)a.step();
        expect(a.read().tile).toEqual([21,24]);expect(a.read().hp).toBe(50);expect(a.read().credits).toBe(1000);
        expect(a.read().reserved).toBeNull();expect(a.read().dock).toBeNull();
    }finally{a.dispose();}
});
test("two fresh seeded rejected and accepted real naval service trajectories match exactly",()=>{
    for(const cfg of [{explicit:true},{organic:false,explicit:true}])expect(runNavalRepair(cfg)).toEqual(runNavalRepair(cfg));
});
