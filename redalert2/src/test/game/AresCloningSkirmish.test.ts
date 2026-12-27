import {expect,test} from "bun:test";
import {cloningSkirmish as run} from "../helpers/AresCloningSkirmish";
import {authoredBaseFlh,authoredAlternateFlhs} from "@/test/helpers/NpatchAlternateFlhScenario";
const origin={name:"SCOUT",source:"DEPOT",spawned:true,free:false};
const free=(source:string,name="SCOUT")=>({name,source,spawned:true,free:true});
const check=(r:any,deliveries:any[])=>{
    expect(r.visible).toBe(true);expect(r.queued).toBe(1);
    expect(r.paid).toBe(100);expect(r.remaining).toBe(0);expect(r.unitsBuilt).toBe(1);
    expect(r.deliveries).toEqual(deliveries);
};
test("paid infantry production gives one free clone from a legacy vat only",()=>check(run("inf-default"),[origin,free("VAT")]));
test("Cloneable=no applies to legacy vats and explicit clone sources",()=>check(run("inf-veto"),[origin]));
test("ClonedAt authorizes an unmarked non-factory and suppresses vats/ordinary Factory even if explicitly named",()=>{
    check(run("inf-explicit"),[origin,free("CUSTOM","ALTINF")]);
});
test("ClonedAs also substitutes the type delivered by default infantry vats",()=>check(run("vat-substitute"),[origin,free("VAT","ALTINF")]));
test("missing or wrong-category ClonedAs preserves the paid original with no extra clone",()=>{
    check(run("inf-wrong"),[origin]);check(run("missing-substitute"),[origin]);
});
test("paid vehicle production uses only the same-naval CloningFacility",()=>check(run("vehicle-default"),[origin,free("FIELD")]));
test("explicit vehicle sources replace the defaults and are separate from their Naval flags",()=>{
    check(run("vehicle-explicit"),[origin,free("NAVALCLONE"),free("CUSTOM")]);
});
test("all adjacent exit cells blocked: the clone is discarded with no refund or phantom unit",()=>check(run("blocked"),[origin]));
test("engineer capture changes eligibility; ordinary paid production for each owner never grants clones to the previous owner",()=>{
    const r=run("capture");expect(r.captured).toBe("Amber");
    check(r.blue,[origin]);check(r.amber,[origin,free("CUSTOM")]);
});
test("a clone-only vat and facilities never unlock a real paid infantry production queue",()=>{
    const r=run("only-vat");
    expect(r.visible).toBe(false);expect(r.queued).toBe(0);expect(r.paid).toBe(0);
    expect(r.remaining).toBe(0);expect(r.deliveries).toEqual([]);
});
test("fresh strict restore of a displaced partial paid ticket produces exactly the same one paid unit and one free clone",()=>{
    const r=run("restore");
    check(r,[origin,free("CUSTOM","ALTINF")]);
    const restored=r.recovered.restored;check(restored,[origin,free("CUSTOM","ALTINF")]);
    expect(r.parked.paid).toBeGreaterThan(0);expect(r.parked.paid).toBeLessThan(100);
    expect(restored.displaced.paid).toBeGreaterThan(r.parked.paid);
    expect(restored.recovered).toEqual(r.parked);
});


test("paid original and free ClonedAs replacement retain distinct real authored muzzle/weapon origins after strict partial-payment cold restore",()=>{
    const r=run("restore-armed"),cold=r.recovered.restored;
    check(r,[origin,free("CUSTOM","ALTINF")]);check(cold,[origin,free("CUSTOM","ALTINF")]);
    expect(r.parked.paid).toBeGreaterThan(0);expect(r.parked.paid).toBeLessThan(100);
    expect(cold.displaced.paid).toBeGreaterThan(r.parked.paid);expect(cold.recovered).toEqual(r.parked);
    expect(cold.worldDisplaced.tick).toBe(r.worldAt.tick+7);expect(cold.worldRestored).toEqual(r.worldAt);
    expect(cold.battle).toEqual(r.battle);
    const battle=r.battle;expect(battle.afterCredits).toBe(battle.beforeCredits);expect(battle.paidValue).toBe(100);
    const paid=battle.origins.filter((s:any)=>s.unit==="SCOUT"),clone=battle.origins.filter((s:any)=>s.unit==="ALTINF");
    expect(paid.length).toBeGreaterThanOrEqual(6);expect(clone.length).toBeGreaterThanOrEqual(6);expect(battle.hp).toBe(10000-paid.length-2*clone.length);
    for(const [origins,slot,weapon] of [[paid,"primary","PaidProbe"],[clone,"elite","CloneProbe"]] as const){
        const [f,l,h]=authoredBaseFlh[slot];
        expect(origins.every((s:any)=>s.weapon===weapon)).toBe(true);
        expect(new Set(origins.slice(0,5).map((s:any)=>s.origin.join(","))).size).toBe(5);
        for(const [i,s] of origins.entries()){
            const [af,al,ah]=authoredAlternateFlhs[i%5],angle=Math.floor(s.facing)*Math.PI/180;
            const expected=[s.source[0]+(l+al)*Math.cos(angle)-(f+af)*Math.sin(angle),s.source[1]+h+ah,s.source[2]-((l+al)*Math.sin(angle)+(f+af)*Math.cos(angle))];
            for(let axis=0;axis<3;axis++)expect(Math.abs(s.origin[axis]-expected[axis])).toBeLessThan(0.75);
        }
        expect(origins.slice(1).map((s:any,i:number)=>s.tick-origins[i].tick)).toEqual(Array(origins.length-1).fill(12));
    }
},30000);

test("same-type legacy vat preserves country veteran production and obeys its own player-ordered rally",()=>{
    const r=run("vat-rally-veteran");check(r,[origin,free("VAT")]);
    expect(r.rally).toEqual([32,25]);expect(r.start).not.toEqual(r.rally);
    expect(r.end).toEqual(r.rally);expect([r.paidRank,r.cloneRank]).toEqual([1,1]);
});
test("normal country without a veteran SCOUT keeps both rookies while its vat still obeys rally",()=>{
    const r=run("vat-rally-rookie");check(r,[origin,free("VAT")]);
    expect(r.rally).toEqual([32,25]);expect(r.end).toEqual(r.rally);
    expect([r.paidRank,r.cloneRank]).toEqual([0,0]);
});
test("ClonedAs uses the issuing vat's rally but does not copy rank from a different paid type",()=>{
    const r=run("vat-rally-substitute");check(r,[origin,free("VAT","ALTINF")]);
    expect(r.rally).toEqual([32,25]);expect(r.end).toEqual(r.rally);
    expect([r.paidRank,r.cloneRank]).toEqual([1,0]);
});
test("an explicitly named plain clone facility does not use an unrelated vat's rally or legacy production bonus",()=>{
    const r=run("explicit-rank-control");check(r,[origin,free("CUSTOM")]);
    expect(r.rally).toEqual([32,25]);expect(r.end).toEqual(r.start);expect(r.end).not.toEqual(r.rally);
    expect([r.paidRank,r.cloneRank]).toEqual([1,0]);
});

test("an outlined custom clone source cannot kick a unit outside a complete adjacent blockade",()=>{
    const r=run("custom-blocked");check(r,[origin]);
    expect(r.positions).toEqual([[25,29]]);
});
test("a custom clone source uses the actual free neighboring cell inside its decorative outline",()=>{
    const r=run("custom-one-exit");check(r,[origin,free("CUSTOM")]);
    expect(r.positions).toEqual([[25,29],[31,32]]);
});
