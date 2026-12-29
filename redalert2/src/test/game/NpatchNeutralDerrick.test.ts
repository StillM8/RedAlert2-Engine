import {expect,test} from "bun:test";
import {neutralDerrickBattle,derrickCases} from "@/test/helpers/NpatchNeutralDerrick";
import {summarizeDerrick,expectedDerrickPresentation} from "@/test/helpers/NpatchNeutralDerrickAssertions";
for(const mode of derrickCases)test("authored neutral derrick "+mode,()=>{
    const r=summarizeDerrick(neutralDerrickBattle(mode)),want=expectedDerrickPresentation(mode);
    const {state:before,...initial}=r.initial,{state:hit,...damaged}=r.damaged;
    const captured=r.captured?(({state,...presentation})=>presentation)(r.captured):null;
    if(process.env.RA2_DERRICK_TRACE==="yes")console.log("TRACE",mode,JSON.stringify({initial:before,damaged:hit,captured:r.captured?.state??null}));
    expect(before.hp).toBe(200);expect(hit.hp).toBe(80);expect(hit.shots).toBe(1);
    expect(hit.neutral).toBe(mode!=="owned");expect(hit.powered).toBe(mode==="owned");
    if(mode!=="owned"){expect(hit.payouts).toEqual([]);expect(r.captured!.state.owner).toBe("Blue");
        expect(r.captured!.state.credits).toBe(mode==="noncash"?1000:1010);
        expect(r.captured!.state.payouts).toEqual(mode==="noncash"?[]:[{amount:5,owner:"Blue",tick:77},{amount:5,owner:"Blue",tick:87}]);}
    expect(initial).toEqual(want.initial);expect(damaged).toEqual(want.damaged);expect(captured).toEqual(want.captured);
});
