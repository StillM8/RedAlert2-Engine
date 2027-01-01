import {YR_ORDINARY_LOW_POWER_POLICY,resolveYrOrdinaryLowPowerPolicy} from "@/game/rules/YrOrdinaryLowPowerPolicy";
import {YR_ORDINARY_AIR_RETURN_POLICY,resolveYrOrdinaryAirReturnPolicy} from "@/game/rules/YrOrdinaryAirReturnPolicy";
import {priorStockTeamWaitIdentity} from "../helpers/StockTeamFullWaitIdentity";
import {YR_ORDINARY_MEDIC_TARGET_POLICY,resolveYrOrdinaryMedicTargetPolicy} from "@/game/rules/YrOrdinaryMedicTargetPolicy";
import {YR_ORDINARY_INFANTRY_PRONE_POLICY,resolveYrOrdinaryInfantryPronePolicy,yrOrdinaryProneDamage} from "@/game/rules/YrOrdinaryInfantryPronePolicy";
import {YR_ORDINARY_BUILDING_REPAIR_FEE_POLICY,resolveYrOrdinaryBuildingRepairFeePolicy} from "@/game/rules/YrOrdinaryBuildingRepairFeePolicy";
import {YR_ORDINARY_INCOME_STARTUP_POLICY,resolveYrOrdinaryIncomeStartupPolicy} from "@/game/rules/YrOrdinaryIncomeStartupPolicy";
import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { Engine } from "@/engine/Engine";
import { IniSourceLoader } from "@/engine/IniSourceLoader";
import { MemArchive } from "@/data/vfs/MemArchive";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { VirtualFileSystem } from "@/data/vfs/VirtualFileSystem";
import { ResourceLayer } from "@/data/vfs/ResourceLayer";
import { Crc32 } from "@/data/Crc32";
import { EngineType } from "@/engine/EngineType";
import { GAME_PROFILES } from "@/engine/GameProfile";
import { readYrAreaArmorBounds, resolveYrOrdinaryAreaArmorPolicy, yrAreaArmorNeutralHouse,
    yrOrdinaryAreaArmorDamage, YR_ORDINARY_AREA_ARMOR_POLICY, type YrAreaArmorProfile } from "@/game/rules/YrOrdinaryAreaArmorPolicy";

import { resolveYrOrdinaryNavalFloatBeachPolicy, YR_ORDINARY_NAVAL_FLOATBEACH_POLICY } from "@/game/rules/YrOrdinaryNavalFloatBeachPolicy";
import { resolveYrOrdinaryNavalRepairFundsPolicy, YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY } from "@/game/rules/YrOrdinaryNavalRepairFundsPolicy";
import { resolveYrOrdinaryAircraftRearmPriorityPolicy, YR_ORDINARY_AIRCRAFT_REARM_PRIORITY_POLICY } from "@/game/rules/YrOrdinaryAircraftRearmPriorityPolicy";
import { resolveYrOrdinaryFactoryPlantResalePolicy, YR_ORDINARY_FACTORY_PLANT_RESALE_POLICY } from "@/game/rules/YrOrdinaryFactoryPlantResalePolicy";
import {resolveYrOrdinaryHospitalTreatmentPolicy,YR_ORDINARY_HOSPITAL_TREATMENT_POLICY} from "@/game/rules/YrOrdinaryHospitalTreatmentPolicy";
import { resolveYrOrdinaryNavalUnnaturalPolicy, YR_ORDINARY_NAVAL_UNNATURAL_POLICY } from "@/game/rules/YrOrdinaryNavalUnnaturalPolicy";

const stock: YrAreaArmorProfile = {id:"yr", engine:EngineType.YurisRevenge, activeEngine:EngineType.YurisRevenge};
test("only explicit selected no-mod legacy Yuri's Revenge admits the independent compatibility marker",()=>{
    expect(resolveYrOrdinaryAreaArmorPolicy(stock,"legacy","none","none")).toBe(YR_ORDINARY_AREA_ARMOR_POLICY);
    for(const profile of [undefined, {...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},
        {...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge}, {...stock,activeMod:"named"},
        {...stock,activeMod:""}, {...stock,activeEngine:EngineType.RedAlert2}, {...stock,extensionRuntime:"ares" as const}])
        expect(resolveYrOrdinaryAreaArmorPolicy(profile,"legacy","none","none")).toBe("legacy");
    expect(resolveYrOrdinaryAreaArmorPolicy(stock,"legacy","extended-169","none")).toBe("legacy");
    expect(resolveYrOrdinaryAreaArmorPolicy(stock,"legacy","none","0.4.0.2")).toBe("legacy");
    expect(resolveYrOrdinaryAreaArmorPolicy(stock,"ares-skirmish-choice","none","none")).toBe("legacy");
});

test("visible FloatBeach mode4 correction has its own mounted stock YR marker and explicit exclusions",()=>{
    expect(resolveYrOrdinaryNavalFloatBeachPolicy(stock,"legacy","none","none")).toBe(YR_ORDINARY_NAVAL_FLOATBEACH_POLICY);
    expect(YR_ORDINARY_NAVAL_FLOATBEACH_POLICY).not.toBe(YR_ORDINARY_AREA_ARMOR_POLICY);
    for(const profile of [undefined, {...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},
        {...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge}, {...stock,activeMod:"named"},
        {...stock,activeMod:""}, {...stock,activeEngine:EngineType.RedAlert2}, {...stock,extensionRuntime:"ares" as const}])
        expect(resolveYrOrdinaryNavalFloatBeachPolicy(profile,"legacy","none","none")).toBe("legacy");
    expect(resolveYrOrdinaryNavalFloatBeachPolicy(stock,"legacy","extended-169","none")).toBe("legacy");
    expect(resolveYrOrdinaryNavalFloatBeachPolicy(stock,"legacy","none","0.4.0.2")).toBe("legacy");
    expect(resolveYrOrdinaryNavalFloatBeachPolicy(stock,"ares-skirmish-choice","none","none")).toBe("legacy");
});

