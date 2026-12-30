import { ObjectType } from "@/engine/type/ObjectType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { SpeedType } from "@/game/type/SpeedType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { ObjectMorphEvent } from "@/game/event/ObjectMorphEvent";
import { UnitDeployUndeployEvent } from "@/game/event/UnitDeployUndeployEvent";

/** #169 feature 1: explicit simple VehicleType conversion, not an ordinary
 * vehicle-to-building MCV morph or a literal type/image-only deployment. */
export function wantsNpatchTrueConversion(game: any, unit: any): boolean {
    const ini = unit?.rules?.ini;
    return game?.rules?.npatchEdition === "extended-169" && unit?.isVehicle?.() === true &&
        ini?.getBool("IsSimpleDeployer", false) === true &&
        ini?.getBool("TrueConversion", false) === true;
}

export function unresolvedNpatchConversionTarget(game: any, unit: any): string | undefined {
    if (!wantsNpatchTrueConversion(game, unit)) return undefined;
    const name = unit.rules.unloadingClass?.trim();
    return name && game.rules.hasObject(name, ObjectType.Vehicle)
        ? undefined : (name || "<missing UnloadingClass>");
}

/** Native animation/complex live-state semantics are not established.
 * Limit the candidate to the documented idle ground case;
 * refuse other cases before removing the original instead of creating
 * partial conversions or silently falling back to an image toggle.
 */
function simpleGroundRules(rules: any): boolean {
    return rules?.type === ObjectType.Vehicle && rules.locomotor === LocomotorType.Vehicle &&
        [SpeedType.Track, SpeedType.Wheel, SpeedType.Amphibious].includes(rules.speedType) &&
        !rules.naval && !rules.consideredAircraft && !rules.balloonHover &&
        !rules.harvester && !rules.passengers && !rules.spawns && !rules.isGattling &&
        (rules.ammo === undefined || rules.ammo === -1) &&
        !rules.deploysInto && !rules.aresAntaresType?.convert &&
        !rules.aresAttachEffect && !rules.poweredUnit && !rules.ares?.poweredBy?.providers?.length;
}
function hasComplexLiveState(unit: any): boolean {
    const temporal = unit.temporalTrait?.captureState?.();
    return !!(temporal?.targetId != null || temporal?.attackerIds?.length || temporal?.eraseTicks != null ||
        unit.magnetizedTrait?.isActive?.() || unit.tntChargeTrait?.hasCharge?.() || unit.operatorTrait ||
        unit.limboData || unit.transportTrait || unit.airSpawnTrait || unit.harvesterTrait ||
        unit.ammoTrait || unit.empTrait?.isUnderEMP?.() || unit.warpedOutTrait?.isActive?.() ||
        unit.invulnerableTrait?.isActive?.() || unit.mindControllableTrait?.isActive?.() ||
        unit.mindControllerTrait?.isActive?.() || unit.parasiteableTrait?.isInfested?.() ||
        unit.berserkTrait?.isActive?.() || unit.aresAttachEffectTrait ||
        unit.phobosInnateEffectTrait || unit.phobosShieldTrait || unit.aresConvertTrait ||
        unit.tag || unit.rocking);
}
/** Existing engine's eight-way deploy-facings use 0..7 -> 0..315°.
 * null is the existing any-facing sentinel; undefined is a still-held tag.
 * Only selected-unmixed ordinary ground conversion expands numeric facing.
 */
export function npatchGroundConversionFacing(game: any, unit: any): number | null | undefined {
    const ini = unit?.rules?.ini;
    if (!ini) return undefined;
    const facing = ini.getNumber("DeployingFacing", -1);
    if (facing === -1 || facing === -2) return null;
    if (game?.rules?.phobosEdition !== "none" ||
        !/^[0-7]$/.test(ini.getString("DeployingFacing").trim()) ||
        unit.rules.aresAntaresType?.deployDir !== undefined ||
        !Number.isFinite(unit.rules.rot) || unit.rules.rot <= 0 || unit.rules.rot > 360 ||
        !Number.isFinite(unit.direction) || unit.direction < 0 || unit.direction >= 360) return undefined;
    return facing * 45;
}
export function resolveNpatchGroundConversion(game: any, unit: any): any | undefined {
    if (!wantsNpatchTrueConversion(game, unit) || unresolvedNpatchConversionTarget(game, unit) !== undefined ||
        !unit.isSpawned || unit.isDestroyed || unit.isDisposed || unit.isCrashing ||
        unit.zone !== ZoneType.Ground || unit.onBridge || !unit.tile || !unit.owner ||
        !simpleGroundRules(unit.rules) || hasComplexLiveState(unit) ||
        unit.moveTrait?.isMoving?.() || unit.moveTrait?.isDisabled?.() ||
        unit.unitOrderTrait?.getTasks?.().some((task: any) => task.deterministicType !== "npatch-true-conversion" && !task.isCancelling()) ||
        (unit.attackTrait && !unit.attackTrait.isIdle?.()) ||
        unit.attackTrait?.isDisabled?.() ||
        unit.armedTrait?.getWeapons?.().some((w: any) => w.hasBurstsLeft?.() || w.getCooldownTicks?.() > 0) ||
        unit.healthTrait?.getProjectedHitPoints?.() !== unit.healthTrait?.getHitPoints?.()) {
        return undefined;
    }
    const ini = unit.rules.ini;
    if (npatchGroundConversionFacing(game, unit) === undefined || ini.getString("DeployingAnim")?.trim()) return undefined;

    const name = unit.rules.unloadingClass.trim();
    const target = game.rules.getObject(name, ObjectType.Vehicle);
    if (name === unit.name || !simpleGroundRules(target) || !target.selectable ||
        !game.art.hasObject(name, ObjectType.Vehicle) ||
        game.map.terrain.getPassableSpeed(unit.tile, target.speedType, false, false, [unit]) <= 0) {
        return undefined;
    }
    const veteran = unit.veteranTrait?.captureState?.();
    // Rank/XP without stateful promotion abilities can use the existing
    // rank setter, including selecting the destination's elite weapon.
    if (veteran && (veteran.level > 0 || veteran.xp > 0) &&
        (!target.trainable || (veteran.level > 0 &&
            (target.veteranAbilities?.size || target.eliteAbilities?.size)))) return undefined;
    return target;
}

