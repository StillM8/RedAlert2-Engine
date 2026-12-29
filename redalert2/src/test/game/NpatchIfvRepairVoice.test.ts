import {test,expect} from "bun:test";
import {runIfvRepairVoice as run,type IfvVoiceCase} from "../helpers/NpatchIfvRepairVoice";
import {OrderType} from "@/game/order/OrderType";
for(const [kind,voice] of [
    ["native","GlobalRepair"],["per-type","TypeRepair"],["custom-authored","TypeRepair"],
    ["custom-global","GenericAttack"],["stock","GenericAttack"],["missing","GenericAttack"],["ordinary","GenericAttack"],["non-engineer","GenericAttack"]
] as [IfvVoiceCase,string][])test("#169 real repair feedback: "+kind,()=>{
    const r=run(kind);expect(r.accepted&&r.winningActor).toBe(true);expect(r.repairCursor).toBe(true);
    expect(r.orders).toEqual([OrderType.Attack]);expect(r.gun).toBe("MEND");expect(r.before).toBe(50);expect(r.after).toBe(100);
    expect(r.shots.map(x=>x.name)).toEqual(["MEND","MEND"]);
    expect(r.occupants).toBe(kind==="ordinary"?0:1);expect(r.sounds).toEqual([voice]);
});
test("#169 ordinary gun after actual unload still uses generic feedback",()=>{
    const r=run("gun");expect(r.orders).toEqual([OrderType.Attack]);expect(r.gun).toBe("STANDARD");expect(r.occupants).toBe(0);
    expect(r.repairCursor).toBe(false);expect(r.after).toBeLessThan(r.before);expect(r.sounds).toEqual(["GenericAttack"]);
});
test("#169 organic rejection cannot emit repair ack or repair target",()=>{
    const r=run("organic");expect(r.repairCursor).toBe(false);expect(r.after).toBe(r.before);expect(r.shots).toEqual([]);
    expect(r.sounds).not.toContain("GlobalRepair");
});
test("changing only the symbolic repair voice leaves all subsequent hashes equal",()=>{
    expect(run("native").hashes).toEqual(run("per-type").hashes);
});

test("#169 force order is not reinterpreted as ordinary IFV repair acknowledgement",()=>{
    const r=run("force");expect(r.orders).toEqual([OrderType.ForceAttack]);expect(r.gun).toBe("MEND");
    expect(r.after).toBe(100);expect(r.sounds).toEqual(["GenericAttack"]);
});
