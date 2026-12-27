import {expect,test} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {readNpatchBasePlanningCounts as plan, isNpatchPlanRequestFilled as filled} from "@/extensions/npatch/BasePlanningCount";
const sides={resolveByIndex:(i:number)=>i===4?{id:"ExtraSide"}:undefined};
test("only the selected edition, registered types and declared valid planning sides contribute",()=>{
    const ini=new IniFile("[BOX]\nAIBasePlanningSide=4\nAIBasePlanningCount=2\n[FOREIGN]\nAIBasePlanningSide=3\nAIBasePlanningCount=6\n[HIDDEN]\nAIBasePlanningSide=4\nAIBasePlanningCount=9\n[OFF]\nAIBasePlanningCount=3");
    const names=["BOX","FOREIGN","OFF","UNDEFINED"];
    expect([...plan("extended-169",ini,names,sides)]).toEqual([["BOX",{sideId:"ExtraSide",count:2}]]);
    expect([...plan("none",ini,names,sides)]).toEqual([]);
});
test("a scalar count has bounded storage, no RNG and no difficulty index",()=>{
    for(const [raw,count] of [["",1],["0",1],["1",1],["4",4],["1000000000",1000000000],["3,2,1",1],["-1",1],["6.5",1],["1e100",1]] as const){
        const ini=new IniFile("[B]\nAIBasePlanningSide=4\nAIBasePlanningCount="+raw);
        expect(plan("extended-169",ini,["B"],sides).get("B")?.count).toBe(count);
    }
});
test("only a request tagged as a repeat expires as the house's real count changes",()=>{
    let names=["B","B"];
    const g={getVisibleUnits:(_p:string,_k:"self",pred:(x:{name:string})=>boolean)=>names.map(name=>({name})).filter(pred)};
    expect(filled(undefined,"B","Blue",g)).toBe(false);expect(filled(2,"B","Blue",g)).toBe(true);
    names=["B","C"];expect(filled(2,"B","Blue",g)).toBe(false);
});