test("ordinary naval full-fee repair has an independent selected-stock YR marker",()=>{
    expect(resolveYrOrdinaryNavalRepairFundsPolicy(stock,"legacy","none","none")).toBe(YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY);
    expect(YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY).not.toBe(YR_ORDINARY_AREA_ARMOR_POLICY);
    expect(YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY).not.toBe(YR_ORDINARY_NAVAL_FLOATBEACH_POLICY);
    for(const profile of [undefined, {...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},
        {...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge}, {...stock,activeMod:"named"},
        {...stock,activeMod:""}, {...stock,activeEngine:EngineType.RedAlert2}, {...stock,extensionRuntime:"ares" as const}])
        expect(resolveYrOrdinaryNavalRepairFundsPolicy(profile,"legacy","none","none")).toBe("legacy");
    expect(resolveYrOrdinaryNavalRepairFundsPolicy(stock,"legacy","extended-169","none")).toBe("legacy");
    expect(resolveYrOrdinaryNavalRepairFundsPolicy(stock,"legacy","none","0.4.0.2")).toBe("legacy");
    expect(resolveYrOrdinaryNavalRepairFundsPolicy(stock,"legacy","extended-169","0.4.0.2")).toBe("legacy");
    expect(resolveYrOrdinaryNavalRepairFundsPolicy(stock,"ares-skirmish-choice","none","none")).toBe("legacy");
});

test("ordinary aircraft rearm priority has an independent selected-stock YR marker",()=>{
    expect(resolveYrOrdinaryAircraftRearmPriorityPolicy(stock,"legacy","none","none")).toBe(YR_ORDINARY_AIRCRAFT_REARM_PRIORITY_POLICY);
    for(const marker of [YR_ORDINARY_AREA_ARMOR_POLICY,YR_ORDINARY_NAVAL_FLOATBEACH_POLICY,YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY])
        expect(YR_ORDINARY_AIRCRAFT_REARM_PRIORITY_POLICY).not.toBe(marker);
    for(const profile of [undefined,{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},
        {...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge},{...stock,activeMod:"named"},
        {...stock,activeMod:""},{...stock,activeEngine:EngineType.RedAlert2},{...stock,extensionRuntime:"ares" as const}])
        expect(resolveYrOrdinaryAircraftRearmPriorityPolicy(profile,"legacy","none","none")).toBe("legacy");
    expect(resolveYrOrdinaryAircraftRearmPriorityPolicy(stock,"legacy","extended-169","none")).toBe("legacy");
    expect(resolveYrOrdinaryAircraftRearmPriorityPolicy(stock,"legacy","none","0.4.0.2")).toBe("legacy");
    expect(resolveYrOrdinaryAircraftRearmPriorityPolicy(stock,"ares-skirmish-choice","none","none")).toBe("legacy");
});

test("ordinary player ground resale has its own mounted stock YR marker and explicit exclusions",()=>{
    expect(resolveYrOrdinaryFactoryPlantResalePolicy(stock,"legacy","none","none")).toBe(YR_ORDINARY_FACTORY_PLANT_RESALE_POLICY);
    for(const marker of [YR_ORDINARY_AREA_ARMOR_POLICY,YR_ORDINARY_NAVAL_FLOATBEACH_POLICY,YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY,YR_ORDINARY_AIRCRAFT_REARM_PRIORITY_POLICY])
        expect(YR_ORDINARY_FACTORY_PLANT_RESALE_POLICY).not.toBe(marker);
    for(const profile of [undefined,{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},
        {...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge},{...stock,activeMod:"named"},
        {...stock,activeMod:""},{...stock,activeEngine:EngineType.RedAlert2},{...stock,extensionRuntime:"ares" as const}])
        expect(resolveYrOrdinaryFactoryPlantResalePolicy(profile,"legacy","none","none")).toBe("legacy");
    expect(resolveYrOrdinaryFactoryPlantResalePolicy(stock,"legacy","extended-169","none")).toBe("legacy");
    expect(resolveYrOrdinaryFactoryPlantResalePolicy(stock,"legacy","none","0.4.0.2")).toBe("legacy");
    expect(resolveYrOrdinaryFactoryPlantResalePolicy(stock,"legacy","extended-169","0.4.0.2")).toBe("legacy");
    expect(resolveYrOrdinaryFactoryPlantResalePolicy(stock,"ares-skirmish-choice","none","none")).toBe("legacy");
});

