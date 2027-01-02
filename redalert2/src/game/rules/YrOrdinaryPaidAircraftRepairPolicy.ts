import {ObjectType} from "@/engine/type/ObjectType";
import {FactoryType} from "@/game/rules/TechnoRules";
import {FactoryStatus} from "@/game/gameobject/trait/FactoryStatus";
import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {VeteranLevel} from "@/game/gameobject/unit/VeteranLevel";
import {LandType} from "@/game/type/LandType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {SpeedType} from "@/game/type/SpeedType";
import {MovementZone} from "@/game/type/MovementZone";
import {QueueStatus} from "@/game/player/production/ProductionQueue";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {YR_ORDINARY_AREA_ARMOR_POLICY} from "./YrOrdinaryAreaArmorPolicy";

export const YR_ORDINARY_PAID_AIRCRAFT_REPAIR_POLICY="yr-ordinary-paid-aircraft-whole-repair-v1" as const;
export const ORDINARY_PAID_AIRCRAFT_ORIGIN_KEY="ordinaryPaidAircraftRepairOrigin" as const;
export interface OrdinaryPaidAircraftRepairOrigin {
    readonly version:1;
    readonly actor:number;
    readonly typeIndex:number;
    readonly owner:number;
    readonly factory:number;
    readonly price:number;
    readonly tick:number;
    readonly slot:0;
}
const int32=(v:number)=>Number.isSafeInteger(v)&&v>0&&v<=0x7fffffff;
const index=(v:number)=>Number.isSafeInteger(v)&&v>=0&&v<=0x7fffffff;
const selected=(world:any)=>world?.rules?.yrOrdinaryAreaArmorPolicy===YR_ORDINARY_AREA_ARMOR_POLICY&&
    world.rules.multiEngineerPolicy==="legacy"&&world.rules.npatchEdition==="none"&&world.rules.phobosEdition==="none";
const canonical=(world:any,o:any)=>!!o&&index(o.id)&&o.isSpawned&&!o.isDestroyed&&!o.isDisposed&&!o.limboData&&
    world.getWorld?.()?.hasObjectId?.(o.id)&&world.getWorld().getObjectById(o.id)===o&&
    o.owner?.getOwnedObjects?.(true)?.includes(o);
const rawNo=(s:any,keys:string[])=>keys.every(k=>s.get(k)===undefined||/^no$/i.test(s.get(k)));
const rawYes=(s:any,keys:string[])=>keys.every(k=>/^yes$/i.test(s.get(k)??""));
const ground=(world:any,t:any)=>!!t&&world.map.tiles.getByMapCoords(t.rx,t.ry)===t&&
    world.map.mapBounds.isWithinBounds(t)&&t.landType===LandType.Clear&&t.rampType===0&&
    world.map.getTileZone(t)===ZoneType.Ground&&!world.map.tileOccupation.getBridgeOnTile(t);

function ordinaryType(world:any,u:any):boolean {
    const r=u?.rules,o=u?.owner,a=r?.aresUnit?.reload;
    if(!selected(world)||!canonical(world,u)||!r||!o||o.isAi!==false||o.isCombatant?.()!==true||o.isNeutral||o.isObserver||
        o.tiberiumStorage!==0||!Number.isSafeInteger(o.credits)||o.credits<0||!u.isAircraft?.()||
        r.type!==ObjectType.Aircraft||world.rules.aircraftRules.get(r.name)!==r||!index(r.index)||
        r.airportBound!==true||r.fighter!==true||r.landable!==true||r.manualReload!==true||
        r.organic!==false||r.naval!==false||r.locomotor!==LocomotorType.Aircraft||r.speedType!==SpeedType.Winged||r.movementZone!==MovementZone.Fly||
        r.consideredAircraft||r.balloonHover||r.teleporter||r.spawned||r.spawns||r.missileSpawn||r.passengers||
        r.carryall||r.slaved||r.deployer||r.deploysInto||r.undeploysInto||r.operatorAny||r.operator?.length||
        r.clonedAt?.length||r.clonedAs||r.builtAt?.length||r.factoryOwners?.length||r.factoryOwnersForbidden?.length||
        r.aresAntaresType?.convert||r.aresAntaresType?.fakeOf||r.aresChronoPrison||r.aresAttachEffect||
        u.aresAirRateTrait||u.spawnLinkTrait||u.airSpawnTrait||u.carryallTrait||u.transportTrait||u.missileSpawnTrait||
        u.cloakableTrait||u.disguiseTrait||u.phobosShieldTrait||u.aresAttachEffectTrait||u.isCrashing||
        u.parasiteableTrait?.isInfested?.()||u.parasiteableTrait?.isParalyzed?.()||
        u.invulnerableTrait?.isActive?.()||u.warpedOutTrait?.isActive?.()||u.magnetizedTrait?.isActive?.()||
        u.mindControllableTrait?.isActive?.()||u.mindControllerTrait?.isActive?.()||u.empTrait?.isUnderEMP?.()||
        u.veteranLevel!==VeteranLevel.None||u.guardMode||
        a?.rate!==undefined||(a&&a.reloadAmount!==1)||a?.emptyReloadAmount!==undefined||
        (a&&a.noAmmoAmount!==0)||(a&&a.noAmmoWeapon!==-1)||
        r.aresUnit?.other?.factoryPlantMultiplier!==undefined&&r.aresUnit.other.factoryPlantMultiplier!==1)return false;
    const raw=world.rules.getIni().getSection(r.name),price=r.cost,max=u.healthTrait?.getMaxHitPoints?.(),ammo=r.ammo;
    if(!raw||!rawYes(raw,["AirportBound","Fighter","Landable","ManualReload"])||
        !rawNo(raw,["Organic","Naval","Underwater","ConsideredAircraft","BalloonHover","Teleporter","Spawned","MissileSpawn","Carryall","Deployer"])||
        !int32(price)||!int32(max)||max!==r.strength||price!==r.effectiveCost||price!==u.purchaseValue||
        raw.get("Cost")!==String(price)||raw.get("Strength")!==String(max)||!int32(ammo)||raw.get("Ammo")!==String(ammo)||
        u.ammoTrait?.ammo!==ammo||u.ammoTrait.isFull()!==true||r.dock?.length!==1||!u.airportBoundTrait)return false;
    for(const b of o.buildings??[]){
        const bonus=b.rules?.factoryPlantBonuses?.Aircraft;
        if(b.owner===o&&b.isSpawned&&!b.isDestroyed&&!b.isDisposed&&
            (bonus!==undefined&&bonus!==1||b.factoryTrait?.isCloningVats||b.rules?.cloning||b.rules?.aresBuilding?.cloningFacility))return false;
    }
    return true;
}

