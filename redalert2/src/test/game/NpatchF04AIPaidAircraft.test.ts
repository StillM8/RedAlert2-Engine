import {test} from "bun:test";
import {runF04PaidAircraft as run} from "@/test/helpers/NpatchF04AIPaidAircraft";
import {aircraftCases,parallelCases,physicalPair,verifyParallel,verifyPhysicalPair} from "@/test/helpers/NpatchF04AIPaidAircraftCases";
for(const c of aircraftCases)test("F04 aircraft "+c.name,()=>{const r=run(c.opts);console.log(JSON.stringify({opts:c.opts,r}));c.verify(r);},20000);
test("F04 aircraft unchanged ordinary paid behavior for either unread parallel-copy flag",()=>{
    const r=parallelCases.map(opts=>{const r=run(opts);console.log(JSON.stringify({opts,r}));return r;});verifyParallel(r[0],r[1]);
},20000);
test("F04 aircraft uncapped ordinary loss/pad trace same as generous enabled quota",()=>{
    const r=physicalPair.map(opts=>{const r=run(opts);console.log(JSON.stringify({opts,r}));return r;});verifyPhysicalPair(r[0],r[1]);
},20000);