test("ordinary manual infantry hospital treatment has its own selected stock YR marker",()=>{
    expect(resolveYrOrdinaryHospitalTreatmentPolicy(stock,"legacy","none","none")).toBe(YR_ORDINARY_HOSPITAL_TREATMENT_POLICY);
    for(const marker of [YR_ORDINARY_AREA_ARMOR_POLICY,YR_ORDINARY_NAVAL_FLOATBEACH_POLICY,YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY,
        YR_ORDINARY_AIRCRAFT_REARM_PRIORITY_POLICY,YR_ORDINARY_FACTORY_PLANT_RESALE_POLICY])
        expect(YR_ORDINARY_HOSPITAL_TREATMENT_POLICY).not.toBe(marker);
    for(const profile of [undefined,{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},
        {...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge},{...stock,activeMod:"named"},
        {...stock,activeMod:""},{...stock,activeEngine:EngineType.RedAlert2},{...stock,extensionRuntime:"ares" as const}])
        expect(resolveYrOrdinaryHospitalTreatmentPolicy(profile,"legacy","none","none")).toBe("legacy");
    expect(resolveYrOrdinaryHospitalTreatmentPolicy(stock,"legacy","extended-169","none")).toBe("legacy");
    expect(resolveYrOrdinaryHospitalTreatmentPolicy(stock,"legacy","none","0.4.0.2")).toBe("legacy");
    expect(resolveYrOrdinaryHospitalTreatmentPolicy(stock,"legacy","extended-169","0.4.0.2")).toBe("legacy");
    expect(resolveYrOrdinaryHospitalTreatmentPolicy(stock,"ares-skirmish-choice","none","none")).toBe("legacy");
});

test("ordinary stationary Water Unnatural mode3 has an independent mounted stock YR marker",()=>{
    expect(resolveYrOrdinaryNavalUnnaturalPolicy(stock,"legacy","none","none")).toBe(YR_ORDINARY_NAVAL_UNNATURAL_POLICY);
    for(const marker of [YR_ORDINARY_AREA_ARMOR_POLICY,YR_ORDINARY_NAVAL_FLOATBEACH_POLICY,YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY,
        YR_ORDINARY_AIRCRAFT_REARM_PRIORITY_POLICY,YR_ORDINARY_FACTORY_PLANT_RESALE_POLICY,YR_ORDINARY_HOSPITAL_TREATMENT_POLICY])
        expect(YR_ORDINARY_NAVAL_UNNATURAL_POLICY).not.toBe(marker);
    for(const profile of [undefined,{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},
        {...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge},{...stock,activeMod:"named"},
        {...stock,activeMod:""},{...stock,activeEngine:EngineType.RedAlert2},{...stock,extensionRuntime:"ares" as const}])
        expect(resolveYrOrdinaryNavalUnnaturalPolicy(profile,"legacy","none","none")).toBe("legacy");
    expect(resolveYrOrdinaryNavalUnnaturalPolicy(stock,"legacy","extended-169","none")).toBe("legacy");
    expect(resolveYrOrdinaryNavalUnnaturalPolicy(stock,"legacy","none","0.4.0.2")).toBe("legacy");
    expect(resolveYrOrdinaryNavalUnnaturalPolicy(stock,"legacy","extended-169","0.4.0.2")).toBe("legacy");
    expect(resolveYrOrdinaryNavalUnnaturalPolicy(stock,"ares-skirmish-choice","none","none")).toBe("legacy");
});

test("native min and max are read only as conservative admission bounds",()=>{
    expect(readYrAreaArmorBounds(undefined)).toEqual({min:1,max:1000});
    const parse = (field:string) => readYrAreaArmorBounds(new IniFile("[CombatDamage]\n"+field).getSection("CombatDamage"));
    expect(parse("MinDamage=2\nMaxDamage=100")).toEqual({min:2,max:100});
    for(const field of ["MinDamage=0","MaxDamage=-1","MinDamage=4\nMaxDamage=3","MaxDamage=2.5","MaxDamage=12%","MaxDamage=bad","MaxDamage=2147483648","MaxDamage=9999999999999999999999"])
        expect(parse(field)).toBeUndefined();
});

test("unknown, nonneutral or cyclic country/house ancestry never establishes neutral native bias",()=>{
    const cfg=(s:string)=>new IniFile(s);
    expect(yrAreaArmorNeutralHouse(cfg("[Child]\nParentCountry=Parent\n[Parent]\nArmor=1.0\nFirepower=1"),"Child","Blue")).toBe(true);
    for(const value of ["2","0.75","100%","nan",""]){
        expect(yrAreaArmorNeutralHouse(cfg("[Child]\nArmor="+value),"Child")).toBe(false);
        expect(yrAreaArmorNeutralHouse(cfg("[Child]\nFirepower=1\n[Blue]\nArmor="+value),"Child","Blue")).toBe(false);
    }
    expect(yrAreaArmorNeutralHouse(cfg("[Child]\nParentCountry=Parent\n[Parent]\nArmor=1.25"),"Child")).toBe(false);
    expect(yrAreaArmorNeutralHouse(cfg("[Child]\nParentCountry=Parent\n[Parent]\nParentCountry=Child"),"Child")).toBe(false);
    expect(yrAreaArmorNeutralHouse(cfg("[Child]\nParentCountry=Missing"),"Child")).toBe(false);
    expect(yrAreaArmorNeutralHouse(cfg("[Other]\nArmor=1"),"Child")).toBe(false);
});

