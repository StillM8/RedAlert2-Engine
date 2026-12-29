import {test,expect} from "bun:test";
import {runPrepromotedCameo as run} from "../helpers/NpatchPrepromotedCameo";
for(const stock of [false,true])test("real country starting veterancy matches production and authored cameo "+stock,()=>{
    const r=run(stock);
    expect(r.paid).toBe(450);expect(r.produced.map(u=>u.value)).toEqual([75,75,75,75,75,75]);
    expect(r.ranks).toEqual([1,0,0,1,0,0]);expect(r.produced.map(u=>u.rank)).toEqual(r.ranks);
    // Stock keeps its existing listed-but-untrainable alternate icon.
    const expected=stock?[true,false,true,true,false,true]:[true,false,false,true,false,false];
    expect(r.initial.map(i=>i.alternate)).toEqual(expected);
    expect(r.initial.map(i=>i.pixel)).toEqual(expected.map((alt,i)=>2*i+1+Number(alt)));
    expect(r.updates.every(update=>JSON.stringify(update.map((i:any)=>i.alternate))===JSON.stringify(expected))).toBe(true);
    expect(r.initial.every(i=>i.visible)).toBe(true);
},30000);

for(const stock of [false,true])test("genuine land factory infiltration still promotes other trainable types "+stock,()=>{
    const r=run(stock,true);
    expect(r.infiltrated).not.toBeNull();expect(r.ranks).toEqual([1,1,0,1,0,0]);
    expect(r.produced.map(u=>u.rank)).toEqual(r.ranks);
    expect(r.initial[1].alternate).toBe(false);expect(r.infiltrated[1].alternate).toBe(true);
    const expected=stock?[true,true,true,true,false,true]:[true,true,false,true,false,false];
    expect(r.final!.map((i:any)=>i.alternate)).toEqual(expected);
},30000);
