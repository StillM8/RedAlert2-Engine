import {expect,test} from "bun:test";
import {prismReadinessCases} from "@/test/helpers/NpatchPrismReadinessCases";
import {prismReadinessBattle} from "@/test/helpers/NpatchPrismReadiness";
import {comparePrismReadinessGameplay,verifyPrismReadiness} from "@/test/helpers/NpatchPrismReadinessAssertions";
const eq=(a:unknown,b:unknown)=>expect(a).toEqual(b);
for(const mode of prismReadinessCases)test("actual paid prism provider readiness "+mode,()=>{
    const r=prismReadinessBattle(mode),plain=prismReadinessBattle(mode,undefined,false);
    comparePrismReadinessGameplay(r,plain,eq);verifyPrismReadiness(mode,r,eq);
    if(process.env.RA2_PRISM_READY_TRACE==="yes")console.log("B18",mode,JSON.stringify({trace:r.trace,phases:r.phases,beams:r.beams,
        statuses:r.statuses,placements:r.placements,sales:r.sales}));
});
