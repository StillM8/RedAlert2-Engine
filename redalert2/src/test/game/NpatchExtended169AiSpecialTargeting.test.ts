import { expect,test } from "bun:test";
import { startNpatchAiSpecialTargetScenario } from "@/test/helpers/NpatchAiSpecialTargetScenario";
function strike(...args:Parameters<typeof startNpatchAiSpecialTargetScenario>){
    const g=startNpatchAiSpecialTargetScenario(...args);
    try{
        const pre=g.read();
        expect(pre.power.hp).toBe(1000);expect(pre.guard.hp).toBe(1000);
        g.runOfficer();
        for(let i=0;i<1575&&!g.read().strikes.length;i++)g.step();
        const s=g.read();
        expect(s.visible).toContain(s.power.id);expect(s.visible).toContain(s.guard.id);
        expect(s.launches).toHaveLength(1);expect(s.strikes).toHaveLength(1);
        expect(s.launches[0].tile).toEqual(s.strikes[0].tile);
        expect(s.strikes[0].warhead).toBe("STORMWH");
        expect(s.strikes[0].tick).toBeGreaterThan(s.launches[0].tick);
        return s;
    }finally{g.dispose();}
}
function expected(s:ReturnType<typeof strike>,target:"power"|"guard"){
    expect(s.launches[0].tile).toEqual(s[target].tile);
    expect(s[target].hp).toBe(969);
    expect(s[target==="power"?"guard":"power"].hp).toBe(1000);
}
test("stock offensive officer uses its existing power-category preference",()=>{
    expected(strike("none","normal",1,2),"power");
});
test("F13 special weights override category characteristics from the medium triplet slot",()=>{
    expected(strike("extended-169","normal",1,2),"guard");
});
test("hard/medium/easy select their own table column and all three special slots",()=>{
    expected(strike("extended-169","brutal",2,1),"guard");
    expected(strike("extended-169","normal",1,2),"guard");
    expected(strike("extended-169","easy",1,3),"guard");
});
test("selector zero, >=4, missing or malformed triplet retain automatic scoring",()=>{
    for(const args of [["extended-169","normal",0,4],["extended-169","normal",4,0],
        ["extended-169","normal",undefined,undefined],
        ["extended-169","normal",1,2,["bad","bad","10,10,400"]],
        ["extended-169","normal",1,2,[]]] as Parameters<typeof startNpatchAiSpecialTargetScenario>[]){
        expected(strike(...args),"power");
    }
});
test("explicit zero table weight overrides the normal category and special values choose the real eligible object inside a shared cluster",()=>{
    expected(strike("extended-169","normal",1,0,["0,0,0",undefined,undefined]),"guard");
    expected(strike("extended-169","normal",1,2,undefined,true),"guard");
});

test("a later cheaper-weighted candidate in the same bucket cannot displace the special incumbent",()=>{
    expected(strike("extended-169","normal",1,2,["400,400,400","200,200,200",undefined],true),"power");
});

test("malformed special-two independently falls back to automatic while special-one still applies",()=>{
    expected(strike("extended-169","normal",1,2,["10,10,400","bad","10,10,400"]),"guard");
});
