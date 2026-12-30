import {expect,test} from "bun:test";
import {runPoweredCloak,type StealthTag,type StealthProfile} from "../helpers/AresStealthScenarios";

const cases:[StealthTag,StealthProfile,boolean][]=[
    ["yes","ordinary",false],["no","ordinary",true],["omitted","ordinary",true],["malformed","ordinary",true],
    ["yes","npatch",true],["yes","phobos",true],["yes","mixed",true],
];
for(const [tag,profile,staysCloaked] of cases)test(`Ares powered cloak ${tag} / ${profile}: paid producer sale and recovery`,()=>{
    const r=runPoweredCloak(tag,profile);
    expect(r.initial.active).toBe(true);expect(r.initial.powered).toBe(true);expect(r.initial.low).toBe(false);
    expect(r.low.powered).toBe(false);expect(r.low.low).toBe(true);expect(r.low.active).toBe(staysCloaked);
    expect(r.eventsAfterLoss).toEqual(staysCloaked?[true]:[true,false]);
    expect(r.restored.powered).toBe(true);expect(r.restored.low).toBe(false);expect(r.restored.active).toBe(true);
    expect(r.events.map(e=>e.active)).toEqual(staysCloaked?[true]:[true,false,true]);
    expect(r.restored.id).toBe(r.initial.id);expect(r.restored.hp).toBe(r.initial.hp);expect(r.low.hp).toBe(r.initial.hp);
    expect(r.restored.tile).toEqual(r.initial.tile);expect(r.restored.spawned).toBe(true);
    expect(r.paid.newId).not.toBe(r.paid.oldId);expect(r.paid.purchaseValue).toBe(100);expect(r.paid.after).toBe(r.paid.before-100);expect(r.paid.queue).toBe(0);
    console.log("ARES_STEALTH_POWER "+JSON.stringify({tag,profile,r}));
},30000);
