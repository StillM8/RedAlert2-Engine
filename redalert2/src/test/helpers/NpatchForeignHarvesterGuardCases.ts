import assert from "node:assert/strict";
import {ActionType} from "@/game/action/ActionType";
import {OrderType} from "@/game/order/OrderType";
import {PointerType} from "@/engine/type/PointerType";
import {HarvesterStatus} from "@/game/gameobject/trait/HarvesterTrait";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import type {GuardPhase,runForeignHarvesterGuard} from "./NpatchForeignHarvesterGuard";
export type GuardCase={stock:boolean;own:boolean;phase:GuardPhase};
export const guardCases:GuardCase[]=[];
for(const stock of [false,true])for(const own of [false,true])for(const phase of ["gather","return"] as const)
    guardCases.push({stock,own,phase});
export type GuardResult=ReturnType<typeof runForeignHarvesterGuard>;
export const guardRoutes=["key","wire","idle"] as const;
export function checkGuardCase(c:GuardCase,results:GuardResult[]):number{
    const [key,wire,idle]=results,collecting=c.phase==="gather",tick=collecting?35:58;
    const guardTicks=[tick,tick+3,tick+6];
    for(const r of results){
        assert.equal(r.stock,c.stock);assert.equal(r.own,c.own);assert.equal(r.phase,c.phase);
        const m=r.meta;
        assert.equal(m.owner,"Amber");assert.equal(m.refOwner,"Amber");assert.equal(m.local,c.own?"Amber":"Blue");
        assert.equal(m.owns,c.own);assert.equal(m.friendly,c.own);assert.equal(m.ordinary,true);
        assert.equal(m.zone,ZoneType.Ground);assert.equal(m.visible,true);
        assert.equal(m.pointer,PointerType.Select);assert.deepEqual(m.selected,[m.actor]);assert.deepEqual(m.hoverOrders,[]);
        assert.deepEqual(m.canonicalBefore,[]);
        assert.deepEqual(m.oreAt,[31,25]);assert.equal(r.start.cargo,0);assert.equal(r.start.ore,9);
        assert.deepEqual([r.start.amber,r.start.blue],[1000,1000]);
        assert.equal(r.before.tick,tick);assert.equal(r.before.cargo,collecting?1:2);
        assert.equal(r.before.ore,collecting?8:7);
        assert.equal(r.before.harvest.status,collecting?HarvesterStatus.Harvesting:HarvesterStatus.MovingToRefinery);
        assert.equal(r.before.task,collecting?"GatherOreTask":"ReturnOreTask");
        assert.equal(r.before.harvest.lastGatherExplicit,false);
        assert.deepEqual(r.commands.map(cmd=>cmd.pre.tick),guardTicks);
        assert.equal(r.trace.length,700);assert.equal(r.after.tick,tick+700);
        assert(r.trace.every(sample=>sample.blue===1000&&sample.hp===300));
        // Real gather, return, dock/unload and a debited overlay; compare the
        // complete captured gameplay and full engine hash every turn below.
        assert(r.trace.some(sample=>sample.harvest.status===HarvesterStatus.Harvesting));
        assert(r.trace.some(sample=>sample.harvest.status===HarvesterStatus.MovingToRefinery));
        assert(r.trace.some(sample=>sample.dock&&sample.reserved));
        assert(r.trace.some(sample=>sample.harvest.status===HarvesterStatus.Unloading||sample.harvest.status===HarvesterStatus.PreparingToUnload));
        const expectedPayments=c.own&&r.route!=="idle"?(collecting?[[211,1050,7],[531,1100,5]]:[[487,1050,7]]):[[232,1050,7],[552,1100,5]];
        assert.deepEqual(r.payments,expectedPayments.map(([tick,amber,ore])=>({tick,amber,blue:1000,cargo:0,dock:false,reserved:false,ore})));
        assert.equal(r.after.amber,expectedPayments.at(-1)![1]);
        assert(r.after.ore<r.start.ore);
        if(r.route==="idle"){
            assert.deepEqual(r.records,[]);assert(r.commands.every(cmd=>!cmd.pending.length&&!cmd.canonical.length));
            continue;
        }
        for(const [i,cmd] of r.commands.entries()){
            const select=r.route==="wire"||i===0;
            assert.deepEqual(cmd.pending.map((a:any)=>a.type),select?[ActionType.SelectUnits,ActionType.OrderUnits]:[ActionType.OrderUnits]);
            if(select)assert.deepEqual(cmd.pending[0],{type:ActionType.SelectUnits,print:`Select unit(s) [${m.actor}]`,bytes:[m.actor,0,0,0]});
            assert.deepEqual(cmd.pending.at(-1),{type:ActionType.OrderUnits,print:"Guard order ",bytes:[OrderType.Guard,0]});
            assert.deepEqual(cmd.canonical,c.own?[m.actor]:[]);
        }
        // RecordActions is entered by the shipping solo turn after assigning
        // canonical issuing player; these are real inputs, not direct task calls.
        assert.deepEqual(r.records,r.commands.flatMap(cmd=>cmd.pending.map((a:any)=>({...a,tick:cmd.pre.tick,who:m.local}))));
        assert.deepEqual(r.records.filter(a=>a.type===ActionType.OrderUnits).map(a=>a.tick),guardTicks);
    }
    assert.deepEqual(key.before,wire.before);assert.deepEqual(wire.before,idle.before);
    assert.deepEqual(key.trace,wire.trace);
    if(!c.own){
        assert.deepEqual(wire.trace,idle.trace);
        assert.deepEqual(wire.payments,idle.payments);assert.equal(wire.after.hash,idle.after.hash);
        assert(wire.trace.every(sample=>sample.harvest.lastGatherExplicit===false));
        return 1400;
    }
    assert.notDeepEqual(wire.trace,idle.trace);assert.notEqual(wire.after.hash,idle.after.hash);
    // Ordinary ownership-positive Guard is admitted, not globally rejected.
    // During gather it starts the genuine callback then explicit gather path;
    // during return its deferred restart changes the eventual payout schedule.
    assert(wire.trace.some(sample=>sample.harvest.lastGatherExplicit===true));
    if(collecting)assert.equal(wire.commands[0].post.task,"CallbackTask");
    return 700;
}
