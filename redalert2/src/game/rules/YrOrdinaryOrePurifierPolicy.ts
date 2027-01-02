import { ObjectType } from "@/engine/type/ObjectType";
import { BuildStatus } from "@/game/gameobject/BuildStatus";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { TiberiumType } from "@/engine/type/TiberiumType";
import { YR_ORDINARY_AREA_ARMOR_POLICY } from "./YrOrdinaryAreaArmorPolicy";

export const YR_ORDINARY_ORE_PURIFIER_MARKER = "yr-ordinary-low-power-ore-purifier-v1" as const;
const whole = (n:any) => Number.isSafeInteger(n) && n >= 0 && n <= 0x1000000;
const exact = (n:any) => whole(n) && Math.fround(n) === n;
const noFlags = (r:any, keys:string[]) => !!r?.ini && keys.every(key=>!r.ini.has(key)||r.ini.get(key)==="no");
const ground = (game:any,t:any) => !!t && game.map.tiles.getByMapCoords(t.rx,t.ry)===t &&
    game.map.mapBounds.isWithinBounds(t) && t.z===0 && t.rampType===0 && game.map.getTileZone(t)===ZoneType.Ground &&
    !game.map.tileOccupation.getBridgeOnTile(t);
const live = (game:any,o:any,owner:any) => !!o && o.owner===owner && Number.isSafeInteger(o.id) &&
    o.isSpawned && !o.isDestroyed && !o.isDisposed && !o.limboData &&
    game.world.hasObjectId(o.id) && game.world.getObjectById(o.id)===o && owner.getOwnedObjectById(o.id)===o;
const special = (o:any) => !!(o.warpedOutTrait?.isActive?.() || o.empTrait?.isUnderEMP?.() ||
    o.mindControllableTrait?.isActive?.() || o.mindControllerTrait?.isActive?.() ||
    o.aresAttachEffectTrait || o.phobosShieldTrait || o.phobosInnateEffectTrait ||
    o.rules.ares || o.rules.aresAntaresType?.convert || o.rules.aresAntaresType?.fakeOf || o.rules.aresAttachEffect ||
    o.rules.aresChronoPrison || o.rules.npatchReturnOnDefeat);
function ordinaryBuilding(game:any,b:any,owner:any):boolean {
    const r=b?.rules;
    return live(game,b,owner) && b.isBuilding() && r===game.rules.getObject(b.name,ObjectType.Building) &&
        b.buildStatus===BuildStatus.Ready && b.healthTrait.health===100 && ground(game,b.tile) &&
        !b.getFoundation()?.custom && !special(b) && !b.factoryTrait && !b.garrisonTrait && !b.transportTrait &&
        !b.overpoweredTrait && !r.waterBound && !r.needsEngineer && !r.cloning && !r.enslaves &&
        !r.powersUpBuilding && !r.poweredUnit && !r.powersUnit && !r.operatorAny && !r.operator?.length && !r.occupantsPowerBonus && !r.deployTime && !r.undeploysInto && !r.returnable && !r.grinding &&
        !r.canBeOccupied && !r.absorbInfantry && !r.absorbUnits &&
        noFlags(r,["WaterBound","NeedsEngineer","Cloning","CanBeOccupied","Grinding","InfantryAbsorb","UnitAbsorb","Returnable"]);
}

/**
 * Matched YR UnitClass unload uses the refinery house's NumOrePurifiers;
 * opened purifiers contribute through low power until native Limbo/transfer.
 * Correct only the one independently proved ordinary omitted count here.
 * No opening/ownership counter, paid origin, new payout rounding or clock.
 * The existing unsupported paid-ore checkpoint boundary is not expanded.
 */
