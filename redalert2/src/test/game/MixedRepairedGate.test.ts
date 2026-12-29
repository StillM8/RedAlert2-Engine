import {expect,test} from "bun:test";
import {repairedGateRun} from "../helpers/MixedRepairedGate";
for(const mode of ["gate","wall"] as const)test("the repaired building itself controls real passage: "+mode,()=>{
    const r=repairedGateRun(mode);
    expect(r.start).toMatchObject({tick:8,hp:100,credits:10,order:"player-engineer-repair",inside:true});
    expect(r.post&&r.coldAt&&r.same).toBe(true);expect(r.draws).toBe(0);
    expect(r.hp).toBe(200);expect(r.consumed).toBe(true);expect(r.bank).toBe(10);
    expect(r.walker).not.toBe(r.start.actorId);expect(r.ticks).toBe(252);
    expect(r.crossed).toBe(mode==="gate"?110:null);expect(r.openDuringCross).toBe(mode==="gate");
    expect(r.cells.map(p=>p.join()).includes("24,22")).toBe(mode==="gate");
    expect(r.sounds).toEqual(mode==="gate"?[[33,"MixedOpen"],[40,"MixedClose"],[110,"MixedOpen"],[129,"MixedClose"]]:[]);
    if(mode==="gate")expect(r.endCell).toEqual([27,22]);
},30000);
