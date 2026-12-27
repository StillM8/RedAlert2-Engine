import {describe,test} from "bun:test";
import {randomCrateCases,randomCrateSkirmish} from "../helpers/AresRandomCrateSkirmish";
import {assertRandomCrate,assertSameCrateRandomStream} from "../helpers/AresRandomCrateAssertions";
describe("Ares money crates award base plus authored random integer",()=>{
    for(const mode of randomCrateCases)test(mode,()=>{
        const r=randomCrateSkirmish(mode);
        console.log("Observed actual crate awards",mode,JSON.stringify({base:r.base,max:r.max,awards:r.pickups.map(p=>({delta:p.delta,draw:p.draw,tick:p.tick})),restored:r.restored}));
        assertRandomCrate(r);
    },30000);
    test("zero and nonzero range preserve the existing one-draw engine stream",()=>{
        const zero=randomCrateSkirmish("zero"),range=randomCrateSkirmish("range");
        assertRandomCrate(zero);assertRandomCrate(range);assertSameCrateRandomStream(zero,range);
    },30000);
});
