import { expect,test } from "bun:test";
import {buildLimitGroupSkirmish,groupCases} from "@/test/helpers/PhobosOwnedBuildLimitGroup";
for(const mode of groupCases)test("authored Phobos build limit group "+mode,()=>{
    const r=buildLimitGroupSkirmish(mode);
    const limited=!["stock","omitted","duplicate","queue-mode","extra-max"].includes(mode),blockedAfterCapture=["ordinary","one-way","candidate-weight"].includes(mode);
    expect(r.initial).toEqual({scouts:0,available:true,other:true,rival:true,credits:1000});
    expect(r.first).toEqual({scouts:1,available:!limited,other:true,rival:true,credits:900});
    expect(r.secondQueued).toBe(!limited);
    expect(r.captured).toEqual({scouts:limited?1:2,available:!blockedAfterCapture,other:true,rival:true,credits:limited?800:700});
    expect(r.thirdQueued).toBe(!blockedAfterCapture);
    expect(r.after.scouts).toBe(blockedAfterCapture?1:limited?2:3);
    expect(r.after.credits).toBe(blockedAfterCapture?800:limited?700:600);
    expect(r.events.map(e=>[e.name,e.owner])).toEqual([
        ["SCOUT","Blue"],...(!limited?[["SCOUT","Blue"]]:[]),["OTHER","Blue"],...(!blockedAfterCapture?[["SCOUT","Blue"]]:[])
    ]);
});
