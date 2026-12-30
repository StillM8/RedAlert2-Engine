import {expect,test} from "bun:test";
import {runDeployedCloak,type StealthTag,type StealthProfile} from "../helpers/AresStealthScenarios";

const cases:[StealthTag,StealthProfile,boolean,boolean][]=[
    ["yes","ordinary",false,false],["omitted","ordinary",true,true],["no","ordinary",true,true],
    ["malformed","ordinary",true,true],["yes","npatch",false,true],["yes","phobos",false,true],["yes","mixed",false,true],
];
for(const [tag,profile,initial,undeployed] of cases)test(`Ares deployed cloak ${tag} / ${profile}: actual infantry deploy/undeploy/redeploy`,()=>{
    const r=runDeployedCloak(tag,profile);
    expect(r.initial.deployed).toBe(false);expect(r.initial.active).toBe(initial);
    expect(r.deployed.deployed).toBe(true);expect(r.deployed.active).toBe(true);
    expect(r.undeployed.deployed).toBe(false);expect(r.undeployed.active).toBe(undeployed);
    expect(r.redeployed.deployed).toBe(true);expect(r.redeployed.active).toBe(true);
    expect(r.deployEvents.map(e=>e.deployed)).toEqual([true,false,true]);
    expect(r.events.map(e=>e.active)).toEqual(undeployed?[true]:[true,false,true]);
    expect(r.deployEvents.every(e=>e.id===r.initial.id)).toBe(true);
    for(const row of [r.deployed,r.undeployed,r.redeployed]){
        expect(row.id).toBe(r.initial.id);expect(row.hp).toBe(r.initial.hp);expect(row.spawned).toBe(true);expect(row.tile).toEqual(r.initial.tile);
    }
    console.log("ARES_STEALTH_DEPLOY "+JSON.stringify({tag,profile,r}));
},30000);
