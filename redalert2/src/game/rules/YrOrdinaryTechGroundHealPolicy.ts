import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {VeteranAbility} from "@/game/gameobject/unit/VeteranAbility";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {LandType} from "@/game/type/LandType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";
import type {MultiEngineerPolicy} from "./MultiEngineerPolicy";
import {isMountedStockYrLegacyProfile,type YrAreaArmorProfile} from "./YrOrdinaryAreaArmorPolicy";

export const YR_ORDINARY_TECH_GROUND_HEAL_POLICY="yr-ordinary-captured-tech-ground-heal-v1" as const;
export type YrOrdinaryTechGroundHealPolicy=typeof YR_ORDINARY_TECH_GROUND_HEAL_POLICY|"legacy";
export function resolveYrOrdinaryTechGroundHealPolicy(profile:YrAreaArmorProfile|undefined,policy:MultiEngineerPolicy,npatch:string,phobos:string):YrOrdinaryTechGroundHealPolicy{
    return isMountedStockYrLegacyProfile(profile,policy,npatch,phobos)?YR_ORDINARY_TECH_GROUND_HEAL_POLICY:"legacy";
}
const positiveInt=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=0x7fffffff;
const integerKey=(section:any,key:string):number|undefined=>{
    const raw=section?.getString(key).trim()??"",n=Number(raw);
    return /^\d+$/.test(raw)&&positiveInt(n)?n:undefined;
};
const rawGrant=(section:any)=>section?.getString("UnitsGainSelfHeal").trim().toLowerCase()??"";
const absentGrant=(value:string)=>["","0","no","false","off"].includes(value);
const real=(game:any,obj:any,owner:any)=>!!obj&&obj.owner===owner&&obj.isSpawned&&!obj.isDestroyed&&!obj.isDisposed&&!obj.limboData&&
    game.getWorld?.()?.hasObjectId?.(obj.id)&&game.getWorld().getObjectById(obj.id)===obj&&owner.getOwnedObjectById?.(obj.id)===obj;
const ordinaryGround=(game:any,obj:any)=>{
    const tile=obj.tile,map=game.map;
    return tile&&map?.tiles?.getByMapCoords(tile.rx,tile.ry)===tile&&map.mapBounds.isWithinBounds(tile)&&
        !obj.onBridge&&obj.tileElevation===0&&tile.rampType===0&&tile.landType===LandType.Clear&&
        !map.tileOccupation.getBridgeOnTile(tile)&&map.getTileZone(tile)===ZoneType.Ground&&map.getGroundObjectsOnTile(tile).includes(obj);
};

/** A bounded native owner-wide pulse, not the existing Ares garrison or
 * personal self-heal clock. Derive from a single real captured passive tech
 * provider at the recipient's ordinary update; there is no global grant
 * counter, cached owner, extra trait/timer, or arbitrary save state. */
