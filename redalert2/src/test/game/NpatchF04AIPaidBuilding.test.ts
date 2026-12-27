import {test} from "bun:test";
import {runF04Building as run} from "@/test/helpers/NpatchF04AIPaidBuilding";
import {buildingCases,rolePairs,verifyRolePair} from "@/test/helpers/NpatchF04AIPaidBuildingCases";
for(const c of buildingCases)test("F04 buildings "+c.name,()=>{const r=run(c.opts);console.log(JSON.stringify({opts:c.opts,r}));c.verify(r);},20000);
for(const pair of rolePairs)test("F04 buildings "+pair.kind+" same actual nonbinding-cap demand and loss trace",()=>{
    const r=pair.cases.map(opts=>{const r=run(opts);console.log(JSON.stringify({opts,r}));return r;});verifyRolePair(pair.kind,r[0],r[1]);
},20000);
