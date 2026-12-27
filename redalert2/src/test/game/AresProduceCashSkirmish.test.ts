import {expect,test} from "bun:test";
import {OilDerrickTrait} from "@/game/gameobject/trait/OilDerrickTrait";
import {NotifySpawn} from "@/game/gameobject/trait/interface/NotifySpawn";
import {produceCashSkirmish as run} from "../helpers/AresProduceCashSkirmish";
test("a captured building with zero startup still pays its periodic cash, not before capture",()=>{
    const r=run(0,25,10);
    expect(r.neutralBefore).toBe(r.initialCredits);
    expect(r.afterCapture).toBe(100);
    expect(r.finalCredits).toBe(150);
    expect(r.payouts.map(p=>p.amount)).toEqual([25,25]);
    expect(r.payouts[1].tick-r.payouts[0].tick).toBe(10);
});
test("negative startup is a clamped fee, allows capture even without enough cash, and displays actual debit",()=>{
    const r=run(-150,0,0);
    expect(r.afterCapture).toBe(0);expect(r.finalCredits).toBe(0);expect(r.owner).toBe("Blue");
    expect(r.payouts.map(p=>p.amount)).toEqual([-100]);
});
test("capturing from another combatant grants that new owner startup again and resets ownership of income",()=>{
    const r=run(40,25,10,"recapture");
    expect(r.afterCapture).toBe(140);
    expect(r.afterRecapture).toBe(140);
    expect(r.finalAmber).toBe(190);
    expect(r.finalCredits).toBe(r.otherAfter);
    expect(r.payouts.filter(p=>p.owner==="Amber").map(p=>p.amount)).toEqual([40,25,25]);
});
test("offline periods are not paid or banked, and a normal generator capture restores periodic income",()=>{
    const r=run(0,25,10,"power");
    expect(r.whileOffline).toBe(100);expect(r.beforeOnline).toBe(100);
    expect(r.finalCredits).toBeGreaterThanOrEqual(150);
    expect(r.finalCredits).toBeLessThanOrEqual(200);
    expect(r.payouts.every(p=>p.tick>=r.powerReturns-1)).toBe(true);
});
test("an unaffordable negative startup still allows actual constructed placement",()=>{
    const r=run(-150,0,0,"place");
    expect(r.afterCapture).toBe(0);expect(r.finalCredits).toBe(0);expect(r.owner).toBe("Blue");
    expect(r.payouts.map(p=>p.amount)).toEqual([-60]);
});

test("serialized world restore keeps the exact next cash tick and every subsequent balance",()=>{
    const r=run(30,10,12,"restore");
    expect(r.firstTrace).toEqual(r.restoredTrace);
    expect(r.restoreStart).toEqual(r.savedCredits);
    expect(r.restoredTrace?.at(-1)).toBe(150);
});
test("a passive house recapturing a source is not credited startup or periodic cash",()=>{
    const r=run(40,25,10,"return");
    expect(r.afterCapture).toBe(140);
    expect(r.passiveCreditsBefore).toBe(r.passiveCreditsAfter);
    expect(r.finalCredits).toBe(r.afterCapture);
    expect(r.payouts.map(p=>p.amount)).toEqual([40]);
});

test("a zero interval never pays every tick and recurring deductions clamp to available credits",()=>{
    const none=run(40,25,0);
    expect(none.finalCredits).toBe(140);
    expect(none.payouts.map(p=>p.amount)).toEqual([40]);
    const drain=run(0,-60,10);
    expect(drain.finalCredits).toBe(0);
    expect(drain.payouts.map(p=>p.amount)).toEqual([-60,-40]);
});
test("invalid timer payload leaves the old timer intact and repeated spawning cannot grant another startup",()=>{
    const trait=new OilDerrickTrait();
    const obj:any={rules:{produceCashStartup:40,produceCashDelay:10},owner:{credits:0,isNeutral:false}};
    trait[NotifySpawn.onSpawn](obj);trait[NotifySpawn.onSpawn](obj);
    expect(obj.owner.credits).toBe(40);
    const hash=trait.getHash();
    expect(()=>trait.restoreState({version:1,initialized:true,cooldown:-1})).toThrow();
    expect(trait.getHash()).toBe(hash);
});
