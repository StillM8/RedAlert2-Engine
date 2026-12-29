import {describe,test,expect} from "bun:test";
import {IniSection} from "@/data/IniSection";
import {parseAresSelfHealingRules,parseAresCrushRules} from "@/extensions/ares/AresTechnoUnitRules";
import {selfHealingSkirmish} from "../helpers/AresSelfHealingCadence";

const parse=(keys:Record<string,string>)=>{const s=new IniSection("RECOVER");for(const [k,v] of Object.entries(keys))s.set(k,v);return parseAresSelfHealingRules(s);};
const all=(x:number)=>({rookie:x,veteran:x,elite:x});
describe("Ares SelfHealing.Max finite percent spelling only",()=>{
    test("shared decimal and percentage spellings, case/space and explicit zero",()=>{
        for(const [value,want] of [["0.6",.6],["60%",.6],["60 %",.6],[" +60% ",.6],["6e1%",.6],
            ["12.5%",.125],[".6%",.006],["0%",0],["-20%",-.2],["150%",1.5],["0x1",1],["60",60]] as const)
            expect(parse({"sELFHealing.mAX":value}).max).toEqual(all(want));
    });
    test("malformed and missing entries still fall back, rank override precedence retained",()=>{
        expect(parse({}).max).toEqual(all(1));
        for(const invalid of [""," ","%","60%%","60%junk","junk60%","NaN%","Infinity%","1e309%","0x30%","--60%","60 % %"])
            expect(parse({"SelfHealing.Max":invalid}).max).toEqual(all(1));
        const common={"SelfHealing.Max":"50%","SelfHealing.RookieMax":"60%","SelfHealing.VeteranMax":"70%","SelfHealing.EliteMax":"80%"};
        expect(parse(common).max).toEqual({rookie:.6,veteran:.7,elite:.8});
        expect(parse({...common,"SelfHealing.VeteranMax":"bad%","SelfHealing.EliteMax":"0%"}).max).toEqual({rookie:.6,veteran:.5,elite:0});
    });
    test("does not broaden amount, rate, combat delay, or other promotable field parsing",()=>{
        const s=new IniSection("RECOVER");
        for(const [k,v] of Object.entries({"SelfHealing.Amount":"8%","SelfHealing.Rate":"10%","SelfHealing.CombatDelay":"75%",
            "SelfHealing.Max":"60%","CrushDamage":"50%"}))s.set(k,v);
        const healing=parseAresSelfHealingRules(s);expect(healing.amount).toEqual(all(1));expect(healing.rate).toBeUndefined();
        expect(healing.combatDelay).toBe(0);expect(healing.max).toEqual(all(.6));expect(parseAresCrushRules(s).damage).toEqual(all(0));
    });
    test("actual authored 60% exactly matches .6 cap and global pulse",()=>{
        const fraction=selfHealingSkirmish("cap",{Max:"0.6"}),percent=selfHealingSkirmish("cap",{Max:"60%"});
        expect(percent).toEqual(fraction);expect(percent.final).toEqual([121,121]);
        expect(percent.events.map(e=>[e.index,e.tick,e.hp])).toEqual([[0,0,108],[1,15,100],[0,90,116],[1,90,108],[0,180,121],[1,180,116],[1,270,121]]);
    });
    test("actual placed veteran and elite independently honor percent override caps",()=>{
        const fraction=selfHealingSkirmish("rank",{Max:"0.5",VeteranMax:"0.6",EliteMax:"0.55"}),
            percent=selfHealingSkirmish("rank",{Max:"50%",VeteranMax:"60%",EliteMax:"55%"});
        expect(percent).toEqual(fraction);expect(percent.ranks).toEqual([1,2]);expect(percent.final).toEqual([121,111]);
        expect(percent.events.map(e=>[e.index,e.tick,e.hp])).toEqual([[0,0,107],[1,15,100],[0,90,114],[1,90,109],[0,180,121],[1,180,111]]);
    });
    test("actual rookie override and invalid rank fallback retain correct caps",()=>{
        const rookie=selfHealingSkirmish("cap",{Max:"50%",RookieMax:"60 %"});
        expect(rookie.max).toEqual({rookie:.6,veteran:.5,elite:.5});expect(rookie.final).toEqual([121,121]);
        const invalidRank=selfHealingSkirmish("rank",{Max:"60%",VeteranMax:"oops%",EliteMax:"55%"});
        expect(invalidRank.max).toEqual({rookie:.6,veteran:.6,elite:.55});expect(invalidRank.final).toEqual([121,111]);
    });
    test("actual missing and malformed spelling preserve fallback and healing events",()=>{
        const missing=selfHealingSkirmish("cap",{Max:null}),invalid=selfHealingSkirmish("cap",{Max:"60%junk"});
        expect(invalid).toEqual(missing);expect(missing.max).toEqual(all(1));expect(missing.final).toEqual([132,124]);
    });
    test("actual zero, negative and over-100 percent preserve existing cap clamp",()=>{
        for(const [percentage,fraction,want] of [["0%","0",[100,100]],["-20%","-.2",[100,100]],["150%","1.5",[200,200]]] as const){
            const a=selfHealingSkirmish("zero-rate",{Max:percentage}),b=selfHealingSkirmish("zero-rate",{Max:fraction});
            expect(a).toEqual(b);expect(a.final).toEqual(want);
        }
    });
});
