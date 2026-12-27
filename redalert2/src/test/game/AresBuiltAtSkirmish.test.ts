import {expect,test} from "bun:test";
import {builtAtSkirmish as run} from "../helpers/AresBuiltAtSkirmish";
test("an ordinary non-listed factory does not unlock a specifically located product",()=>{
    const r=run("BuiltAt=FIELD",["DEPOT"]);
    expect(r.visible).toBe(false);expect(r.queued).toBe(0);expect(r.paid).toBe(0);expect(r.productions).toEqual([]);
});
test("a legal non-primary named facility actually delivers the unit, not the ordinary primary",()=>{
    const r=run("BuiltAt=FIELD");
    expect(r.currentPrimary).toBe("DEPOT");expect(r.visible).toBe(true);
    expect(r.queued).toBe(1);expect(r.paid).toBe(100);
    expect(r.productions.map(p=>p.factory)).toEqual(["FIELD"]);
});
test("the same named restriction also applies to a non-explicit factory",()=>{
    const r=run("BuiltAt=FIELD",["DEPOT","FIELD"],[]);
    expect(r.currentPrimary).toBe("DEPOT");expect(r.productions.map(p=>p.factory)).toEqual(["FIELD"]);
});
test("without a list an explicit-only primary cannot deliver ordinary units",()=>{
    const r=run("",["FIELD","DEPOT"],["FIELD"],"FIELD");
    expect(r.currentPrimary).toBe("FIELD");expect(r.productions.map(p=>p.factory)).toEqual(["DEPOT"]);
});
test("when an allowed primary is busy, another allowed facility kicks out the second unit",()=>{
    const r=run("BuiltAt=FIELD,ANNEX",["FIELD","ANNEX"],["FIELD"],"FIELD",2,true);
    expect(r.productions.map(p=>p.factory)).toEqual(["FIELD","ANNEX"]);
    expect(r.productions[1].tick-r.productions[0].tick).toBeLessThan(300);
    expect(r.paid).toBe(200);
});
test("an ordinary product still uses the explicitly selected primary if no factory restriction applies",()=>{
    const r=run("",["DEPOT","FIELD"],[],"FIELD");
    expect(r.currentPrimary).toBe("FIELD");expect(r.productions.map(p=>p.factory)).toEqual(["FIELD"]);
});

test("a wheeled vehicle likewise emerges from its permitted factory, not a primary of the same category",()=>{
    const r=run("BuiltAt=FIELD",["DEPOT","FIELD"],[],"DEPOT",1,false,"vehicle");
    expect(r.visible).toBe(true);
    expect(r.productions.map(p=>p.factory)).toEqual(["FIELD"]);expect(r.paid).toBe(100);
});
test("selling the only named factory cancels the blocked ticket and refunds its actual partial payment",()=>{
    const r=run("BuiltAt=FIELD",["DEPOT","FIELD"],[],"DEPOT",1,false,"infantry",true);
    expect(r.queued).toBe(1);expect(r.productions).toEqual([]);
    expect(r.paid).toBe(0);expect(r.remaining).toBe(0);expect(r.finalPrimary).toBe("DEPOT");
});
test("native primary selection remains stable when a temporary product needs another exit",()=>{
    const r=run("BuiltAt=FIELD");
    expect(r.currentPrimary).toBe("DEPOT");expect(r.finalPrimary).toBe("DEPOT");
});

test("an offline named factory cannot use an ordinary powered factory to charge or deliver its ticket",()=>{
    const r=run("BuiltAt=FIELD",["DEPOT","FIELD"],[],"DEPOT",1,false,"infantry",false,true);
    expect(r.visible).toBe(true);expect(r.queued).toBe(1);expect(r.productions).toEqual([]);
    expect(r.paid).toBe(0);expect(r.remaining).toBe(1);
});
test("case-insensitive list names and <none> retain documented defaults",()=>{
    expect(run("BuiltAt=FiElD").productions.map(p=>p.factory)).toEqual(["FIELD"]);
    expect(run("BuiltAt=<none>",["FIELD","DEPOT"],["FIELD"],"FIELD").productions.map(p=>p.factory)).toEqual(["DEPOT"]);
});