test("positive integer order never silently applies a new clamp, direct, signed, modifier or fractional-distance calculation",()=>{
    const b = {min:1,max:1000};
    const d=(raw=11,armor=.75,distance=256,spread=256,percent=.5,body=8,legacy=4,bounds:typeof b|undefined=b)=>
        yrOrdinaryAreaArmorDamage(raw,armor,distance,spread,percent,body,legacy,bounds);
    expect(d()).toBe(3);
    expect(d(11,1,256,256,.5,11,5)).toBe(5);
    for(const raw of [-11,0,NaN,Infinity,11.25,0x80000000])expect(d(raw)).toBeUndefined();
    for(const armor of [-.75,0,NaN,Infinity])expect(d(11,armor)).toBeUndefined();
    for(const distance of [0,257,255.5,NaN,Infinity])expect(d(11,.75,distance)).toBeUndefined();
    for(const spread of [0,255,256.5,NaN,Infinity,0x80000000])expect(d(11,.75,256,spread)).toBeUndefined();
    for(const percent of [0,-.5,1.25,NaN,Infinity])expect(d(11,.75,256,256,percent)).toBeUndefined();
    expect(d(11,.75,256,256,.5,4,2)).toBeUndefined();
    expect(d(11,.75,256,256,.5,8,0)).toBeUndefined();
    expect(d(11,.75,256,256,.5,8,4,{min:4,max:1000})).toBeUndefined();
    expect(d(11,.75,256,256,.5,8,4,{min:1,max:4})).toBeUndefined();
    expect(yrOrdinaryAreaArmorDamage(11,.75,256,256,.5,8,4,undefined)).toBeUndefined();
    // Native float storage and Number can straddle an integer boundary. Do
    // not infer a different HP result in a precision-sensitive unqualified case.
    expect(d(11,.75,256,256,.54545454,8,4)).toBeUndefined();
});


