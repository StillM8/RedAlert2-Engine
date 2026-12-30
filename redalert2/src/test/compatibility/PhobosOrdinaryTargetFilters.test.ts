import {expect,test} from "bun:test";
import {runPhobosTargetFilter} from "../helpers/PhobosOrdinaryTargetFilters";

for(const [name,config,shot] of [
 ["category permits vehicle",{target:"unit",mask:"units"},"Probe"],
 ["category rejects vehicle",{target:"unit",mask:"infantry"},"Fallback"],
 ["category rejects building",{target:"building",mask:"units"},"Fallback"],
 ["category rejects infantry",{target:"infantry",mask:"units"},"Fallback"],
 ["category permits infantry",{target:"infantry",mask:"infantry"},"Probe"],
 ["category permits building",{target:"building",mask:"buildings"},"Probe"],
 ["category none",{target:"unit",mask:"none"},"Fallback"],
 ["category empty denies direct content",{target:"unit",mask:"empty"},"Fallback"],
 ["category land admits ordinary ground",{target:"unit",mask:"land"},"Probe"],
 ["category water denies ordinary ground",{target:"unit",mask:"water"},"Fallback"],
 ["category all",{target:"unit",mask:"all"},"Probe"],
 ["house rejects enemy",{target:"unit",houses:"owner"},"Fallback"],
 ["house accepts enemy",{target:"unit",houses:"enemies"},"Probe"],
 ["house rejects owner forcefire",{target:"owner",houses:"enemies"},"Fallback"],
 ["house permits owner forcefire",{target:"owner",houses:"self"},"Probe"],
 ["house rejects allied forcefire",{target:"ally",houses:"owner"},"Fallback"],
 ["house permits allied forcefire",{target:"ally",houses:"ally"},"Probe"],
 ["house team admits ally",{target:"ally",houses:"team"},"Probe"],
 ["category + house conjunctive",{target:"building",mask:"buildings",houses:"owner"},"Fallback"],
 ["unversioned stock ignores",{target:"unit",mask:"infantry",stock:true},"Probe"],
 ["mixed profile retains prior",{target:"unit",houses:"none",mixed:true},"Probe"],
 ["missing masks",{target:"unit"},"Probe"],
 ["malformed category held",{target:"unit",mask:"mystery"},"Probe"],
 ["wheel source keeps prior",{target:"unit",mask:"infantry",wheelSource:true},"Probe"],
 ["wheel victim keeps prior",{target:"unit",mask:"infantry",wheelTarget:true},"Probe"],
 ["passive acquisition uses masks",{target:"unit",mask:"infantry",passive:true},"Fallback"],
 ["passive stock retains prior",{target:"unit",mask:"infantry",passive:true,stock:true},"Probe"],
 ["passive mixed retains prior",{target:"unit",mask:"infantry",passive:true,mixed:true},"Probe"],
 ["malformed house held",{target:"unit",houses:"mystery"},"Probe"],
] as const)test("ordinary authored Phobos weapon filter: "+name,()=>{
 const r=runPhobosTargetFilter(config);
 expect(r.before).toBe(500);expect(r.shots).toEqual([shot]);expect(r.after).toBe(500-(shot==="Probe"?25:11));
},30000);


for(const [name,config,shot] of [
 ["category rejects vehicle",{target:"unit",mask:"infantry"},"Fallback"],
 ["category permits infantry",{target:"infantry",mask:"infantry"},"Probe"],
 ["category rejects building",{target:"building",mask:"units"},"Fallback"],
 ["house rejects enemy",{target:"unit",houses:"owner"},"Fallback"],
 ["house permits enemy",{target:"unit",houses:"enemies"},"Probe"],
 ["house rejects owner forcefire",{target:"owner",houses:"enemies"},"Fallback"],
 ["house permits allied forcefire",{target:"ally",houses:"ally"},"Probe"],
 ["no alternate retains victim HP",{target:"unit",mask:"infantry",noAlternate:true},undefined],
 ["no alternate admits allowed target",{target:"unit",mask:"units",noAlternate:true},"Probe"],
 ["passive acquisition uses masks",{target:"unit",mask:"infantry",passive:true},"Fallback"],
 ["stock retains prior",{target:"unit",mask:"infantry",stock:true},"Probe"],
 ["mixed profile retains prior",{target:"unit",houses:"none",mixed:true},"Probe"],
 ["unsupported occupier remains held",{target:"unit",mask:"infantry",occupierSource:true},"Probe"],
 ["unsupported wheel victim remains held",{target:"unit",mask:"infantry",wheelTarget:true},"Probe"],
 ["malformed mask retains prior",{target:"unit",mask:"mystery"},"Probe"],
] as const)test("ordinary authored Phobos infantry weapon filter: "+name,()=>{
 const r=runPhobosTargetFilter({...config,infantrySource:true});
 expect(r.before).toBe(500);
 expect(r.shots).toEqual(shot===undefined?[]:[shot]);
 expect(r.after).toBe(500-(shot==="Probe"?25:shot==="Fallback"?11:0));
},30000);
