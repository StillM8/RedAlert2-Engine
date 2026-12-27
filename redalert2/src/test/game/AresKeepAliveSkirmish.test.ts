import { describe, expect, test } from "bun:test";
import { keepAliveSkirmish } from "../helpers/AresKeepAliveSkirmish";
describe("Ares 3.0 Short Game and KeepAlive events", () => {
    test("ordinary scoring building counts for 87/88 without an explicit key", () => {
        const s=keepAliveSkirmish("", "");
        expect(s.pre.events).toEqual([false,false]);
        expect(s.afterInfantry.lost).toBe(false);
    });
    test("explicitly excluded building cannot save its house; marked infantry can until it dies", () => {
        const s=keepAliveSkirmish("KeepAlive=no","KeepAlive=yes");
        expect(s.pre.events).toEqual([false,true]);
        expect(s.afterBase).toEqual({lost:false,events:[false,true],unit:true,building:true});
        expect(s.afterInfantry).toEqual({lost:true,events:[true,true],ended:true,attackerWon:true});
    });
    for(const tags of ["DontScore=yes","Insignificant=yes","KeepAlive=no"]) {
        test("base vehicle always prevents defeat even when explicitly excluded; loses after it dies: "+tags,()=>{
            const s=keepAliveSkirmish(tags,"");
            expect(s.pre).toEqual({lost:false,events:[true,true]});
            expect(s.afterBase.lost).toBe(true);
            expect(s.afterInfantry.attackerWon).toBe(true);
        });
    }
    test("explicit opt-in overrides both stock exclusion flags",()=>{
        const s=keepAliveSkirmish("DontScore=yes\nInsignificant=yes\nKeepAlive=yes","");
        expect(s.afterBase).toEqual({lost:false,events:[false,false],unit:true,building:true});
        expect(s.afterInfantry.lost).toBe(false);
    });
    test("ordinary non-short game does not require a KeepAlive unit",()=>{
        const s=keepAliveSkirmish("KeepAlive=no","",false);
        expect(s.afterBase.lost).toBe(false);
    });
});
