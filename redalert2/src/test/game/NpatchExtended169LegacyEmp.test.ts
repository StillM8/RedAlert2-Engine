import { expect,test } from "bun:test";
import { npatchLegacyEmpDuration } from "@/extensions/npatch/LegacyEMP";
import { startNpatchLegacyEmpScenario } from "@/test/helpers/NpatchLegacyEmpScenario";

function strike(...args:Parameters<typeof startNpatchLegacyEmpScenario>){
    const g=startNpatchLegacyEmpScenario(...args);
    const before=g.read();
    g.attack();
    for(let i=0;i<80&&!g.read().shots.length;i++)g.stepBlue();
    return {g,before,after:g.read()};
}
test("F03: legacy EMEffect pulse supplies duration without HP damage; movement and attack recover",()=>{
    const {g,before,after}=strike("extended-169","vehicle");
    try{
        expect(after.shots.map(s=>s.weapon)).toEqual(["TestPulse"]);
        expect(after.effects[0].frames).toBe(60);
        expect(after.target.hp).toBe(200);
        expect(after.target.moveDisabled).toBe(true);
        expect(after.target.attackDisabled).toBe(true);
        g.reply();
        for(let i=0;i<10;i++)g.stepAmber();
        expect(g.read().shooterHealth).toBe(200);
        g.move();
        for(let i=0;i<12;i++)g.stepAmber();
        expect(g.read().target.tile).toEqual(before.target.tile);
        for(let i=0;i<100&&g.read().target.remaining>0;i++)g.stepAmber();
        expect(g.read().target.remaining).toBe(0);
        expect(g.read().target.moveDisabled).toBe(false);
        expect(g.read().target.attackDisabled).toBe(false);
        g.reply();
        for(let i=0;i<55&&g.read().shooterHealth===200;i++)g.stepAmber();
        expect(g.read().shooterHealth).toBe(193);
        g.move();
        for(let i=0;i<80;i++)g.stepAmber();
        expect(g.read().target.tile).not.toEqual(before.target.tile);
    }finally{g.dispose();}
});
test("EMPHardened and organic vehicles are unaffected and take no conventional pulse damage",()=>{
    for(const rules of ["EMPHardened=yes","Organic=yes"]){
        const {g,after}=strike("extended-169","vehicle",rules);
        try{
            expect(after.target.hp).toBe(200);
            expect(after.target.remaining).toBe(0);
            expect(after.effects).toEqual([]);
            g.reply();
            for(let i=0;i<50&&g.read().shooterHealth===200;i++)g.stepAmber();
            expect(g.read().shooterHealth).toBe(193);
        }finally{g.dispose();}
    }
});
test("normal versus robotic/cyborg infantry and the documented Powered building switch",()=>{
    for(const [kind,rules,expected] of [
        ["infantry","",0],["infantry","Organic=no",60],["infantry","Cyborg=yes",60],
        ["infantry","Cyborg=yes\nEMPHardened=yes",0],["infantry","JumpJet=yes",60],["infantry","BalloonHover=yes",60],
        ["building","Powered=no\nPower=-10",60],["building","Powered=yes\nPower=10",0],
        ["aircraft","",60],["aircraft","EMPHardened=yes",0],
    ] as const){
        const {g,after}=strike("extended-169",kind,rules);
        try{
            expect(after.target.hp).toBe(200);
            expect(after.effects[0]?.frames??0).toBe(expected);
        }finally{g.dispose();}
    }
});
test("legacy armor and blast falloff scale EMP duration rather than health",()=>{
    const {g,after}=strike("extended-169","vehicle","",true,50);
    try{
        expect(after.target.hp).toBe(200);
        expect(after.witness?.hp).toBe(200);
        expect(after.effects.find(e=>e.object==="target")?.frames).toBe(30);
        expect(after.effects.find(e=>e.object==="witness")?.frames).toBe(22);
    }finally{g.dispose();}
});
test("non-#169 retains existing conventional legacy impact; Ares EMP.Duration is independent",()=>{
    const a=strike("none","vehicle","EMPHardened=yes");
    try{expect(a.after.target.hp).toBe(140);expect(a.after.effects).toEqual([]);}finally{a.g.dispose();}
    const b=strike("extended-169","vehicle","",false,100,false,25);
    try{expect(b.after.target.hp).toBe(140);expect(b.after.effects[0]?.frames).toBe(25);}finally{b.g.dispose();}
});

test("ordinary airborne aircraft crashes on the legacy pulse while a hardened airborne type survives",()=>{
    for(const [rules,hardened] of [["",false],["EMPHardened=yes",true]] as const){
        const {g,before,after}=strike("extended-169","aircraft",rules,false,100,true,0,true);
        try{
            expect(before.target.zone).toBe(1);
            expect(before.target.elevation).toBe(400);
            expect(after.target.hp).toBe(200);
            expect(after.target.crashing).toBe(!hardened);
            for(let i=0;i<65&&!g.read().target.destroyed;i++)g.stepBlue();
            const later=g.read();
            expect(later.target.destroyed).toBe(!hardened);
            expect(later.crashEvents.map(e=>e.type)).toEqual(hardened?[]:["crash","destroy"]);
            if(!hardened)expect(later.crashEvents[0].elevation).toBeGreaterThan(0);
        }finally{g.dispose();}
    }
});
test("legacy duration math does not grant EMP from zero or negative damage/Verses",()=>{
    expect(npatchLegacyEmpDuration(60,0,2,0,.5)).toBe(0);
    expect(npatchLegacyEmpDuration(-60,-1,2,0,.5)).toBe(0);
    expect(npatchLegacyEmpDuration(60,1,2,2,.5)).toBe(30);
});
