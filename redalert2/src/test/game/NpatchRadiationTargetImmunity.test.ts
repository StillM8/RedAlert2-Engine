import {expect,test} from "bun:test";
import {runNpatchRadiationTargetImmunity,type RadiationTargetCase} from "../helpers/NpatchRadiationTargetImmunity";

for(const secondary of [false,true])test("#169 B92 radiation immune direct order refuses without movement or alternate, secondary="+secondary,()=>{
    const r=runNpatchRadiationTargetImmunity({immune:true,secondary});
    expect(r.rejected).toBe(true);
    expect(r.valid).toBe(false);
    expect(r.noAction).toBe(true);
    expect(r.initial).toBe(500);
    expect(r.after).toBe(500);
    expect(r.shots).toEqual([]);
    expect(r.start).toEqual(r.end);
    expect(r.tasks).toBe(false);
    expect(r.moving).toBe(false);
    expect(r.hasAmmoTrait).toBe(false);
},30000);

const controls:[string,RadiationTargetCase,string,number][]=[
    ["susceptible infantry admits the radiation primary",{secondary:true},"Probe",475],
    ["radiation immune infantry admits a nonradiation primary",{immune:true,nonRadiation:true},"Probe",475],
    ["unselected stock retains its ineffective primary emission",{immune:true,secondary:true,stock:true},"Probe",500],
    ["mixed profile retains its ineffective primary emission",{immune:true,secondary:true,mixed:true},"Probe",500],
    ["ForceAttack remains on the existing route",{immune:true,secondary:true,force:true},"Probe",500],
    ["unsupported wheel source remains on the existing route",{immune:true,secondary:true,wheel:true},"Probe",500],
    ["an otherwise invalid primary retains ordinary secondary selection",{immune:true,secondary:true,primaryArmorInvalid:true},"Fallback",489],
];
for(const [name,config,weapon,hp] of controls)test("#169 B92 held control: "+name,()=>{
    const r=runNpatchRadiationTargetImmunity(config);
    expect(r.rejected).toBe(false);
    expect(r.valid).toBe(true);
    expect(r.noAction).toBe(false);
    expect(r.initial).toBe(500);
    expect(r.shots.map(s=>s.weapon)).toEqual([weapon]);
    expect(r.after).toBe(hp);
},30000);

test("#169 B92 passive acquisition retains existing ineffective primary emission",()=>{
    const r=runNpatchRadiationTargetImmunity({immune:true,secondary:true,passive:true});
    expect(r.initial).toBe(500);
    expect(r.shots.map(s=>s.weapon)).toEqual(["Probe"]);
    expect(r.after).toBe(500);
},30000);
