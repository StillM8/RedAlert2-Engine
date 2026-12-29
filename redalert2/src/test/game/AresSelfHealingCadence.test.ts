import {describe,test,expect} from "bun:test";
import {selfHealingCases,selfHealingSkirmish} from "../helpers/AresSelfHealingCadence";

describe("source-pinned global self-healing pulses",()=>{
    for(const mode of selfHealingCases)test(mode,()=>{
        const r=selfHealingSkirmish(mode),warm=r.events.filter(e=>e.index===0).map(e=>[e.tick,e.hp]),
            cold=r.events.filter(e=>e.index===1).map(e=>[e.tick,e.hp]);
        console.log("SELFHEAL",mode,JSON.stringify({warm,cold,ranks:r.ranks,amount:r.amount,max:r.max,delay:r.delay,final:r.final}));
        expect(r.initial).toEqual([100,200]);expect(cold[0]).toEqual([15,100]);
        if(mode==="disabled"||mode==="zero-amount"){
            expect(warm).toEqual([]);expect(cold).toEqual([[15,100]]);expect(r.final).toEqual([100,100]);return;
        }
        if(mode==="zero-rate"){
            expect(warm).toEqual(Array.from({length:20},(_,i)=>[i,105+i*5]));
            expect(cold.slice(1)).toEqual(Array.from({length:20},(_,i)=>[16+i,105+i*5]));
            expect(r.final).toEqual([200,200]);return;
        }
        if(mode==="cap"){
            expect(warm).toEqual([[0,108],[90,116],[180,121]]);
            expect(cold).toEqual([[15,100],[90,108],[180,116],[270,121]]);
            expect(r.final).toEqual([121,121]);return;
        }
        if(mode==="rank"){
            expect(r.ranks).toEqual([1,2]);expect(warm).toEqual([[0,107],[90,114],[180,121]]);
            expect(cold).toEqual([[15,100],[90,109],[180,118],[270,127]]);return;
        }
        expect(warm).toEqual([[0,105],[90,110],[180,115],[270,120]]);
        if(mode==="delay-through-pulse"||mode==="delay-after-boundary"){
            expect(cold).toEqual([[15,100],[180,105],[270,110]]);
            expect(r.final).toEqual([120,110]);
        }else{
            expect(cold).toEqual([[15,100],[90,105],[180,110],[270,115]]);
            expect(r.final).toEqual([120,115]);
        }
    },30000);
});
