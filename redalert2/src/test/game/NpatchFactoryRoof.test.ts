import {expect,test} from "bun:test";
import {factoryRoofBattle,roofCases,type RoofCase} from "@/test/helpers/NpatchFactoryRoof";
import {verifyRoofCase,compareRoofCases} from "@/test/helpers/NpatchFactoryRoofAssertions";
const baselines=new Map<RoofCase,ReturnType<typeof factoryRoofBattle>>();
const eq=(actual:unknown,want:unknown)=>expect(actual).toEqual(want);
for(const mode of roofCases)test("paid factory roof camera continuation "+mode,()=>{
    const r=factoryRoofBattle(mode);
    verifyRoofCase(mode,r,eq);
    if(mode.endsWith("continuous")||mode==="continuous")baselines.set(mode,r);
    else {
        const key=mode==="stock-return"?"stock-continuous":mode==="ground-return"?"ground-continuous":"continuous";
        const base=baselines.get(key)??factoryRoofBattle(key);
        compareRoofCases(base,r,eq);
    }
    console.log("B23",mode,r.delivered,r.released,r.trace.length,r.trace.filter((s:any)=>!s.visible).length);
});
