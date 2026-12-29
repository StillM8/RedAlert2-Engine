import { describe,test,expect } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { CrateRules, DEFAULT_RANDOM_CRATE_MONEY } from "@/game/rules/CrateRules";

describe("Ares RandomCrateMoney range",()=>{
    test("ordinary omission restores retail's fixed additive range, even after an authored override",()=>{
        const rules=new CrateRules();
        expect(rules.randomCrateMoney).toBe(DEFAULT_RANDOM_CRATE_MONEY);
        const authored=new IniSection("CrateRules");
        authored.set("RandomCrateMoney","0");
        rules.readIni(authored);
        expect(rules.randomCrateMoney).toBe(0);
        rules.readIni(new IniSection("CrateRules"));
        expect(rules.randomCrateMoney).toBe(900);
    });
    test("accepts valid integer bounds case-insensitively, including zero and one",()=>{
        for(const input of [0,1,73,1234,2147483647]){
            const section=new IniSection("CrateRules");section.set("randomcratemoney",String(input));
            expect(new CrateRules().readIni(section).randomCrateMoney).toBe(input);
        }
    });
    test("malformed, fractional, negative or overflowing ranges use a safe default",()=>{
        for(const input of ["nonsense","-1","1.5","Infinity","2147483648","9007199254740992"]){
            const section=new IniSection("CrateRules");section.set("RandomCrateMoney",input);
            expect(new CrateRules().readIni(section).randomCrateMoney).toBe(900);
        }
    });
});
