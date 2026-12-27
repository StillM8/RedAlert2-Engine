import {expect,test} from "bun:test";
import {hiddenAreaBattle} from "../helpers/AresTunnelContainmentBattle";
import {OrderType} from "@/game/order/OrderType";
import {NotifyDestroy} from "@/game/gameobject/trait/interface/NotifyDestroy";
import {TransportTrait} from "@/game/gameobject/trait/TransportTrait";

for (const variant of ["single","simultaneous","stock simultaneous","forced","one held one approaching"] as const) test("destroyed conventional carrier releases queue without treating waiting units as held: "+variant,()=>{
    const b=hiddenAreaBattle({stock:variant==="stock simultaneous",twoRiders:variant==="simultaneous"||variant==="stock simultaneous"||variant==="one held one approaching"});
    try{
        const all=b.game.world.getAllObjects() as any[];
        const carrier=all.find(o=>o.name==="CARRIER"),riders=all.filter(o=>o.name==="RIDER");
        const order=(ids:number[])=>b.actions.orderUnits(ids,OrderType.EnterTransport,carrier.id);
        if(variant==="one held one approaching"){
            order([riders[0].id]);b.until(()=>carrier.transportTrait.units.includes(riders[0]));
            order([riders[1].id]);b.step(8);
        }else{order(riders.map(r=>r.id));b.step(8);}
        const waiting=riders.filter(r=>r.isSpawned),held=riders.filter(r=>!r.isSpawned);
        const before=carrier.transportTrait.captureState();
        expect(before.loadQueueUnitIds).toEqual(waiting.map(r=>r.id));
        expect(before.heldUnitIds).toEqual(held.map(r=>r.id));
        expect(waiting.length).toBeGreaterThan(0);
        const health=waiting.map(o=>o.healthTrait.getHitPoints());
        b.game.destroyObject(carrier,undefined,variant==="forced");
        expect(carrier.isDestroyed).toBe(true);
        // Release synchronously, even when there is no carrier left to tick.
        expect(carrier.transportTrait.captureState().loadQueueUnitIds).toEqual([]);
        b.step(160);
        expect(b.game.world.hasObjectId(carrier.id)).toBe(false);
        for (const [i,rider] of waiting.entries()){
            expect(rider.isSpawned).toBe(true);expect(rider.isDestroyed).toBe(false);
            expect(rider.healthTrait.getHitPoints()).toBe(health[i]);
            expect(rider.unitOrderTrait.isIdle()).toBe(true);
            expect(b.game.world.getAllObjects().filter(o=>o.id===rider.id)).toHaveLength(1);
            expect(rider.limboData).toBeUndefined();
            const previous=[rider.tile.rx,rider.tile.ry];
            b.actions.orderUnits([rider.id],OrderType.Move,21,26);
            b.step(70);
            expect([rider.tile.rx,rider.tile.ry]).not.toEqual(previous);
        }
        expect(carrier.transportTrait.captureState().heldUnitIds).toEqual([]);
        expect(carrier.transportTrait.captureState().loadQueueUnitIds).toEqual([]);
        console.log("released queue",variant,before.loadQueueUnitIds);
    }finally{b.dispose();}
},30000);

test("final destruction after prior passenger crash resolution still clears pending approach references",()=>{
    const carrier={id:1,rules:{passengers:2}} as any,trait=new TransportTrait(carrier);
    const waiting={id:99,isDestroyed:false,isCrashing:false} as any;
    trait.restoreState({version:1,heldUnitIds:[],loadQueueUnitIds:[99],crashPassengersResolved:true},{strict:true,resolveObjectById:id=>id===99?waiting:undefined});
    trait[NotifyDestroy.onDestroy](carrier,{destroyObject:()=>{throw Error("waiting unit must not be destroyed");}} as any);
    expect(trait.captureState()).toEqual({version:1,heldUnitIds:[],loadQueueUnitIds:[],crashPassengersResolved:true});
});
