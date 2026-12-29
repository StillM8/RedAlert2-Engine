import assert from "node:assert/strict";
import type { tunnelCases } from "./AresTunnelSkirmish";
type Mode=typeof tunnelCases[number];
const held=(u:any,name="route")=>{assert.equal(u.spawned,false);assert.equal(u.limbo,true);assert.equal(u.owned,true);assert.equal(u.destroyed,false);assert.equal(u.marker,name);};
const released=(u:any)=>{assert.equal(u.spawned,true);assert.equal(u.limbo,false);assert.equal(u.owned,true);assert.equal(u.destroyed,false);assert.equal(u.marker,null);};
const shared=(r:any,expected:string[])=>{assert.deepEqual(r.a,expected);assert.deepEqual(r.b,expected);};
export function assertTunnelSkirmish(mode:Mode,r:any){
    assert.deepEqual(r.initial.entrances,[true,true,true,true,false,false,true]);
    shared(r.initial,[]);assert.deepEqual(r.initial.roster.networks,[]);
    shared(r.first,["SCOUT"]);held(r.first.scout);
    assert.deepEqual(r.first.scout.tile,[26,25]);
    if(mode==="owner-refusal"){
        assert.equal(r.occupantRefused.unchanged,true);
        assert.equal(r.occupantRefused.owner,"Blue");
        shared(r.occupantRefused.after,["SCOUT"]);held(r.occupantRefused.after.scout);
        assert.equal(r.entranceRefused.unchanged,true);
        assert.equal(r.entranceRefused.owner,"Blue");
        shared(r.entranceRefused.after,["SCOUT"]);held(r.entranceRefused.after.scout);
        shared(r.exit,[]);released(r.exit.scout);assert.equal(r.stockTransferred,true);
    }else if(mode==="network"){
        shared(r.entranceLimit,["SCOUT"]);released(r.entranceLimit.truck);
        shared(r.maxSize,["SCOUT"]);released(r.maxSize.heavy);
        shared(r.second,["SCOUT","TRUCK"]);held(r.second.scout);held(r.second.truck);
        for(const phase of [r.full,r.unknown,r.invalid,r.zero,r.foreignDenied]){
            shared(phase,["SCOUT","TRUCK"]);released(phase.rider);
        }
        assert.deepEqual(r.zero.empty,[]);
        assert.deepEqual(r.other.other,["RIDER"]);held(r.other.rider,"otherroute");
        assert.deepEqual(r.foreign.foreign,["SCOUT"]);held(r.foreign.foreignScout);
        shared(r.exit,[]);released(r.exit.scout);released(r.exit.truck);
        assert.deepEqual(r.exit.scout.tile,[33,26]);assert.deepEqual(r.exit.truck.tile,[32,26]);
        assert.deepEqual(r.exit.other,["RIDER"]);assert.deepEqual(r.exit.foreign,["SCOUT"]);
        shared(r.reenterTruck,["TRUCK"]);held(r.reenterTruck.truck);
        shared(r.smallExit,[]);released(r.smallExit.truck);assert.deepEqual(r.smallExit.truck.tile,[27,26]);
        released(r.otherExit.rider);assert.deepEqual(r.otherExit.other,[]);
        released(r.foreignExit.foreignScout);assert.deepEqual(r.foreignExit.foreign,[]);
    }else if(mode==="blocked"){
        shared(r.blocked,["SCOUT"]);held(r.blocked.scout);
        shared(r.recovered,[]);released(r.recovered.scout);assert.deepEqual(r.recovered.scout.tile,[27,26]);
    }else if(mode==="blocked-sale"){
        shared(r.blocked,["SCOUT"]);held(r.blocked.scout);
        assert.equal(r.firstLoss.removed,true);shared(r.firstLoss.after,["SCOUT"]);held(r.firstLoss.after.scout);
        assert.equal(r.lastLoss.removed,true);shared(r.lastLoss.after,[]);
        assert.equal(r.lastLoss.after.scout.destroyed,true);assert.equal(r.lastLoss.after.scout.owned,false);
        assert.deepEqual(r.lastLoss.after.kills,[0,0,0]);assert.equal(r.lastLoss.after.blueCredits,1200);
    }else{
        shared(r.second,["SCOUT","TRUCK"]);held(r.second.scout);held(r.second.truck);
        if(mode==="destroy"||mode==="sell"){
            assert.equal(r.firstLoss.removed,true);
            shared(r.firstLoss.after,["SCOUT","TRUCK"]);held(r.firstLoss.after.scout);held(r.firstLoss.after.truck);
            assert.equal(r.lastLoss.removed,true);shared(r.lastLoss.after,[]);
            assert.deepEqual(r.lastLoss.after.other,["RIDER"]);held(r.lastLoss.after.rider,"otherroute");
            assert.deepEqual(r.lastLoss.after.foreign,["SCOUT"]);held(r.lastLoss.after.foreignScout);
            if(mode==="destroy"){
                assert.deepEqual(r.firstLoss.after.kills,[1,0,0]);
                assert.deepEqual(r.lastLoss.after.kills,[2,1,1]);
                for(const u of [r.lastLoss.after.scout,r.lastLoss.after.truck]){
                    assert.equal(u.destroyed,true);assert.equal(u.owned,false);assert.equal(u.spawned,false);
                }
            }else{
                assert.equal(r.firstLoss.after.blueCredits,1100);
                assert.equal(r.lastLoss.after.blueCredits,1200);
                assert.deepEqual(r.lastLoss.after.kills,[0,0,0]);
                released(r.lastLoss.after.scout);released(r.lastLoss.after.truck);
            }
        }else if(mode==="land-loss"){
            assert.deepEqual(r.landLoss.entrances,[true,true]);shared(r.landLoss.after,[]);
            for(const unit of [r.landLoss.after.scout,r.landLoss.after.truck]){
                assert.equal(unit.spawned,false);assert.equal(unit.destroyed,true);assert.equal(unit.owned,false);assert.equal(unit.marker,null);
            }
            assert.deepEqual(r.landLoss.after.foreign,["SCOUT"]);held(r.landLoss.after.foreignScout);
            assert.equal(r.landLoss.captureError,null);
            assert.equal(r.lossEvents.every((e:any)=>!e.credited),true);
            for(const u of [r.landLoss.after.scout,r.landLoss.after.truck])
                assert.equal(r.lossEvents.filter((e:any)=>e.target===u.id).length,1);
            assert.equal(r.refill.accepted,1);assert.equal(r.refill.spent,100);assert.notEqual(r.refill.before.id,r.refill.oldId);
            released(r.refill.before);held(r.refill.held);shared(r.refill.after,["SCOUT"]);
            shared(r.refillExit,[]);released(r.refillReleased);assert.deepEqual(r.refillReleased.tile,[33,26]);
        }else{
            assert.notEqual(r.cold.displacedHash,r.hash);
            shared(r.cold.displaced,["TRUCK","SCOUT"]);
            shared(r.cold.restored,["SCOUT","TRUCK"]);
            assert.equal(r.cold.recoveredHash,r.hash);
            assert.equal(r.cold.hiddenHealthHashChanged,true);
            assert.equal(r.cold.restored.scout.hp,100);
            assert.equal(r.cold.invalidRejected,true);assert.equal(r.cold.invalidWorldRejected,true);assert.equal(r.cold.invalidWorldCount,15);
            assert.deepEqual(r.ordinaryTransport.carrierHeld,["RIDER"]);held(r.ordinaryTransport.rider,null as any);
            assert.deepEqual(r.cold.restored.foreign,["SCOUT"]);held(r.cold.restored.foreignScout);
            assert.deepEqual(r.cold.exit.carrierHeld,["RIDER"]);held(r.cold.exit.rider,null as any);
            assert.deepEqual(r.cold.exit,r.exit);
        }
    }
}
