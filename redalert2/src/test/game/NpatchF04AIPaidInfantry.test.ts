import {test} from "bun:test";
import {runF04PaidInfantry as run} from "@/test/helpers/NpatchF04AIPaidInfantry";
import {infantCases,speedCases,verifySpeed} from "@/test/helpers/NpatchF04AIPaidInfantryCases";
for(const c of infantCases)test("F04 infantry "+c.name,()=>{const r=run(c.opts);console.log(JSON.stringify({opts:c.opts,r}));c.verify(r);},20000);
test("F04 infantry observed paid outputs and independent factory speed, no native clone claim",()=>{
    const r=speedCases.map(c=>{const r=run(c.opts);console.log(JSON.stringify({opts:c.opts,r}));return r;});verifySpeed(r[0],r[1],r[2]);
},20000);