test("actual Engine content CRC emits exactly one selected-stock marker and none for excluded mounted profiles",()=>{
    const e=Engine as any, priorEngine=Engine.getActiveEngine(), append=Crc32.prototype.append;
    const keys=["activeProfile","activeMod","phobosEdition","phobosInclude","phobosInheritance","npatchEdition","modHash","iniSourceLoader","vfs","matchContentEpoch","matchContentPromise","preparedVfsGeneration"];
    const prior=Object.fromEntries(keys.map(k=>[k,e[k]]));
    const oldTheaters=[EngineType.RedAlert2,EngineType.YurisRevenge].map(engine=>[engine,Engine.theaterSettings.get(engine)] as const);
    let writes: Uint8Array[]=[];
    Crc32.prototype.append=function(bytes:Uint8Array){writes.push(bytes.slice());return append.call(this,bytes);};
    try{
        const a=new MemArchive(), vfs=new VirtualFileSystem(undefined,{info(){},warn(){},error(){}});
        for(const filename of new Set(["rules.ini","art.ini","ai.ini","rulesmd.ini","artmd.ini","aimd.ini","rulesmo.ini","artmo.ini","aimo.ini",
            Engine.customRulesFileName,Engine.customArtFileName,Engine.customMpModesFileName,Engine.shroudFileName,...Engine.mixinRulesFileNames.values()]))
            a.addFile(VirtualFile.fromBytes(new Uint8Array(),filename));
        vfs.addArchive(a,"authored",{layer:ResourceLayer.Expansion});e.vfs=vfs;e.iniSourceLoader=new IniSourceLoader(vfs);
        for(const [engine] of oldTheaters)Engine.theaterSettings.set(engine,[]);
        const cases=[
            [GAME_PROFILES.yr,undefined,[],true], [GAME_PROFILES.ra2,undefined,[],false],
            [GAME_PROFILES["mental-omega"],undefined,[],false], [GAME_PROFILES.yr,"named",[],false],
            [GAME_PROFILES.yr,"named",["npatch-extended-169"],false], [GAME_PROFILES.yr,"named",["phobos-0.4.0.2"],false],
        ] as const;
        // Actual exact public eeeb parent recorded all six raw identities;
        // the selected-stock change alone is independently inserted before
        // the unchanged aircraft/team/depot/refinery/version CRC tail.
        const previousRaw=[0x7aa593b6,0xfc70178f,0xea8d4256,0xfc70178f,0x5ce2655d,0xd8bbe65a];
        const priorAircraftRaw=[0xc35a8ddb,...previousRaw.slice(1)];
        const currentRaw=[0x30598dd3,...previousRaw.slice(1)];
        const priorHospitalRaw=[0xc7cb52be,...previousRaw.slice(1)];
        const mergedRaw=[0x8e04362e,0x5e628883,0x0f3a0690,0x5e628883,0x755560e0,0x27a3b1c1];
        const historicalHospitalRaw=[0x63a1fc18,...previousRaw.slice(1)];
        const mergedHistorical=[[0x0782778f, 0x5e628883, 0x0f3a0690, 0x5e628883, 0x755560e0, 0x27a3b1c1], [0xb38d30a7, 0x5e628883, 0x0f3a0690, 0x5e628883, 0x755560e0, 0x27a3b1c1], [0xf9e1ea6c, 0x5e628883, 0x0f3a0690, 0x5e628883, 0x755560e0, 0x27a3b1c1], [0x776a633c, 0x5e628883, 0x0f3a0690, 0x5e628883, 0x755560e0, 0x27a3b1c1], [0x8e04362e, 0x5e628883, 0x0f3a0690, 0x5e628883, 0x755560e0, 0x27a3b1c1]];
        let selectedSnapshot:YrAreaArmorProfile|undefined;
        for(const [index,[profile,mod,extensions,selected]] of cases.entries()){
            Engine.setActiveEngine(profile.engine);e.activeProfile=profile;Engine.setActiveMod(mod,extensions);
            const context=Engine.getYrAreaArmorProfile();expect(Object.isFrozen(context)).toBe(true);
            if(selected)selectedSnapshot=context;
            writes=[];const actualWithWait=Engine.computeModHash();
            const beforeWait=priorStockTeamWaitIdentity(actualWithWait,writes,append);
            writes=beforeWait.priorWrites;
            const actualWithMedic=beforeWait.priorHash;
            const medicMarker="|"+YR_ORDINARY_MEDIC_TARGET_POLICY,medicDecoder=new TextDecoder();
            const medicIndex=writes.findIndex(bytes=>medicDecoder.decode(bytes)===medicMarker);
            expect(writes.filter(bytes=>medicDecoder.decode(bytes)===medicMarker)).toHaveLength(selected?1:0);
            if(selected)expect(medicDecoder.decode(writes[medicIndex-1])).toBe("|"+YR_ORDINARY_INFANTRY_PRONE_POLICY);
            writes=writes.filter(bytes=>medicDecoder.decode(bytes)!==medicMarker);
            const beforeMedic=new Crc32(),medicProjection=new Crc32();
            for(const bytes of writes){append.call(beforeMedic,bytes);append.call(medicProjection,bytes);
                if(selected&&medicDecoder.decode(bytes)==="|"+YR_ORDINARY_INFANTRY_PRONE_POLICY)
                    append.call(medicProjection,new TextEncoder().encode(medicMarker));}
            const actualWithProne=beforeMedic.get();expect(actualWithProne).toBe([0xa81d14b9,0x5e628883,0x0f3a0690,0x5e628883,0x755560e0,0x27a3b1c1][index]);
            expect(medicProjection.get()).toBe(actualWithMedic);expect(actualWithProne===actualWithMedic).toBe(!selected);
            const proneMarker="|"+YR_ORDINARY_INFANTRY_PRONE_POLICY,proneDecoder=new TextDecoder();
            const proneIndex=writes.findIndex(bytes=>proneDecoder.decode(bytes)===proneMarker);
            expect(writes.filter(bytes=>proneDecoder.decode(bytes)===proneMarker)).toHaveLength(selected?1:0);
            if(selected)expect(proneDecoder.decode(writes[proneIndex-1])).toBe("|"+YR_ORDINARY_BUILDING_REPAIR_FEE_POLICY);
            writes=writes.filter(bytes=>proneDecoder.decode(bytes)!==proneMarker);
            const beforeProne=new Crc32(),proneProjection=new Crc32();
            for(const bytes of writes){append.call(beforeProne,bytes);append.call(proneProjection,bytes);
                if(selected&&proneDecoder.decode(bytes)==="|"+YR_ORDINARY_BUILDING_REPAIR_FEE_POLICY)
                    append.call(proneProjection,new TextEncoder().encode(proneMarker));}
            const actualWithRepair=beforeProne.get();expect(actualWithRepair).toBe([0x7697dc58,0x5e628883,0x0f3a0690,0x5e628883,0x755560e0,0x27a3b1c1][index]);
            expect(proneProjection.get()).toBe(actualWithProne);expect(actualWithRepair===actualWithProne).toBe(!selected);
            const repairFeeMarker="|"+YR_ORDINARY_BUILDING_REPAIR_FEE_POLICY,feeDecoder=new TextDecoder();
            const feeIndex=writes.findIndex(bytes=>feeDecoder.decode(bytes)===repairFeeMarker);
            expect(writes.filter(bytes=>feeDecoder.decode(bytes)===repairFeeMarker)).toHaveLength(selected?1:0);
            if(selected)expect(feeDecoder.decode(writes[feeIndex-1])).toBe("|"+YR_ORDINARY_INCOME_STARTUP_POLICY);
            writes=writes.filter(bytes=>feeDecoder.decode(bytes)!==repairFeeMarker);
            const beforeRepairFee=new Crc32(),repairFeeProjection=new Crc32();
            for(const bytes of writes){append.call(beforeRepairFee,bytes);append.call(repairFeeProjection,bytes);
                if(selected&&feeDecoder.decode(bytes)==="|"+YR_ORDINARY_INCOME_STARTUP_POLICY)
                    append.call(repairFeeProjection,new TextEncoder().encode(repairFeeMarker));}
            const fullActual=beforeRepairFee.get();expect(fullActual).toBe([0x92acf183,0x5e628883,0x0f3a0690,0x5e628883,0x755560e0,0x27a3b1c1][index]);
            expect(repairFeeProjection.get()).toBe(actualWithRepair);expect(fullActual===actualWithRepair).toBe(!selected);
            const incomeMarker="|"+YR_ORDINARY_INCOME_STARTUP_POLICY,incomeDecoder=new TextDecoder();
            const fullWrites=writes;
            const incomeIndices=fullWrites.flatMap((bytes,i)=>incomeDecoder.decode(bytes)===incomeMarker?[i]:[]);
            expect(incomeIndices).toHaveLength(selected?1:0);
            if(selected)expect(incomeDecoder.decode(fullWrites[incomeIndices[0]-1])).toBe("|"+YR_ORDINARY_NAVAL_UNNATURAL_POLICY);
            writes=fullWrites.filter(bytes=>incomeDecoder.decode(bytes)!==incomeMarker);
            const oldCrc=new Crc32(),newProjection=new Crc32();
            for(const bytes of writes){
                append.call(oldCrc,bytes);append.call(newProjection,bytes);
                if(selected&&incomeDecoder.decode(bytes)==="|"+YR_ORDINARY_NAVAL_UNNATURAL_POLICY)
                    append.call(newProjection,new TextEncoder().encode(incomeMarker));
            }
            const actual=oldCrc.get();
            expect(newProjection.get()).toBe(fullActual);
            expect(actual===fullActual).toBe(!selected);
            expect(actual).toBe(selected?0x4a28a829:[0,0x5e628883,0x0f3a0690,0x5e628883,0x755560e0,0x27a3b1c1][index]);
            const marker="|"+YR_ORDINARY_AREA_ARMOR_POLICY,decoder=new TextDecoder();
            const mode3Marker="|"+YR_ORDINARY_NAVAL_UNNATURAL_POLICY;
            const beforeMode3Writes=writes.filter(bytes=>decoder.decode(bytes)!==mode3Marker);
            const beforeMode3=new Crc32();for(const bytes of beforeMode3Writes)append.call(beforeMode3,bytes);
            expect(beforeMode3.get()).toBe(mergedRaw[index]);
            expect(actual===mergedRaw[index]).toBe(!selected);
            const markerIndices=writes.flatMap((bytes,i)=>decoder.decode(bytes)===marker?[i]:[]);
            expect(markerIndices).toHaveLength(selected?1:0);
            const projected=new Crc32();for(const bytes of beforeMode3Writes)if(decoder.decode(bytes)!==marker)append.call(projected,bytes);
            expect(projected.get()===beforeMode3.get()).toBe(!selected);
            const navalMarker="|"+YR_ORDINARY_NAVAL_FLOATBEACH_POLICY;
            const navalIndices=writes.flatMap((bytes,i)=>decoder.decode(bytes)===navalMarker?[i]:[]);
            expect(navalIndices).toHaveLength(selected?1:0);
            if(selected)expect(navalIndices[0]).toBe(markerIndices[0]+1);
            const previousNaval=new Crc32();
            for(const bytes of beforeMode3Writes)if(decoder.decode(bytes)!==navalMarker)append.call(previousNaval,bytes);
            expect(previousNaval.get()===beforeMode3.get()).toBe(!selected);
            const repairMarker="|"+YR_ORDINARY_NAVAL_REPAIR_FUNDS_POLICY;
            const repairIndices=writes.flatMap((bytes,i)=>decoder.decode(bytes)===repairMarker?[i]:[]);
            expect(repairIndices).toHaveLength(selected?1:0);
            if(selected)expect(repairIndices[0]).toBe(navalIndices[0]+1);
            const airMarker="|"+YR_ORDINARY_AIRCRAFT_REARM_PRIORITY_POLICY;
            const airIndices=writes.flatMap((bytes,i)=>decoder.decode(bytes)===airMarker?[i]:[]);
            expect(airIndices).toHaveLength(selected?1:0);
            if(selected)expect(airIndices[0]).toBe(repairIndices[0]+1);
            const resaleMarker="|"+YR_ORDINARY_FACTORY_PLANT_RESALE_POLICY;
            const resaleIndices=writes.flatMap((bytes,i)=>decoder.decode(bytes)===resaleMarker?[i]:[]);
            expect(resaleIndices).toHaveLength(selected?1:0);
            if(selected)expect(resaleIndices[0]).toBe(airIndices[0]+1);
            const hospitalMarker="|"+YR_ORDINARY_HOSPITAL_TREATMENT_POLICY;
            const hospitalIndices=writes.flatMap((bytes,i)=>decoder.decode(bytes)===hospitalMarker?[i]:[]);
            expect(hospitalIndices).toHaveLength(selected?1:0);
            if(selected)expect(hospitalIndices[0]).toBe(resaleIndices[0]+1);
            const mode3Indices=writes.flatMap((bytes,i)=>decoder.decode(bytes)===mode3Marker?[i]:[]);
            expect(mode3Indices).toHaveLength(selected?1:0);
            if(selected)expect(mode3Indices[0]).toBe(hospitalIndices[0]+1);
            const mode3Projection=new Crc32();
            for(const bytes of beforeMode3Writes){
                const m=decoder.decode(bytes);append.call(mode3Projection,bytes);
                if(selected&&m===hospitalMarker)append.call(mode3Projection,new TextEncoder().encode(mode3Marker));
            }
            expect(mode3Projection.get()).toBe(actual);
            const entryMarker="|ordinary-building-entry-failed-approach-v1";
            const evacuationMarker="|ordinary-transport-eighth-evacuation-direction-v1";
            const genericMarkers=[entryMarker,evacuationMarker];
            const historicalWrites=beforeMode3Writes.filter(bytes=>!genericMarkers.includes(decoder.decode(bytes)));
            const priorGeneric=new Crc32();for(const bytes of historicalWrites)append.call(priorGeneric,bytes);
            expect(priorGeneric.get()).toBe(historicalHospitalRaw[index]);
            const conditional=[repairMarker,airMarker,resaleMarker,hospitalMarker];
            for(let i=0;i<5;i++){
                const projection=new Crc32();for(const bytes of beforeMode3Writes)if(!conditional.slice(i).includes(decoder.decode(bytes)))append.call(projection,bytes);
                expect(projection.get()).toBe(mergedHistorical[i][index]);
            }
            const priorHospital=new Crc32(),newIndependentProjection=new Crc32();
            for(const bytes of historicalWrites){
                const m=decoder.decode(bytes);
                if(m===hospitalMarker)continue;
                append.call(priorHospital,bytes);append.call(newIndependentProjection,bytes);
                if(selected&&m===resaleMarker)append.call(newIndependentProjection,new TextEncoder().encode(hospitalMarker));
            }
            expect(priorHospital.get()).toBe(priorHospitalRaw[index]);
            expect(newIndependentProjection.get()).toBe(priorGeneric.get());
            expect(priorGeneric.get()===priorHospitalRaw[index]).toBe(!selected);

            // Parent's actually observed vector must be reproduced by exact
            // removal, and no old marker reordered. The new actual number
            // is recorded only after this NOT-RUN proposal is executed.
            const priorResale=new Crc32(),independentProjection=new Crc32(),priorAircraft=new Crc32(),priorRepair=new Crc32();
            for(const bytes of historicalWrites){
                const m=decoder.decode(bytes);
                if(m===hospitalMarker||m===resaleMarker)continue;
                append.call(priorResale,bytes);
                append.call(independentProjection,bytes);
                if(selected&&m===airMarker)append.call(independentProjection,new TextEncoder().encode(resaleMarker));
                if(m===airMarker)continue;
                append.call(priorAircraft,bytes);
                if(m!==repairMarker)append.call(priorRepair,bytes);
            }
            expect(priorAircraft.get()).toBe(priorAircraftRaw[index]);
            expect(priorRepair.get()).toBe(previousRaw[index]);
            expect(priorResale.get()).toBe(currentRaw[index]);
            expect(independentProjection.get()).toBe(priorHospital.get());
            expect(priorHospital.get()===currentRaw[index]).toBe(!selected);
            if(process.env.RA2_RESALE_BASELINE_TRACE==="yes")
                console.log("Historical resale identity projection",JSON.stringify({index,selected,prior:priorResale.get().toString(16),actual:priorHospital.get().toString(16)}));
            if(process.env.RA2_HOSPITAL_BASELINE_TRACE==="yes")
                console.log("Actual hospital identity",JSON.stringify({index,selected,prior:priorHospital.get().toString(16),actual:beforeMode3.get().toString(16)}));
            if(process.env.RA2_MODE3_UNNATURAL_BASELINE_TRACE==="yes")
                console.log("Actual mode3 identity",JSON.stringify({index,selected,prior:beforeMode3.get().toString(16),actual:actual.toString(16)}));
            const depotMarker="|ordinary-paid-depot-no-zero-hp-debit-v1";
            expect(writes.filter(bytes=>decoder.decode(bytes)===depotMarker)).toHaveLength(1);
            expect(decoder.decode(writes.at(-5)!)).toBe(depotMarker);
            const refineryMarker="|ordinary-refinery-stale-force-target-v1";
            expect(writes.filter(bytes=>decoder.decode(bytes)===refineryMarker)).toHaveLength(1);
            expect(decoder.decode(writes.at(-4)!)).toBe(refineryMarker);
            const previousRefinery=new Crc32();
            for(const bytes of beforeMode3Writes)if(decoder.decode(bytes)!==refineryMarker)append.call(previousRefinery,bytes);
            expect(previousRefinery.get()).not.toBe(beforeMode3.get());
            expect(writes.filter(bytes=>decoder.decode(bytes)===entryMarker)).toHaveLength(1);
            expect(decoder.decode(writes.at(-3 )!)).toBe(entryMarker);
            const previousEntry=new Crc32();for(const bytes of beforeMode3Writes)if(decoder.decode(bytes)!==entryMarker)append.call(previousEntry,bytes);
            expect(previousEntry.get()).not.toBe(beforeMode3.get());
            expect(writes.filter(bytes=>decoder.decode(bytes)===evacuationMarker)).toHaveLength(1);
            expect(decoder.decode(writes.at(-2)!)).toBe(evacuationMarker);
            const previousEvacuation=new Crc32();for(const bytes of beforeMode3Writes)if(decoder.decode(bytes)!==evacuationMarker)append.call(previousEvacuation,bytes);
            expect(previousEvacuation.get()).not.toBe(beforeMode3.get());
        }
        expect(selectedSnapshot?.id).toBe("yr");expect(selectedSnapshot?.activeMod).toBeUndefined();
    }finally{
        Crc32.prototype.append=append;Engine.setActiveEngine(priorEngine);Object.assign(e,prior);
        for(const [engine,value] of oldTheaters)if(value)Engine.theaterSettings.set(engine,value);else Engine.theaterSettings.delete(engine);
    }
});

