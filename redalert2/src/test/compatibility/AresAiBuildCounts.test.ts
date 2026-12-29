import {expect,test} from "bun:test";
import {aresPlanDifficultyIndex as index,makeAresAiBuildCounts as plan} from "@/extensions/ares/AresAiBuildCounts";
test("hard-middle-easy vectors are independent of local lobby enum numbers",()=>{
    expect(["brutal","normal","easy","custom"].map(index)).toEqual([0,1,2,undefined]);
});
test("clamps negative counts, ignores yards and wrong-side buildings, missing fixed entries and duplicates, and draws once per relevant building",()=>{
    const a=(name:string,base:number[],extra:number[],overrides={})=>({name,aresBuilding:{aiBuildCounts:base,aiExtraCounts:extra},...overrides});
    const types=[a("A",[1,2],[3,4]),a("A",[2,4],[4,5]),a("B",[8,-1],[0,-3]),a("C",[2],[2,8]),
        a("D",[],[1,8]),a("Y",[2,5],[3,4],{constructionYard:true}),a("ENEMY",[1,1],[8,8],{aiBasePlanningSideId:"other"})];
    const draws:number[][]=[];
    expect([...plan(types,"normal",(a,b)=>{draws.push([a,b]);return b;},"own")]).toEqual([["A",6],["B",1]]);
    expect(draws).toEqual([[0,4]]);
});
