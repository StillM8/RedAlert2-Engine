import { expect,test } from "bun:test";
import { startNpatchTrueConversionScenario } from "@/test/helpers/NpatchTrueConversionScenario";

function convert(...args:Parameters<typeof startNpatchTrueConversionScenario>){
    const g=startNpatchTrueConversionScenario(...args);
    g.selectAndGroup();
    const before=g.read();
    g.deploy();
    for(let i=0;i<60&&!g.read().forms.length&&!g.read().deployed&&!g.read().denials.length;i++)g.step();
    const after=g.read();
    return {g,before,after};
}
test("F01: actual deploy changes the registered vehicle type and preserves bounded physical/owner/player state",()=>{
    const {g,before,after}=convert("extended-169",true);
    try{
        expect(before.type).toBe("VAN");
        expect(before.targetAvailable).toBe(false);
        expect(before.targetPrereq).toBe(false);
        expect(after.type).toBe("ALTFORM");
        expect(after.owner).toBe(before.owner);
        expect(after.health).toBe(before.health);
        expect([before.hp,after.hp,after.maxHp]).toEqual([100,200,400]);
        expect(after.purchase).toBe(before.purchase);
        expect(after.credits).toBe(before.credits);
        expect(after.world).toEqual(before.world);
        expect(after.direction).toBe(before.direction);
        expect(after.selected).toEqual([after.id]);
        expect(after.group).toEqual([after.id]);
        expect(after.owned.slice().sort()).toEqual(before.owned.map(id=>id===before.id?after.id:id).sort());
        expect(after.firstDisposed).toBe(true);
        expect(after.firstPresent).toBe(false);
        expect(after.firstReplacedBy).toBe(after.id);
        expect(after.forms).toHaveLength(1);
        expect(after.deployEvents[0].sound).toBe("TestForwardSound");
        expect(after.weapon).toBe("TestNew");
        // The alternate does not automatically inherit reverse deployment.
        g.deploy();for(let i=0;i<10;i++)g.step();
        expect(g.read().type).toBe("ALTFORM");
        // Actual alternate weapon damage, not a mere image swap.
        g.attack();for(let i=0;i<80&&!g.read().shots.length;i++)g.step();
        expect(g.read().shots[0].weapon).toBe("TestNew");
        expect(g.read().targetHp).toBe(987);
    }finally{g.dispose();}
});
test("explicit reciprocal form converts back on the next normal Deploy command; rank and elite weapon retained",()=>{
    const {g,before,after}=convert("extended-169",true,true,"ALTFORM",true,"","",true);
    try{
        expect(before.rank).toBe(2);
        expect(after.rank).toBe(2);
        expect(after.xp).toBe(before.xp);
        expect(after.weapon).toBe("TestNewElite");
        g.deploy();for(let i=0;i<60&&g.read().forms.length<2;i++)g.step();
        const back=g.read();
        expect(back.type).toBe("VAN");
        expect(back.rank).toBe(2);
        expect(back.health).toBe(before.health);
        expect(back.hp).toBe(100);
        expect(back.credits).toBe(before.credits);
        expect(back.purchase).toBe(before.purchase);
        expect(back.selected).toEqual([back.id]);
        expect(back.group).toEqual([back.id]);
        expect(back.owned.slice().sort()).toEqual(before.owned.map(id=>id===before.id?back.id:id).sort());
        expect(back.forms).toHaveLength(2);
        expect(back.deployEvents.map(e=>e.sound)).toEqual(["TestForwardSound","TestBackSound"]);
    }finally{g.dispose();}
});
test("ordinary simple deployment remains a same-object toggle when scope or required flag is absent",()=>{
    for(const args of [["none",true],["extended-169",false],["extended-169",undefined],
        ["extended-169",true,false,"ALTFORM",false]] as const){
        const {g,before,after}=convert(...args);
        try{
            expect(after.type).toBe("VAN");
            expect(after.id).toBe(before.id);
            expect(after.deployed).toBe(true);
            expect(after.forms).toEqual([]);
        }finally{g.dispose();}
    }
});
test("invalid or wrong-category registered target is denied without changing source",()=>{
    for(const target of ["UNREGISTERED","DEPOT",""]){
        const {g,before,after}=convert("extended-169",true,false,target);
        try{
            expect(after.type).toBe("VAN");
            expect(after.id).toBe(before.id);
            expect(after.deployed).toBe(false);
            expect(after.denials).toHaveLength(1);
            expect(after.denials[0].code).toBe("UNRESOLVED_DEPLOY_TARGET");
            expect(after.owned).toEqual(before.owned);
        }finally{g.dispose();}
    }
});
test("unknown native animation/facing semantics and unsuitable destination conditions fail closed",()=>{
    for(const [source,target] of [
        ["DeployingAnim=TESTANIM",""],["DeployingFacing=3",""],
        ["","SpeedType=Float"],["Passengers=1",""],
    ]){
        const {g,before,after}=convert("extended-169",true,false,"ALTFORM",true,source,target);
        try{
            expect(after.type).toBe("VAN");
            expect(after.id).toBe(before.id);
            expect(after.deployed).toBe(false);
            expect(after.forms).toEqual([]);
            expect(after.denials.length).toBeGreaterThan(0);
        }finally{g.dispose();}
    }
});

test("exact Phobos opt-in alone retains simple conversion, but a live powered named effect refuses unsafe state transfer",()=>{
    const plain=convert("extended-169",true,false,"ALTFORM",true,"","",false,"empty");
    try{
        expect(plain.after.type).toBe("ALTFORM");expect(plain.after.namedEffects).toBeNull();
    }finally{plain.g.dispose();}
    const guarded=convert("extended-169",true,false,"ALTFORM",true,"","",false,"active");
    try{
        expect(guarded.before.namedEffects.times[0].online).toBe(true);
        expect(guarded.after.id).toBe(guarded.before.id);expect(guarded.after.type).toBe("VAN");
        expect(guarded.after.purchase).toBe(guarded.before.purchase);expect(guarded.after.credits).toBe(guarded.before.credits);
        expect(guarded.after.owned).toEqual(guarded.before.owned);expect(guarded.after.forms).toEqual([]);
        expect(guarded.after.denials).toHaveLength(1);expect(guarded.after.namedEffects).toEqual(guarded.before.namedEffects);
    }finally{guarded.g.dispose();}
});