test("ordinary positive neutral income startup policy uses an independent stock-only marker",()=>{
    expect(resolveYrOrdinaryIncomeStartupPolicy(stock,"legacy","none","none")).toBe(YR_ORDINARY_INCOME_STARTUP_POLICY);
    for(const profile of [undefined,{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},
        {...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge},{...stock,activeMod:"named"},
        {...stock,activeMod:""},{...stock,activeEngine:EngineType.RedAlert2},{...stock,extensionRuntime:"ares" as const}])
        expect(resolveYrOrdinaryIncomeStartupPolicy(profile,"legacy","none","none")).toBe("legacy");
    expect(resolveYrOrdinaryIncomeStartupPolicy(stock,"legacy","extended-169","none")).toBe("legacy");
    expect(resolveYrOrdinaryIncomeStartupPolicy(stock,"legacy","none","0.4.0.2")).toBe("legacy");
    expect(resolveYrOrdinaryIncomeStartupPolicy(stock,"ares-skirmish-choice","none","none")).toBe("legacy");
});

test("ordinary building repair whole fee marker selects only mounted stock YR",()=>{
    expect(resolveYrOrdinaryBuildingRepairFeePolicy(stock,"legacy","none","none")).toBe(YR_ORDINARY_BUILDING_REPAIR_FEE_POLICY);
    for(const profile of [undefined,{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},
        {...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge},{...stock,activeMod:"named"},
        {...stock,activeMod:""},{...stock,activeEngine:EngineType.RedAlert2},{...stock,extensionRuntime:"ares" as const}])
        expect(resolveYrOrdinaryBuildingRepairFeePolicy(profile,"legacy","none","none")).toBe("legacy");
    expect(resolveYrOrdinaryBuildingRepairFeePolicy(stock,"legacy","extended-169","none")).toBe("legacy");
    expect(resolveYrOrdinaryBuildingRepairFeePolicy(stock,"legacy","none","0.4.0.2")).toBe("legacy");
    expect(resolveYrOrdinaryBuildingRepairFeePolicy(stock,"ares-skirmish-choice","none","none")).toBe("legacy");
});

