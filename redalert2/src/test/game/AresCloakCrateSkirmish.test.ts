import {expect,test} from "bun:test";
import {PowerupType} from "@/game/type/PowerupType";
import {runCloakCrate,type StealthTag,type StealthProfile} from "../helpers/AresStealthScenarios";

const cases:[StealthTag,StealthTag,StealthProfile,boolean,boolean][]=[
    ["no","yes","ordinary",false,false],["yes","no","ordinary",true,false],
    ["omitted","omitted","ordinary",true,true],["malformed","malformed","ordinary",true,true],
    ["no","no","npatch",true,true],["no","no","phobos",true,true],["no","no","mixed",true,true],
];
for(const [picker,near,profile,self,neighbor] of cases)test(`Ares Cloakable.Allowed crate ${picker}/${near}/${profile}`,()=>{
    const r=runCloakCrate(picker,near,profile);
    expect(r.before.picker.active).toBe(false);expect(r.before.near.active).toBe(false);
    expect(r.pickups).toHaveLength(1);expect(r.pickups[0].source).toBe(r.before.picker.id);
    expect(r.pickups[0].type).toBe(self?PowerupType.Cloak:PowerupType.Money);
    expect(r.pickups[0].tile).toEqual(r.cell);expect(r.after.picker.tile).toEqual(r.cell);
    // Native fallback reuses existing Money rule and additive RNG. The
    // ordinary profile explicitly authors a zero additive maximum.
    expect(r.after.credits-r.before.credits).toBe(self?0:460);
    expect(r.after.picked-r.before.picked).toBe(1);expect(r.removed).toBe(true);
    expect(r.after.pickerTrait).toBe(self);expect(r.after.picker.active).toBe(self);
    expect(r.after.nearTrait).toBe(neighbor);expect(r.after.near.active).toBe(neighbor);
    expect(r.after.otherCredits).toBe(r.before.otherCredits);
    expect(r.after.picker.id).toBe(r.before.picker.id);expect(r.after.near.id).toBe(r.before.near.id);
    expect(r.after.picker.hp).toBe(r.before.picker.hp);expect(r.after.near.hp).toBe(r.before.near.hp);
    console.log("ARES_STEALTH_CRATE "+JSON.stringify({picker,near,profile,r}));
},30000);
