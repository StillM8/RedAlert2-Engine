import {expect,test} from "bun:test";
import * as THREE from "three";
import {shipRepairDamageCases} from "@/test/helpers/NpatchShipRepairDamageCases";
import {verifyShipRepairDamage} from "@/test/helpers/NpatchShipRepairDamageAssertions";
(globalThis as any).window=globalThis;(globalThis as any).THREE=THREE;
const {shipRepairDamageBattle}=await import("@/test/helpers/NpatchShipRepairDamage");
const eq=(a:unknown,b:unknown)=>expect(a).toEqual(b);
for(const c of shipRepairDamageCases)test("actual docked naval service preserves ordinary eligible damage "+c.name,()=>{
    const a=shipRepairDamageBattle(c),b=shipRepairDamageBattle(c);
    verifyShipRepairDamage(c,a,eq);eq(a,b);
    if(process.env.RA2_SHIP_REPAIR_TRACE==="yes")console.log("B08",c.name,JSON.stringify(a));
});
