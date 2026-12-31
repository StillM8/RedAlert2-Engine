import {expect,test} from "bun:test";
import {runCloakStop,type StealthTag,type StealthProfile} from "../helpers/AresStealthScenarios";

const cases:[StealthTag,StealthProfile,boolean,boolean,("none"|"cursor"|"conversion")?][]=[
    ["yes","ordinary",true,false],["no","ordinary",true,true],["omitted","ordinary",true,true],
    ["malformed","ordinary",true,true],["list","ordinary",true,true],["yes","npatch",true,true],["yes","phobos",true,true],
    ["yes","mixed",true,true],["yes","ordinary",false,false],
    ["yes","ordinary",true,false,"cursor"],["yes","ordinary",true,true,"conversion"],
];
for(const [tag,profile,selfCloak,movingCloaked,extra="none"] of cases)test(`Ares CloakStop ${tag} / ${profile} / base cloak ${selfCloak} / ${extra}`,()=>{
    const r=runCloakStop(tag,profile,selfCloak,extra);
    expect(r.parsedStop).toBe(tag==="yes"?true:tag==="no"?false:undefined);
    expect(r.hasUnrelatedUnitPayload).toBe(false);expect(r.hasUnrelatedTiberiumTrait).toBe(false);
    expect(r.initial.active).toBe(selfCloak);expect(r.initial.moving).toBe(false);
    expect(r.moving.every(row=>row.active===movingCloaked)).toBe(true);
    expect(r.arrival.tile).toEqual([26,22]);expect(r.arrival.moving).toBe(false);expect(r.arrival.tasks).toBe(false);
    expect(r.settled.active).toBe(selfCloak);expect(r.settled.id).toBe(r.initial.id);expect(r.settled.hp).toBe(r.initial.hp);
    expect(r.hasCloakTrait).toBe(selfCloak);expect(r.events.map(e=>e.active)).toEqual(selfCloak?movingCloaked?[true]:[true,false,true]:[]);
    console.log("ARES_STEALTH_MOVE "+JSON.stringify({tag,profile,selfCloak,extra,r}));
},30000);

for(const [tag,profile,selfCloak,movingCloaked,extra="none"] of cases)test(`Ares Wheel CloakStop ${tag} / ${profile} / base cloak ${selfCloak} / ${extra}`,()=>{
    const r=runCloakStop(tag,profile,selfCloak,extra,true);
    expect(r.parsedStop).toBe(tag==="yes"?true:tag==="no"?false:undefined);
    expect(r.hasUnrelatedUnitPayload).toBe(false);expect(r.hasUnrelatedTiberiumTrait).toBe(false);
    expect(r.initial.active).toBe(selfCloak);expect(r.initial.moving).toBe(false);
    expect(r.moving.every(row=>row.active===movingCloaked)).toBe(true);
    expect(r.arrival.tile).toEqual([26,22]);expect(r.arrival.moving).toBe(false);expect(r.arrival.tasks).toBe(false);
    expect(r.settled.active).toBe(selfCloak);expect(r.settled.id).toBe(r.initial.id);expect(r.settled.hp).toBe(r.initial.hp);
    expect(r.hasCloakTrait).toBe(selfCloak);expect(r.events.map(e=>e.active)).toEqual(selfCloak?movingCloaked?[true]:[true,false,true]:[]);
    console.log("ARES_STEALTH_WHEEL_MOVE "+JSON.stringify({tag,profile,selfCloak,extra,r}));
},30000);