function ordinaryPad(world:any,u:any,h:any):boolean {
    const r=h?.rules,o=u?.owner,f=h?.getFoundation?.(),raw=r&&world.rules.getIni().getSection(r.name);
    if(!canonical(world,h)||!h.isBuilding?.()||h.owner!==o||!r||r.type!==ObjectType.Building||world.rules.buildingRules.get(r.name)!==r||
        h.buildStatus!==BuildStatus.Ready||h.healthTrait?.health!==100||!f||f.custom||!int32(f.width)||!int32(f.height)||
        r.helipad!==true||r.unitReload!==true||r.numberOfDocks!==1||r.naval||r.waterBound||r.underwater||r.refinery||r.hospital||
        r.needsEngineer||r.cloning||r.grinding||r.bunker||r.canBeOccupied||r.deployTime||r.deployer||r.deploysInto||r.undeploysInto||r.passengers||
        r.phobosGroundDockRepair||r.aresBuilding?.cloningFacility||r.aresBuilding?.factoryExplicitOnly||r.aresBuilding?.isPassable||
        r.aresBuilding?.fake||r.aresBuilding?.tunnel||h.garrisonTrait||h.transportTrait||h.hospitalTrait||h.tankBunkerTrait||
        h.tunnelTrait||h.aresUpgradeTrait||h.aresAdvancedRubbleTrait||h.aresSecretLabPlanTrait||h.superWeaponTrait||h.superWeaponTraits?.length||
        !h.helipadTrait||!h.unitReloadTrait||!h.unitRepairTrait||h.factoryTrait?.type!==FactoryType.AircraftType||
        h.factoryTrait.status!==FactoryStatus.Idle||h.factoryTrait.isCloningVats||h.factoryTrait.deliveringUnit!==undefined||
        h.factoryTrait.deliveryRally!==undefined||h.unitOrderTrait?.isIdle?.()!==true||
        h.warpedOutTrait?.isActive?.()||h.empTrait?.isUnderEMP?.()||h.poweredTrait?.isPoweredOn?.()!==true||
        !raw||!rawYes(raw,["Helipad","UnitReload","Powered"])||raw.get("Factory")!=="AircraftType"||raw.get("NumberOfDocks")!=="1"||
        !rawNo(raw,["WaterBound","Underwater","Naval","Cloning","Grinding","Bunker","CanBeOccupied","Hospital","InfantryAbsorb","UnitAbsorb"])||
        u.rules.dock[0]!==h.name||u.airportBoundTrait.preferredAirport!==h||!ground(world,h.tile)||!ground(world,u.tile)||
        u.zone!==ZoneType.Ground||u.onBridge||u.tileElevation!==0||
        u.unitOrderTrait?.isIdle?.()!==true||u.moveTrait?.isMoving?.()!==false||u.moveTrait?.isIdle?.()!==true||
        u.moveTrait?.isDisabled?.()||u.attackTrait?.isSettledWithoutTargets?.()!==true)return false;
    const link=u.traits?.find?.(DockableTrait),dock=h.dockTrait;
    if(link?.dock!==h||link.reservedDock||!dock?.isDocked?.(u)||!dock.occupiesDockTile?.(u)||
        dock.getDockTile(0)!==u.tile||dock.getDockedUnits().length!==1||dock.hasReservedDockAt?.(0)!==false)return false;
    const occupants=world.map.getGroundObjectsOnTile(u.tile);
    if(!occupants.includes(u)||occupants.some((x:any)=>x!==u&&x!==h))return false;
    for(const other of world.getWorld().getAllObjects())
        if(other!==h&&other.dockTrait&&(other.dockTrait.isDocked(u)||other.dockTrait.hasReservedDockForUnit(u)))return false;
    return true;
}

