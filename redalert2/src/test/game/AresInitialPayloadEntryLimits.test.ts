import {expect,test} from "bun:test";
import {runInitialPayloadEntryLimits,payloadCases,type PayloadCase} from "../helpers/AresInitialPayloadEntryLimits";

const expected:Record<PayloadCase,{cargo:string[],rider:boolean,worker:boolean,reentry:boolean|null}>={
    unrestricted:{cargo:["RIDER","RIDER"],rider:true,worker:false,reentry:true},
    "allow-only":{cargo:["RIDER","RIDER"],rider:false,worker:true,reentry:false},
    disallowed:{cargo:["RIDER","RIDER"],rider:false,worker:true,reentry:false},
    overcapacity:{cargo:["RIDER","RIDER","RIDER"],rider:false,worker:false,reentry:true},
    oversize:{cargo:[],rider:false,worker:true,reentry:null},
    "size-occupied":{cargo:["RIDER"],rider:false,worker:true,reentry:true},
    "filtered-overcapacity":{cargo:["RIDER","RIDER","RIDER"],rider:false,worker:false,reentry:false},
    "filtered-oversize":{cargo:[],rider:false,worker:true,reentry:null},
    "filtered-size-occupied":{cargo:["RIDER"],rider:false,worker:true,reentry:false},
    "filtered-seat":{cargo:["RIDER","RIDER"],rider:false,worker:true,reentry:false},
    "mixed-types":{cargo:["RIDER","CART","WORKER"],rider:false,worker:false,reentry:false},
    "invalid-types":{cargo:["RIDER","RIDER"],rider:false,worker:true,reentry:false},
    "no-manual-enter":{cargo:["RIDER","RIDER"],rider:false,worker:false,reentry:false},
    none:{cargo:[],rider:true,worker:true,reentry:null},
};
for(const mode of payloadCases)test("actual authored initial payload vs entry filters: "+mode,()=>{
    const r=runInitialPayloadEntryLimits(mode),e=expected[mode];
    expect(r.hostileVisible).toBe(true);
    expect(r.hostileAfter).toMatchObject({spawned:true,owner:"Amber",boarded:false});
    expect(r.credits).toBe(900);
    expect(r.initial.map((u:any)=>u.name)).toEqual(e.cargo);
    expect(r.paidAtBirth.map((u:any)=>u.name)).toEqual(e.cargo);
    expect(r.initialOwned.filter(o=>o.limbo).map(o=>o.id).sort((a,b)=>a-b)).toEqual(r.initial.map((u:any)=>u.id).sort((a,b)=>a-b));
    expect(r.initialOwnedIds).toHaveLength(e.cargo.filter(n=>n==="RIDER").length+1);
    expect(r.riderBoarded).toBe(e.rider);
    expect(r.workerBoarded).toBe(e.worker);
    expect(r.afterRider.map((u:any)=>u.id).slice(0,r.initial.length)).toEqual(r.initial.map((u:any)=>u.id));
    expect(r.afterWorker.map((u:any)=>u.name)).toEqual([...e.cargo,...(e.rider?["RIDER"]:[]),...(e.worker?["WORKER"]:[])]);
    expect(r.paidCargo).toEqual(r.paidAtBirth);
    const all=[...r.initial,...r.paidAtBirth];
    expect(new Set(all.map((u:any)=>u.id)).size).toBe(all.length);
    expect(all.every((u:any)=>u.owner==="Blue"&&u.owned&&u.limbo&&!u.spawned&&!u.inWorld)).toBe(true);
    expect(r.paidOwned.filter(o=>o.limbo).map(o=>o.id).sort((a,b)=>a-b)).toEqual([...r.afterWorker,...r.paidCargo].map((o:any)=>o.id).sort((a,b)=>a-b));
    expect(r.afterUnload).toEqual([]);
    expect(r.unloaded.map((u:any)=>u.id)).toEqual(r.paidCargo.map((u:any)=>u.id));
    expect(r.unloaded.map((u:any)=>u.name)).toEqual(e.cargo);
    expect(r.unloaded.every((u:any)=>u.owner==="Blue"&&u.live&&!u.limbo&&u.tile.every(Number.isFinite))).toBe(true);
    expect(r.settledOwned.filter(o=>o.limbo).map(o=>o.id).sort((a,b)=>a-b)).toEqual(r.afterWorker.map((o:any)=>o.id).sort((a,b)=>a-b));
    expect(r.settledOwned.map(o=>o.id)).toEqual(r.paidOwned.map(o=>o.id));
    expect(r.reentry?.boarded??null).toBe(e.reentry);
    if(r.reentry) expect(r.reentry.owner==="Blue"&&r.reentry.live).toBe(true);
    console.log(JSON.stringify({mode,cargo:r.initial.map((u:any)=>u.name),paid:r.paidAtBirth.map((u:any)=>u.id),credits:r.credits,unloaded:r.unloaded,reentry:r.reentry,hostile:r.hostileAfter}));
});
