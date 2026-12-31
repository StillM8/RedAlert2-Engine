import { BuildStatus } from "@/game/gameobject/BuildStatus";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { LandType } from "@/game/type/LandType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";
import { DockableTrait } from "@/game/gameobject/trait/DockableTrait";
import { resolveAresFactoryPlantCost } from "@/extensions/ares/AresFactoryPlant";
import type { MultiEngineerPolicy } from "./MultiEngineerPolicy";
import { isMountedStockYrLegacyProfile, type YrAreaArmorProfile } from "./YrOrdinaryAreaArmorPolicy";

export const YR_ORDINARY_FACTORY_PLANT_RESALE_POLICY = "yr-ordinary-factory-plant-resale-v1" as const;
export type YrOrdinaryFactoryPlantResalePolicy = typeof YR_ORDINARY_FACTORY_PLANT_RESALE_POLICY | "legacy";
export function resolveYrOrdinaryFactoryPlantResalePolicy(profile: YrAreaArmorProfile | undefined,
    engineerPolicy: MultiEngineerPolicy, npatch: string, phobos: string): YrOrdinaryFactoryPlantResalePolicy {
    return isMountedStockYrLegacyProfile(profile, engineerPolicy, npatch, phobos)
        ? YR_ORDINARY_FACTORY_PLANT_RESALE_POLICY : "legacy";
}

interface SectionReader { has(key:string):boolean; getString(key:string):string; }
interface IniReader { getSection(name:string):SectionReader|undefined; }
/** Native house/country Unit cost must be neutral at every authored ancestry
 * component. Do not implement a new country-cost parser or guess inheritance. */
function neutralUnitCost(ini:IniReader|undefined,country:string,houseName?:string):boolean {
    if (!ini || typeof country !== "string" || !country) return false;
    const neutral=(s:SectionReader|undefined)=>!s?.has("$Inherits") &&
        (!s?.has("CostUnitsMult") || /^1(?:\.0*)?$/.test(s.getString("CostUnitsMult").trim()));
    if (houseName && !neutral(ini.getSection(houseName))) return false;
    const visited=new Set<string>();
    for(let n=0;n<8&&country;n++){
        const key=country.toLowerCase();
        if(visited.has(key))return false;
        visited.add(key);
        const s=ini.getSection(country);
        if(!s||!neutral(s))return false;
        country=s.getString("ParentCountry").trim();
        if(!country||country.toLowerCase()===key)return true;
    }
    return false;
}
const positiveInt=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=0x7fffffff;
const live=(world:any,o:any)=>!!o&&Number.isSafeInteger(o.id)&&o.id>=0&&o.isSpawned===true&&
    !o.isDestroyed&&!o.isDisposed&&!o.isCrashing&&!o.limboData&&world.getWorld?.()?.hasObjectId?.(o.id)&&
    world.getWorld().getObjectById(o.id)===o&&o.owner?.getOwnedObjects?.(true)?.includes(o)===true;
// Pure status queries on existing canonical traits. Presence of the normal
// dormant mind-control/magnetized/berserk/temporal traits is not exceptional.
const exceptional=(o:any)=>!!(o.mindControllableTrait?.isActive?.()||o.mindControllerTrait?.isActive?.()||
    o.magnetizedTrait?.isActive?.()||o.berserkTrait?.isActive?.()||o.temporalTrait?.getTarget?.()||
    o.warpedOutTrait?.isActive?.()||o.invulnerableTrait?.isActive?.()||o.empTrait?.isUnderEMP?.()||
    o.parasiteableTrait?.isInfested?.()||o.parasiteableTrait?.isParalyzed?.()||
    o.aresWarheadEffectTrait?.areWeaponsDisabled?.()||o.aresWarheadEffectTrait?.isRevealedBySonar?.()||
    o.aresDriverTrait?.isDriverKilled?.()||o.aresVehicleHijackerTrait?.hasHijacker?.()||
    o.tntChargeTrait?.hasCharge?.()||o.c4ChargeTrait?.hasCharge?.()||
    o.aresPoweredByTrait||o.robotControlTrait||o.garrisonTrait?.isTemporarilyOccupied?.());