function quoteMath(world:any,u:any):{step:number;fee:number}|undefined {
    const repair=world.rules.general.repair,step=repair.repairStep,percent=repair.repairPercent,rate=repair.reloadRate,
        raw=u.rules.cost,max=u.healthTrait.getMaxHitPoints(),general=world.rules.getIni().getSection("General");
    if(!general||!int32(step)||step>max||general.get("RepairStep")!==String(step)||
        !Number.isFinite(percent)||percent<=0||percent>1||
        (general.get("RepairPercent")!==String(percent*100)+"%"&&general.get("RepairPercent")!==String(percent))||
        !Number.isFinite(rate)||rate<=0||general.get("ReloadRate")!==String(rate)||
        general.get("ConditionGreen")!==undefined&&!/^1(?:\.0*)?$/.test(general.get("ConditionGreen")))return;
    const denominator=Math.floor(max/step),base=Math.floor(raw/denominator),
        fee=Math.floor(base*percent),boundary=Math.floor(Math.fround(Math.fround(base)*Math.fround(percent)));
    if(fee!==boundary||!Number.isSafeInteger(fee)||fee<0||fee>0x7fffffff)return;
    return {step,fee:Math.max(1,fee)};
}

/** Mint only within the real factory delivery, after the actual spawn/dock
 * but before the sole Ready ticket is consumed. No preplaced inference. */
export function recordOrdinaryPaidAircraftRepairOrigin(world:any,u:any,h:any,item:any,slot:number):void {
    if(slot!==0||!ordinaryType(world,u)||!ordinaryPad(world,u,h)||!quoteMath(world,u)||
        u.healthTrait.getHitPoints()!==u.healthTrait.getMaxHitPoints())return;
    const o=u.owner,p=o.production,q=p?.getQueueForFactory?.(FactoryType.AircraftType),price=u.rules.cost;
    if(!q||p.getPrimaryFactory(FactoryType.AircraftType)!==h||p.usesAresFactoryRouting?.(u.rules)||
        q.status!==QueueStatus.Ready||q.currentSize!==1||q.getFirst()!==item||item?.rules!==u.rules||item.quantity!==1||
        item.creditsEach!==price||item.creditsSpent!==price||item.creditsSpentLeftover!==0||item.progress!==1||
        !index(o.playerListIndex)||!index(world.currentTick))return;
    const proof:OrdinaryPaidAircraftRepairOrigin=Object.freeze({version:1,actor:u.id,typeIndex:u.rules.index,
        owner:o.playerListIndex,factory:h.id,price,tick:world.currentTick,slot:0});
    u.traits.find(DockableTrait)?.recordOrdinaryPaidAircraftRepairOrigin(proof);
}

/** Existing repair callback only. Full magazine before the later reload
 * trait tick, exact original paid pad and live nominal no-discount proof.
 * No timing, movement, reload, mission or departure change. */
export function quoteYrOrdinaryPaidAircraftRepairPulse(world:any,u:any,h:any):{step:number;fee:number}|undefined {
    const origin:OrdinaryPaidAircraftRepairOrigin|undefined=u?.traits?.find?.(DockableTrait)?.getOrdinaryPaidAircraftRepairOrigin?.();
    if(!origin||!ordinaryType(world,u)||!ordinaryPad(world,u,h)||origin.version!==1||origin.actor!==u.id||
        origin.typeIndex!==u.rules.index||origin.owner!==u.owner.playerListIndex||origin.factory!==h.id||
        origin.price!==u.rules.cost||origin.slot!==0||!index(origin.tick)||origin.tick>=world.currentTick)return;
    const p=u.owner.production,q=p?.getQueueForFactory?.(FactoryType.AircraftType),hp=u.healthTrait.getHitPoints();
    if(!q||q.status!==QueueStatus.Idle||q.currentSize!==0||p.getPrimaryFactory(FactoryType.AircraftType)!==h||
        p.usesAresFactoryRouting?.(u.rules)||!int32(hp)||hp>=u.healthTrait.getMaxHitPoints())return;
    return quoteMath(world,u);
}
