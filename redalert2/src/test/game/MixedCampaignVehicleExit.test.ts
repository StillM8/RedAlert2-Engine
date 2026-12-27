import {test,expect} from "bun:test";
import {mixedCampaignVehicleExit,pendingRedeployTamper} from "../helpers/MixedCampaignVehicleExit";
for(const profile of ["stock","phobos","npatch","combined"])test("real pending campaign toggle with ordinary paid moving vehicle: "+profile,()=>{
    const r=mixedCampaignVehicleExit(profile),selected=profile==="phobos"||profile==="combined";
    expect(r.born).toBe(66);expect(r.start).toMatchObject({tick:70,wallet:925,built:1,price:75,hp:100,cell:[23,18],id:5,delivering:5,
        task:"paid-vehicle-default-moving-exit",enabled:selected,launch:false,first:selected,second:false});
    expect(r.start.witness).toEqual(selected?{version:1,initial:false,enabled:true}:null);expect(r.clear).toBe(77);expect(r.free).toBe(78);
    expect(r.settled).toBe(87);expect(r.second).toBe(selected?151:0);expect(r.paired).toBe(105);
    expect(r.initial&&r.equal&&r.settledCold&&r.world&&r.ext).toBe(true);
    expect(r.end).toMatchObject({tick:175,wallet:925,id:5,built:1,price:75,hp:100,cell:[24,18],delivering:null,task:null,enabled:false,launch:false,second:selected});
},30000);
for(const kind of ["disable","omit","duplicate","retire","unretire-first","retire-tag","pending-tag","event-progress"])test("paired replay rejects forged campaign lifecycle before paid-state mutation: "+kind,()=>{
    expect(pendingRedeployTamper(kind)).toEqual({kind,rejected:true,world:true,ext:true,wallet:925});
},30000);