/** Atomic within a settled ordinary ground simulation turn. Rebuild the
 * full destination type via the ordinary object factory, but not the
 * production purchase/academy path: deployment itself is not construction.
 */
export function applyNpatchGroundConversion(game: any, unit: any): boolean {
    const targetRules = resolveNpatchGroundConversion(game, unit);
    const facing = npatchGroundConversionFacing(game, unit);
    if (!targetRules || (typeof facing === "number" && unit.direction !== facing)) return false;
    const owner = unit.owner, tile = unit.tile;
    const selection = game.getUnitSelection();
    const selected = selection.isSelected(unit);
    const group = selection.getOrCreateSelectionModel(unit).getControlGroupNumber();
    const restoreSelection = (object: any) => {
        if (selected) selection.addToSelection(object);
        if (group !== undefined) selection.addUnitsToGroup(group, [object], false);
    };
    const sound = unit.rules.deploySound ?? null;
    const veteran = unit.veteranTrait?.captureState?.();
    let replacement: any;
    // Resolve and prepare before removing the original. Bad type/art or
    // unsupported destination traits cannot consume the original vehicle.
    try {
        replacement = game.createObject(ObjectType.Vehicle, targetRules.name);
        if (!replacement?.isVehicle?.() || hasComplexLiveState(replacement)) {
            replacement?.dispose?.();
            return false;
        }
        replacement.purchaseValue = unit.purchaseValue;
        replacement.healthTrait.health = unit.healthTrait.health;
        replacement.direction = unit.direction;
        replacement.zone = ZoneType.Ground;
        replacement.onBridge = false;
        replacement.position.setTileOffset(unit.position.getTileOffset());
        replacement.position.tileElevation = unit.position.tileElevation;
        replacement.position.desiredSubCell = unit.position.desiredSubCell;
        if (unit.crateBonuses && replacement.crateBonuses) {
            Object.assign(replacement.crateBonuses, unit.crateBonuses);
        }
        if (veteran && replacement.veteranTrait) {
            replacement.veteranTrait.adoptRank(veteran.level, veteran.xp, game);
        }
    }
    catch (error) {
        replacement?.dispose?.();
        console.warn("Cannot prepare NPatch conversion ["+unit.name+"] into ["+targetRules.name+"]", error);
        return false;
    }
    // Do not dispose the original until a valid replacement has spawned.
    try {
        game.unspawnObject(unit);
        game.changeObjectOwner(replacement, owner);
        game.spawnObject(replacement, tile);
    }
    catch (error) {
        if (game.world.hasObjectId(replacement.id)) {
            game.unspawnObject(replacement);
        }
        else if (owner.getOwnedObjectById(replacement.id)) {
            owner.removeOwnedObject(replacement);
        }
        replacement.dispose();
        if (!game.world.hasObjectId(unit.id)) {
            if (!owner.getOwnedObjectById(unit.id)) owner.addOwnedObject(unit);
            game.spawnObject(unit, tile);
            restoreSelection(unit);
        }
        console.warn("Cannot spawn NPatch conversion ["+unit.name+"] into ["+targetRules.name+"]", error);
        return false;
    }
    unit.dispose();
    unit.replacedBy = replacement;
    restoreSelection(replacement);
    game.events.dispatch(new ObjectMorphEvent(unit, replacement));
    // Source's own authored DeploySound belongs at completion, at the new
    // vehicle's live location, not the destination's possible reverse sound.
    game.events.dispatch(new UnitDeployUndeployEvent(replacement, "deploy", sound));
    return true;
}