export function applyYrOrdinaryTechGroundHeal(unit:any,game:any):void{
    const rules=game?.rules,r=unit.rules,owner=unit.owner,health=unit.healthTrait;
    if(rules?.yrOrdinaryTechGroundHealPolicy!==YR_ORDINARY_TECH_GROUND_HEAL_POLICY||rules.multiEngineerPolicy!=="legacy"||
        rules.npatchEdition!=="none"||rules.phobosEdition!=="none"||!unit.isVehicle?.()||!r||!health||
        owner?.isCombatant?.()!==true||owner.isAi!==false||owner.defeated||owner.resigned||
        !positiveInt(health.getHitPoints())||health.getHitPoints()>=health.getMaxHitPoints()||
        health.getMaxHitPoints()!==r.strength||!positiveInt(r.strength))return;
    const ini=rules.getIni?.(),general=ini?.getSection("General");
    if(!ini||["UnitsGainSelfHeal","InfantryGainSelfHeal","UnitsSelfHealRate","InfantrySelfHealRate","AllowSelfHealRate",
        "AIVsHumanUnitsSelfHeal","AIVsHumanInfantrySelfHeal","AIVsHumanRocketSelfHeal"].some(key=>general?.has(key)))return;
    const frames=integerKey(general,"SelfHealUnitFrames"),amount=integerKey(general,"SelfHealUnitAmount"),tick=game.currentTick;
    if(frames===undefined||amount===undefined||!Number.isSafeInteger(tick)||tick<0||tick%frames!==0)return;

    if(!real(game,unit,owner)||r.organic!==false||r.naval||r.underwater||r.speedType!==SpeedType.Track||
        r.movementZone!==MovementZone.Normal||r.locomotor!==LocomotorType.Vehicle||unit.zone!==ZoneType.Ground||
        !ordinaryGround(game,unit)||r.selfHealing||unit.veteranTrait?.hasVeteranAbility?.(VeteranAbility.SELF_HEAL)||
        r.consideredAircraft||r.balloonHover||r.teleporter||r.spawned||r.spawns||r.missileSpawn||r.passengers||r.slaved||
        r.carryall||r.deployer||r.deploysInto||r.undeploysInto||r.operatorAny||r.operator?.length||
        r.aresAntaresType?.convert||r.aresChronoPrison||r.aresAttachEffect||r.aresAntaresType?.fakeOf||
        unit.isCrashing||unit.cloakableTrait||unit.disguiseTrait||unit.harvesterTrait||unit.transportTrait||
        unit.airSpawnTrait||unit.phobosShieldTrait||unit.aresAttachEffectTrait||unit.parasiteableTrait?.isInfested?.()||
        unit.invulnerableTrait?.isActive?.()||unit.warpedOutTrait?.isActive?.()||unit.mindControllableTrait?.isActive?.()||
        unit.empTrait?.isUnderEMP?.()||unit.autoRepairTrait?.isDisabled?.()!==true)return;
    const dock=unit.traits?.find?.(DockableTrait),unitSection=ini.getSection(unit.name);
    if(dock?.dock||dock?.reservedDock||unitSection?.has("SelfHealGainType")||
        [...(unitSection?.entries?.keys?.()??[])].some((key:any)=>String(key).toLowerCase().startsWith("selfhealing.")))return;

    // Any competing/malformed live grant or custom authoring holds the whole
    // branch. A currently incomplete/selling provider cannot prove Ready.
    if(!owner.buildings||typeof owner.buildings[Symbol.iterator]!=="function")return;
    const providers:any[]=[];
    for(const b of owner.buildings){
        if(b.owner!==owner||!b.isSpawned||b.isDestroyed||b.isDisposed)continue;
        const section=ini.getSection(b.name),grant=rawGrant(section);
        if(absentGrant(grant)&&!b.rules.aresSelfHealGrant?.units)continue;
        if(grant!=="1"||section?.has("UnitsSelfHealRate")||section?.has("InfantrySelfHealRate"))return;
        providers.push(b);
    }
    if(providers.length!==1)return;
    const b=providers[0],h=b.rules,originIndex=b.initialReturnOwnerIndex;
    if(!real(game,b,owner)||!b.isBuilding?.()||b.buildStatus!==BuildStatus.Ready||h.techLevel!==-1||
        h.capturable!==true||h.needsEngineer!==true||h.returnable!==true||h.power!==0||!ordinaryGround(game,b)||
        h.naval||h.waterBound||h.unitRepair||h.unitReload||h.hospital||h.helipad||h.factory||h.canBeOccupied||
        b.factoryTrait||b.garrisonTrait||b.hospitalTrait||b.unitRepairTrait||b.unitReloadTrait||b.armedTrait||
        b.warpedOutTrait?.isActive?.()||b.empTrait?.isUnderEMP?.()||b.mindControllableTrait?.isActive?.()||
        !Number.isSafeInteger(originIndex)||originIndex<0)return;
    const origin=game.playerList?.getAll?.()[originIndex];
    if(!origin||origin===owner||origin.playerListIndex!==originIndex||!origin.isNeutral||
        origin.country?.isMultiplayerPassive!==true||origin.country?.id!==b.initialFactoryOwnerId)return;
    health.healBy(Math.min(amount,health.getMaxHitPoints()-health.getHitPoints()),b,game);
}