test("ordinary infantry prone marker selects only mounted stock YR and holds unqualified arithmetic",()=>{
    expect(resolveYrOrdinaryInfantryPronePolicy(stock,"legacy","none","none")).toBe(YR_ORDINARY_INFANTRY_PRONE_POLICY);
    for(const profile of [undefined,{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},
        {...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge},{...stock,activeMod:"named"},
        {...stock,activeMod:""},{...stock,activeEngine:EngineType.RedAlert2},{...stock,extensionRuntime:"ares" as const}])
        expect(resolveYrOrdinaryInfantryPronePolicy(profile,"legacy","none","none")).toBe("legacy");
    expect(resolveYrOrdinaryInfantryPronePolicy(stock,"legacy","extended-169","none")).toBe("legacy");
    expect(resolveYrOrdinaryInfantryPronePolicy(stock,"legacy","none","0.4.0.2")).toBe("legacy");
    expect(resolveYrOrdinaryInfantryPronePolicy(stock,"ares-skirmish-choice","none","none")).toBe("legacy");
    const bounds={min:1,max:1000};
    expect(yrOrdinaryProneDamage(13,.5,1.25,8,bounds)).toBe(7);
    expect(yrOrdinaryProneDamage(3,.25,2,1,bounds)).toBe(2);
    for(const raw of [0,-13,13.5,NaN,Infinity,0x80000000])expect(yrOrdinaryProneDamage(raw,.5,1.25,8,bounds)).toBeUndefined();
    for(const p of [0,-.5,1.5,NaN,Infinity])expect(yrOrdinaryProneDamage(13,p,1.25,8,bounds)).toBeUndefined();
    expect(yrOrdinaryProneDamage(13,.5,1.25,0,bounds)).toBeUndefined();
    expect(yrOrdinaryProneDamage(13,.5,1.25,7,bounds)).toBeUndefined();
    expect(yrOrdinaryProneDamage(13,.5,1.25,8,{min:8,max:1000})).toBeUndefined();
    expect(yrOrdinaryProneDamage(13,.5,1.25,8,{min:1,max:7})).toBeUndefined();
    expect(yrOrdinaryProneDamage(13,.5,1.25,8,undefined)).toBeUndefined();
});

