import { ObjectType } from "@/engine/type/ObjectType";
import { LandType } from "@/game/type/LandType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";

/**
 * F18 documents the surface check, but its English #169 text doesn't give
 * the asset name. The adjacent Chinese #171 manual describes UnloadingClass
 * as the reference to the alternate vehicle's image. Keep the bounded VXL
 * body interpretation in one place for the loader and renderer.
 */
export function resolveNpatchWaterBodyArt(rules: any, art: any, objectRules: any, objectArt: any) {
    if (rules?.npatchEdition !== "extended-169" ||
        !objectRules?.alternateOnWaterArt || objectRules.type !== ObjectType.Vehicle ||
        // The documented simple-deployment conflict has no specified winner.
        // Preserve existing deployment and other body-swap paths.
        objectRules.deployer || objectRules.harvester || objectRules.noSpawnAlt ||
        !objectArt?.isVoxel || !objectRules.unloadingClass) return undefined;
    const name = objectRules.unloadingClass.trim();
    if (!rules.hasObject(name, ObjectType.Vehicle) || !art?.hasObject(name, ObjectType.Vehicle)) return undefined;
    const alt = art.getObject(name, ObjectType.Vehicle);
    if (!alt.isVoxel || !alt.imageName ||
        alt.imageName.toLowerCase() === objectArt.imageName.toLowerCase()) return undefined;
    return alt;
}

/** The rendering decision uses the actual simulation elevation, not merely
 * a water tile below the vehicle, an interpolated render position or a flag
 * on a particular locomotor. */
export function isNpatchOnWaterSurface(vehicle: any): boolean {
    return vehicle.tile?.landType === LandType.Water &&
        !vehicle.onBridge &&
        vehicle.zone !== ZoneType.Air &&
        vehicle.tileElevation === 0;
}
