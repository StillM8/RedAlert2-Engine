import {ObjectType} from "@/engine/type/ObjectType";
import type {ObjectArt} from "@/game/art/ObjectArt";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";
import {isNpatchOnWaterSurface,resolveNpatchWaterBodyArt} from "@/extensions/npatch/WaterArt";

export type VehicleWaterArtFamily="ares"|"npatch";
export interface VehicleWaterBodyArt {family:VehicleWaterArtFamily;art:ObjectArt;}
const safeName=(value:unknown):value is string=>typeof value==="string"&&/^[a-z0-9_-]+$/i.test(value);

/** Ares 3.0 restored amphibious image changes, bounded to the ordinary
 * Drive/Amphibious explicit-VXL body. WaterImage names a registered
 * VehicleType, not an asset basename; its effective ObjectArt supplies
 * the Image alias. This is only a presentation reader of the existing
 * merged INI: no runtime object rules, traits or simulation state change.
 * Missing/ambiguous art, SHP, special body swaps and unqualified mixed
 * extension profiles remain on their prior route. */
export function resolveAresWaterBodyArt(rules:any,art:any,objectRules:any,objectArt:any):ObjectArt|undefined {
    if(rules?.npatchEdition!=="none"||rules.phobosEdition!=="none"||objectRules?.type!==ObjectType.Vehicle||
        objectRules.locomotor!==LocomotorType.Vehicle||objectRules.movementZone!==MovementZone.Amphibious||
        objectRules.speedType!==SpeedType.Amphibious||objectRules.naval||objectRules.consideredAircraft||
        objectRules.deployer||objectRules.harvester||objectRules.noSpawnAlt||objectRules.spawns||objectRules.turret||
        objectRules.alternateTheaterArt||objectArt?.isVoxel!==true||objectArt.missingVehicleVoxelFallback||
        objectArt.rotors?.length||!safeName(objectArt.imageName)||!safeName(objectRules.name)||
        !rules.hasObject(objectRules.name,ObjectType.Vehicle)||rules.getObject(objectRules.name,ObjectType.Vehicle)!==objectRules||
        !art?.hasObject(objectRules.name,ObjectType.Vehicle)||art.getObject(objectRules.name,ObjectType.Vehicle)!==objectArt)return undefined;
    const value=rules.getIni?.().getSection?.(objectRules.name)?.getString("WaterImage", "");
    const name=typeof value==="string"?value.trim():"";
    if(!safeName(name)||!rules.hasObject(name,ObjectType.Vehicle)||!art.hasObject(name,ObjectType.Vehicle))return undefined;
    const alternateRules=rules.getObject(name,ObjectType.Vehicle),alternate=art.getObject(name,ObjectType.Vehicle);
    if(alternateRules===objectRules||alternateRules.alternateTheaterArt||alternateRules.turret||alternate.rotors?.length||
        alternate.isVoxel!==true||alternate.missingVehicleVoxelFallback||!safeName(alternate.imageName)||
        alternate.imageName.toLowerCase()===objectArt.imageName.toLowerCase())return undefined;
    return alternate;
}

/** Single loader/renderer decision. The existing #169 alternate resolver
 * is used without modification and retains priority in its own profile. */
export function resolveVehicleWaterBodyArt(rules:any,art:any,objectRules:any,objectArt:any):VehicleWaterBodyArt|undefined {
    const npatch=resolveNpatchWaterBodyArt(rules,art,objectRules,objectArt);
    if(npatch)return {family:"npatch",art:npatch};
    const ares=resolveAresWaterBodyArt(rules,art,objectRules,objectArt);
    if(ares)return {family:"ares",art:ares};
}

/** Only the authored Ares ordinary surface state is qualified. Do not
 * conflate a water tile under a ground/air/bridge/hover object with the
 * actual water zone. NPatch's earlier surface semantics remain exact. */
export function isVehicleWaterBodyVisible(family:VehicleWaterArtFamily|undefined,vehicle:any):boolean {
    if(family==="npatch")return isNpatchOnWaterSurface(vehicle);
    return family==="ares"&&vehicle.zone===ZoneType.Water&&isNpatchOnWaterSurface(vehicle);
}
