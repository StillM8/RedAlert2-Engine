import { expect, test } from "bun:test";
import { startNpatchCloakSoundScenario, type CloakSoundSettings } from "@/test/helpers/NpatchCloakSoundScenario";

function trial(settings:CloakSoundSettings, expected:string[], edition:"none"|"extended-169"="extended-169") {
    const g = startNpatchCloakSoundScenario(settings,edition);
    try {
        g.step(45);
        const pre = g.read();
        expect(pre.hitPoints).toBe(1000);
        g.attack();
        for (let i=0;i<150&&g.read().hitPoints===1000;i++)g.step();
        expect(g.read().hitPoints).toBe(990);
        g.step(50);
        const s = g.read();
        const events = s.events.map(e => e.active);
        expect(events).toEqual(settings.cloakable===false?[]:settings.silentFire?[true]:[true,false,true]);
        const channels=s.audio.filter(c=>c.target===s.id && (c.id.startsWith("TEST") || c.id==="NavalUnitEmerge"));
        expect(channels.map(c=>c.id)).toEqual(expected);
        expect(channels.map(c=>c.tick)).toEqual(s.events.map(e=>e.tick));
        expect(channels.every(c=>c.channel===s.effectChannel && c.volume===1 && c.loops===0)).toBe(true);
    }finally{g.dispose();}
}
test("per-unit cloak and decloak event select distinct effect IDs across fire and recloak",()=>{
    trial({cloak:"TEST_IN",decloak:"TEST_OUT",globalCloak:"TEST_GLOBAL",globalDecloak:"TEST_GOUT"},
        ["TEST_IN","TEST_OUT","TEST_IN"]);
});
test("per-unit and global overrides fall back independently; emerging without global DecloakSound reuses global CloakSound",()=>{
    trial({cloak:"TEST_IN",globalCloak:"TEST_GLOBAL",globalDecloak:"TEST_GOUT"},["TEST_IN","TEST_GOUT","TEST_IN"]);
    trial({decloak:"TEST_OUT",globalCloak:"TEST_GLOBAL"},["TEST_GLOBAL","TEST_OUT","TEST_GLOBAL"]);
    trial({globalCloak:"TEST_GLOBAL"},["TEST_GLOBAL","TEST_GLOBAL","TEST_GLOBAL"]);
    trial({},["NavalUnitEmerge","NavalUnitEmerge","NavalUnitEmerge"]);
});
test("sound tags do not grant cloak and firing without decloaking produces no second transition or sound",()=>{
    trial({cloakable:false,cloak:"TEST_IN",decloak:"TEST_OUT"},[]);
    trial({silentFire:true,cloak:"TEST_IN",decloak:"TEST_OUT"},["TEST_IN"]);
});
test("the existing Ares route remains unchanged when #169 is not selected",()=>{
    trial({cloak:"TEST_IN",decloak:"TEST_OUT"},["TEST_IN","TEST_OUT","TEST_IN"],"none");
});

test("#169 emerging without AudioVisual.DecloakSound falls back to AudioVisual.CloakSound, not a lookalike General key",()=>{
    trial({globalCloak:"TEST_CLOAK",otherSectionDecloak:"TEST_WRONG"},["TEST_CLOAK","TEST_CLOAK","TEST_CLOAK"]);
    trial({globalCloak:"TEST_CLOAK",otherSectionDecloak:"TEST_WRONG",globalDecloak:"TEST_RIGHT"},["TEST_CLOAK","TEST_RIGHT","TEST_CLOAK"]);
    trial({globalCloak:"TEST_CLOAK",otherSectionDecloak:"TEST_WRONG"},["TEST_CLOAK","TEST_WRONG","TEST_CLOAK"],"none");
});
