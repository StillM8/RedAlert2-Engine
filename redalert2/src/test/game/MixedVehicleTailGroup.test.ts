import {test,expect} from "bun:test";
import {mixedVehicleTailGroup} from "../helpers/MixedVehicleTailGroup";
for(const profile of ["phobos","stock","npatch","combined"])for(const offset of [11,15])test("actual paid tracked tail cold then group capture settlement "+profile+"/"+offset,()=>{
    const r=mixedVehicleTailGroup(profile,offset),selected=profile==="phobos";
    expect(r.born).toBe(60);expect(r.begin).toEqual({tick:60+offset,id:9,kind:"paid-vehicle-default-postclear-exit",phase:offset===11?"held-outside":"released-idle",price:100,wallet:2900});
    expect(r.initial&&r.equal&&r.state).toBe(true);expect(r.paired).toBe(140-offset);expect(r.settle).toBe(81);
    expect(r.partial).toEqual({tick:91,wallet:2873,spent:27,items:1});
    expect(r.captured).toEqual({tick:92,wallet:selected?2900:2864,queue:selected?"Idle":"Active",weight:3,units:2});
    expect(r.end).toEqual({wallet:selected?2900:2750,queue:"Idle",weight:selected?3:5,units:selected?2:3,paid:100,actorId:9,actorHP:300});
},30000);
