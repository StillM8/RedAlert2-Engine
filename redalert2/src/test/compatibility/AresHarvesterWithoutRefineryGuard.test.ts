import {expect,test} from "bun:test";
import {canAresHarvestWithoutRefinery} from "@/game/gameobject/trait/HarvesterTrait";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
function ordinary(){return {isVehicle:()=>true,zone:ZoneType.Ground,rules:{harvester:true}} as any;}
test("ordinary ground and chrono ground harvesters qualify for automatic cargo waiting",()=>{
    const unit=ordinary();
    expect(canAresHarvestWithoutRefinery(unit)).toBe(true);
    unit.rules.teleporter=true;
    expect(canAresHarvestWithoutRefinery(unit)).toBe(true);
});
for(const mode of ["not-harvester","infantry","slaved","enslaves","naval","considered-aircraft","air-zone","water-zone"] as const)test("refinery-free gathering leaves "+mode+" path unchanged",()=>{
    const unit=ordinary();
    switch(mode){
        case "not-harvester":unit.rules.harvester=false;break;
        case "infantry":unit.isVehicle=()=>false;break;
        case "slaved":unit.rules.slaved=true;break;
        case "enslaves":unit.rules.enslaves="SLAVE";break;
        case "naval":unit.rules.naval=true;break;
        case "considered-aircraft":unit.rules.consideredAircraft=true;break;
        case "air-zone":unit.zone=ZoneType.Air;break;
        case "water-zone":unit.zone=ZoneType.Water;break;
    }
    expect(canAresHarvestWithoutRefinery(unit)).toBe(false);
});