test("ordinary infantry medic target marker selects only mounted stock YR",()=>{
    expect(resolveYrOrdinaryMedicTargetPolicy(stock,"legacy","none","none")).toBe(YR_ORDINARY_MEDIC_TARGET_POLICY);
    for(const profile of [undefined,{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},
        {...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge},{...stock,activeMod:"named"},
        {...stock,activeMod:""},{...stock,activeEngine:EngineType.RedAlert2},{...stock,extensionRuntime:"ares" as const}])
        expect(resolveYrOrdinaryMedicTargetPolicy(profile,"legacy","none","none")).toBe("legacy");
    expect(resolveYrOrdinaryMedicTargetPolicy(stock,"legacy","extended-169","none")).toBe("legacy");
    expect(resolveYrOrdinaryMedicTargetPolicy(stock,"legacy","none","0.4.0.2")).toBe("legacy");
    expect(resolveYrOrdinaryMedicTargetPolicy(stock,"ares-skirmish-choice","none","none")).toBe("legacy");
});

test("ordinary unbound air return has independent mounted stock marker and holds excluded profiles",()=>{
    expect(resolveYrOrdinaryAirReturnPolicy(stock,"legacy","none","none")).toBe(YR_ORDINARY_AIR_RETURN_POLICY);
    expect(YR_ORDINARY_AIR_RETURN_POLICY).not.toBe(YR_ORDINARY_AIRCRAFT_REARM_PRIORITY_POLICY);
    for(const profile of [undefined,{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},
        {...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge},{...stock,activeMod:"named"},
        {...stock,activeMod:""},{...stock,activeEngine:EngineType.RedAlert2},{...stock,extensionRuntime:"ares" as const}])
        expect(resolveYrOrdinaryAirReturnPolicy(profile,"legacy","none","none")).toBe("legacy");
    expect(resolveYrOrdinaryAirReturnPolicy(stock,"legacy","extended-169","none")).toBe("legacy");
    expect(resolveYrOrdinaryAirReturnPolicy(stock,"legacy","none","0.4.0.2")).toBe("legacy");
    expect(resolveYrOrdinaryAirReturnPolicy(stock,"ares-skirmish-choice","none","none")).toBe("legacy");
});

test("ordinary single-factory low power has independent mounted stock marker and holds excluded profiles",()=>{
    expect(resolveYrOrdinaryLowPowerPolicy(stock,"legacy","none","none")).toBe(YR_ORDINARY_LOW_POWER_POLICY);
    for(const profile of [undefined,{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},
        {...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge},{...stock,activeMod:"named"},
        {...stock,activeMod:""},{...stock,activeEngine:EngineType.RedAlert2},{...stock,extensionRuntime:"ares" as const}])
        expect(resolveYrOrdinaryLowPowerPolicy(profile,"legacy","none","none")).toBe("legacy");
    expect(resolveYrOrdinaryLowPowerPolicy(stock,"legacy","extended-169","none")).toBe("legacy");
    expect(resolveYrOrdinaryLowPowerPolicy(stock,"legacy","none","0.4.0.2")).toBe("legacy");
    expect(resolveYrOrdinaryLowPowerPolicy(stock,"ares-skirmish-choice","none","none")).toBe("legacy");
});
