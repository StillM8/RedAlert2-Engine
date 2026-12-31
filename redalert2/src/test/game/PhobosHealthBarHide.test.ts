import {expect,test} from "bun:test";
import * as THREE from "three";
import {pipLayerCases} from "@/test/helpers/NpatchLayeredPipCases";
(globalThis as any).window=globalThis;(globalThis as any).THREE=THREE;
const {layeredPipBattle}=await import("@/test/helpers/NpatchLayeredPips");
const cases=[
    {name:"selected hides bars",flag:true,selected:true,hide:true},
    {name:"explicit false shows bars",flag:false,selected:true,hide:false},
    {name:"omitted default shows bars",flag:undefined,selected:true,hide:false},
    {name:"stock ignores tag",flag:true,selected:false,hide:false},
] as const;
for(const c of cases)test("actual Phobos health bar "+c.name,()=>{
    const r=layeredPipBattle({...pipLayerCases[0],stock:true,phobosHealthProbe:c});
    const health=r.healthProbe!;
    expect(health.typed).toEqual([c.hide,c.hide]);
    expect(health.hovered.map(x=>x.health)).toEqual([!c.hide,!c.hide]);
    expect(health.selected.map(x=>x.health)).toEqual([!c.hide,!c.hide]);
    expect(health.selected.map(x=>x.box)).toEqual([!c.hide,true]);
    expect(health.rebuilt).toEqual([true,true]);
    expect(health.damaged.map(x=>x.health)).toEqual([!c.hide,!c.hide]);
    expect(health.damaged.map(x=>x.box)).toEqual([!c.hide,true]);
    expect(health.hp).toEqual([75,250]);
    expect(health.deselected.map(x=>x.health)).toEqual([false,false]);
    expect(health.rehovered.map(x=>x.health)).toEqual([!c.hide,!c.hide]);
    // Separate cargo/garrison pips remained visible after real entry orders.
    expect(r.phases.find(x=>x.label==="both-cargo")?.visual?.cargo.visible).toBe(true);
    expect(r.phases.find(x=>x.label==="both-garrison")?.visual?.garrison.visible).toBe(true);
    expect(r.phases.find(x=>x.label==="both-cargo")?.logical.cargo.length).toBe(2);
    expect(r.phases.find(x=>x.label==="both-garrison")?.logical.garrison.length).toBe(2);
},30000);