export function hasYrOrdinaryLowPowerOrePurifier(game:any,actor:any,host:any,ore:number,gems:number,
    oreValue:number,count:number,cashBefore:number):boolean {
    const rules=game.rules,owner=host?.owner,r=actor?.rules,hr=host?.rules;
    if(rules.yrOrdinaryAreaArmorPolicy!==YR_ORDINARY_AREA_ARMOR_POLICY || rules.multiEngineerPolicy!=="legacy" ||
        rules.npatchEdition!=="none" || rules.phobosEdition!=="none" || count!==0 ||
        !owner || owner.isAi || owner.isNeutral || owner.isObserver || owner.defeated || owner.resigned ||
        !game.getAllPlayers().includes(owner) || !live(game,actor,owner) || !actor.isVehicle() ||
        r!==rules.getObject(actor.name,ObjectType.Vehicle) || !ground(game,actor.tile) || special(actor) ||
        r.operatorAny || r.operator?.length || r.poweredUnit || r.powersUnit ||
        !ordinaryBuilding(game,host,owner) || hr.refinery!==true || hr.orePurifier ||
        hr.ini?.get("Refinery")!=="yes" || hr.aresAntaresType?.refinery?.useStorage ||
        hr.ini?.has("Refinery.UseStorage") || owner.tiberiumStorage!==0 ||
        hr.numberOfDocks!==1 || host.getFoundation()?.width!==4 || host.getFoundation()?.height!==3 ||
        host.dockTrait?.getDockUnloadCell?.() || host.dockTrait?.getDockUnloadFacing()!==270 ||
        actor.tile!==host.dockTrait?.getDockTile(0) || actor.tile.rx!==host.tile.rx+3 ||
        actor.tile.ry!==host.tile.ry+1 || actor.direction!==270 ||
        !exact(ore) || ore<=0 || ore!==r.storage || r.ini?.get("Storage")!==String(ore) || gems!==0) return false;
    const power=owner.powerTrait?.captureState?.();
    if(!owner.powerTrait?.isLowPower() || !power || !whole(power.power) || !whole(power.drain) ||
        power.power<=0 || power.power>=power.drain || power.blackoutFrames!==0 ||
        power.auxiliaryPower!==0 || power.activeAresBatteries!==0 || power.upgradeDrain!==undefined ||
        Object.keys(power.batteryKeepOnline??{}).length || Object.keys(power.batteryOverpower??{}).length ||
        Object.keys(power.aresDrains??{}).length) return false;
    const owned=owner.getOwnedObjects(true),world=game.world.getAllObjects(),
        berth=game.map.tileOccupation.getGroundObjectsOnTile(actor.tile);
    if(berth.length!==2 || !berth.includes(actor) || !berth.includes(host) ||
        world.some((o:any)=>o!==host&&o.dockTrait&&
            (o.dockTrait.isDocked(actor)||o.dockTrait.hasReservedDockForUnit(actor)))) return false;
    const candidates=(o:any)=>o.isBuilding?.() && (o.rules?.orePurifier ||
        (o.rules?.ini?.has("OrePurifier") && o.rules.ini.get("OrePurifier")!=="no"));
    const providers=owned.filter(candidates),inWorld=world.filter((o:any)=>o.owner===owner&&candidates(o));
    if(providers.length!==1 || inWorld.length!==1 || providers[0]!==inWorld[0] ||
        [...owner.buildings].filter(candidates).length!==1 || !owner.buildings.has(providers[0]) ||
        owned.filter((o:any)=>o.isBuilding?.()&&o.rules.refinery).length!==1 ||
        owned.filter((o:any)=>o.harvesterTrait).length!==1) return false;
    const b=providers[0],br=b.rules;
    if(!ordinaryBuilding(game,b,owner) || br.orePurifier!==true || br.powered!==true ||
        br.ini?.get("OrePurifier")!=="yes" || br.ini?.get("Powered")!=="yes" ||
        br.refinery || b.dockTrait || !Number.isSafeInteger(br.power) || br.power>=0 ||
        br.ini?.get("Power")!==String(br.power) || b.getFoundation()?.width!==1 || b.getFoundation()?.height!==1 ||
        b.poweredTrait?.captureState?.().turnedOn!==true || b.poweredTrait.isPoweredOn()!==false ||
        game.map.tileOccupation.getGroundObjectsOnTile(b.tile).length!==1 ||
        game.map.tileOccupation.getGroundObjectsOnTile(b.tile)[0]!==b) return false;
    const ini=rules.getIni(),country=ini.getSection(owner.country?.id),general=ini.getSection("General"),
        oreName=ini.getSection("Tiberiums")?.get(String(TiberiumType.Ore)),value=rules.getTiberium(TiberiumType.Ore).value;
    if(!country || country.has("ParentCountry") || (country.has("IncomeMult") && country.get("IncomeMult")!=="1") ||
        general?.get("PurifierBonus")!=="0.25" || rules.general.purifierBonus!==0.25 ||
        typeof oreName!=="string" || !exact(value) || value<=0 || ini.getSection(oreName)?.get("Value")!==String(value) ||
        !exact(oreValue) || oreValue!==ore*value || !exact(ore*0.25) || !exact(oreValue*0.25) ||
        oreValue*0.25<=0 || Math.fround(Math.fround(ore*0.25)*value)!==oreValue*0.25 ||
        !exact(cashBefore) || !exact(cashBefore+oreValue) || !exact(cashBefore+oreValue+oreValue*0.25) ||
        owner.credits!==cashBefore+oreValue) return false;
    return true;
}