/** An independently expressed native current-quote witness for ONE normal
 * human explicit ground-unit sale. The historical purchase amount and shared
 * quote remain unchanged. Only qualify the exact ordinary .75 Units provider
 * and .5 refund with integral binary32-compatible products, current neutral
 * country cost, actual own powered settled single uncontested project
 * repair berth, no modifiers or exceptional unit/provider behavior.
 * purchaseValue===rawCost is a present value qualification, NOT proof of
 * prior payment (a preplaced matching actor may also qualify). Do not
 * consult transient replay-only paid-delivery receipts or invent provenance.
 * All other sales keep existing logic. */
export function resolveYrOrdinaryFactoryPlantResale(world:any,unit:any,historicalRefund:number):number|undefined{
    const rules=world?.rules,r=unit?.rules,owner=unit?.owner,map=world?.map;
    if(rules?.yrOrdinaryFactoryPlantResalePolicy!==YR_ORDINARY_FACTORY_PLANT_RESALE_POLICY||
        rules.multiEngineerPolicy!=="legacy"||rules.npatchEdition!=="none"||rules.phobosEdition!=="none"||
        !r||!owner||owner.isAi!==false||owner.isCombatant?.()!==true||!unit.isVehicle?.()||
        !live(world,unit)||exceptional(unit)||!neutralUnitCost(rules.getIni?.(),owner.country?.id,owner.houseName)||
        !positiveInt(r.cost)||unit.purchaseValue!==r.cost||r.soylent!==0||r.unsellable||
        !positiveInt(historicalRefund)||rules.general.refundPercent!==.5||
        !Number.isSafeInteger(owner.credits)||owner.credits<0||
        r.aresUnit?.other?.factoryPlantMultiplier!==undefined&&r.aresUnit.other.factoryPlantMultiplier!==1)return;
    if(r.naval!==false||r.organic!==false||r.underwater!==false||r.locomotor!==LocomotorType.Vehicle||
        r.speedType!==SpeedType.Track||r.movementZone!==MovementZone.Normal||unit.zone!==ZoneType.Ground||
        r.consideredAircraft||r.balloonHover||r.teleporter||r.spawned||r.spawns||r.missileSpawn||r.passengers||
        r.carryall||r.slaved||r.enslaves||r.crewed||r.harvester||r.deployer||r.deployFire||r.deploysInto||r.undeploysInto||
        r.ini?.getBool("IsSimpleDeployer",false)||r.operatorAny||r.operator?.length||r.poweredUnit||r.ares?.poweredBy?.providers?.length||
        r.aresAntaresType?.convert||r.aresAntaresType?.fakeOf||r.aresChronoPrison||r.aresAttachEffect||
        unit.crewedTrait||unit.harvesterTrait||unit.transportTrait||unit.airSpawnTrait||unit.spawnLinkTrait||
        unit.carryallTrait||unit.submergibleTrait||unit.cloakableTrait||unit.disguiseTrait||unit.phobosShieldTrait||
        unit.aresAttachEffectTrait||unit.mindControllerTrait||
        unit.veteranLevel!==VeteranLevel.None||unit.guardMode||unit.onBridge||unit.tileElevation!==0||
        unit.unitOrderTrait?.isIdle?.()!==true||unit.moveTrait?.isIdle?.()!==true||
        unit.moveTrait?.isMoving?.()!==false||unit.moveTrait?.isDisabled?.()!==false||
        unit.moveTrait?.isChronoAftereffectLocked?.()!==false||
        (unit.attackTrait&&(unit.attackTrait.isDisabled?.()!==false||unit.attackTrait.isSettledWithoutTargets?.()!==true)))return;
    const hp=unit.healthTrait?.getHitPoints?.(),maxHp=unit.healthTrait?.getMaxHitPoints?.();
    if(!positiveInt(hp)||!positiveInt(maxHp)||hp>maxHp||maxHp!==r.strength)return;
    const link=unit.traits?.find?.(DockableTrait),host=link?.dock,h=host?.rules;
    if(!h||!host.isBuilding?.()||host.owner!==owner||!live(world,host)||exceptional(host)||host.buildStatus!==BuildStatus.Ready||
        h.unitRepair!==true||h.unitSell!==true||h.numberOfDocks!==1||h.naval||h.waterBound||h.refinery||h.unitReload||
        h.hospital||h.helipad||h.needsEngineer||h.cloning||h.grinding||h.phobosGroundDockRepair||
        h.aresBuilding?.cloningFacility||h.aresBuilding?.factoryExplicitOnly||h.aresBuilding?.isPassable||
        host.getFoundation?.()?.custom||host.factoryTrait||host.helipadTrait||host.unitReloadTrait||!host.unitRepairTrait||
        host.garrisonTrait||host.unitOrderTrait?.isIdle?.()!==true||host.poweredTrait?.isPoweredOn?.()!==true||
        !r.dock?.includes(host.name)||link.reservedDock||link.canSellAtDock?.(unit)!==true||
        !host.dockTrait?.isDocked?.(unit)||!host.dockTrait?.occupiesDockTile?.(unit)||
        host.dockTrait.getDockedUnits().length!==1||host.dockTrait.hasReservedDockAt?.(0)!==false||
        host.dockTrait.getDockTile(0)!==unit.tile)return;
    const tile=unit.tile,hostTile=host.tile;
    if(!tile||!hostTile||map?.tiles?.getByMapCoords(tile.rx,tile.ry)!==tile||
        map.tiles.getByMapCoords(hostTile.rx,hostTile.ry)!==hostTile||
        !map.mapBounds.isWithinBounds(tile)||!map.mapBounds.isWithinBounds(hostTile)||
        tile.landType!==LandType.Clear||hostTile.landType!==LandType.Clear||tile.rampType!==0||
        map.tileOccupation.getBridgeOnTile(tile)||map.tileOccupation.getBridgeOnTile(hostTile)||
        map.getTileZone(tile)!==ZoneType.Ground||!map.getGroundObjectsOnTile(tile).includes(unit))return;
    // Actual all-layer tile occupation, not just a membership/reservation
    // pointer. Allow exactly the actor and, if its real footprint occupies
    // this berth, the identical host. Do not infer a native depot cell or
    // admit an additional ground/air/overlay/terrain occupant.
    const occupants=map.getObjectsOnTile?.(tile);
    if(!Array.isArray(occupants)||occupants.length<1||occupants.length>2||
        occupants.filter(o=>o===unit).length!==1||occupants.some(o=>o!==unit&&o!==host))return;
    let provider:any;
    for(const b of owner.buildings??[]){
        const p=b.rules,bonuses=p?.factoryPlantBonuses;
        if(!bonuses)continue;
        // Reject both additional and unsettled providers instead of silently
        // dropping a provider which native might still have in its live list.
        if(provider||b.owner!==owner||!live(world,b)||exceptional(b)||!b.isBuilding?.()||b.buildStatus!==BuildStatus.Ready||
            !p.ini?.getBool("FactoryPlant")||p.ini.getNumber("UnitsCostBonus",1)!==.75||
            bonuses.Units!==.75||bonuses.Infantry!==1||bonuses.Aircraft!==1||bonuses.Buildings!==1||bonuses.Defenses!==1||
            p.phobosFactoryPlantTypes||p.naval||p.waterBound||p.needsEngineer||p.cloning||p.grinding||
            p.refinery||p.unitRepair||p.unitReload||p.helipad||p.hospital||b.factoryTrait||b.dockTrait||b.garrisonTrait||
            b.getFoundation?.()?.custom||p.aresBuilding?.cloningFacility||p.aresBuilding?.factoryExplicitOnly||
            p.aresBuilding?.isPassable||p.aresAntaresType?.convert||p.aresAntaresType?.fakeOf||
            b.unitOrderTrait?.isIdle?.()!==true||(b.poweredTrait&&b.poweredTrait.isPoweredOn()!==true))return;
        provider=b;
    }
    if(!provider)return;
    const cost=r.cost,current=cost*.75,refund=current*.5;
    // The selected native ordinary no-Soylent quote first truncates the
    // current cost product, then truncates its refund fraction. Here both
    // products are exact integers under binary32 and Number, with the
    // existing executable current production quote as an independent witness.
    if(Math.fround(cost)!==cost||!positiveInt(current)||!positiveInt(refund)||
        Math.fround(Math.fround(cost)*Math.fround(.75))!==current||
        Math.fround(Math.fround(current)*Math.fround(.5))!==refund||
        cost*.5!==historicalRefund||historicalRefund<=refund||
        resolveAresFactoryPlantCost(r,owner,rules.npatchEdition,rules.phobosEdition)!==current||
        owner.credits+refund>0x7fffffff)return;
    return refund;
}
