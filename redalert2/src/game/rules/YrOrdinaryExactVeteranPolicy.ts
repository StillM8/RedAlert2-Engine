import {isMountedStockYrLegacyProfile,isYrOrdinaryAreaArmorProjectile,type YrAreaArmorProfile} from "./YrOrdinaryAreaArmorPolicy";
import type {MultiEngineerPolicy} from "./MultiEngineerPolicy";
import {resolveAresFactoryPlantCost} from "@/extensions/ares/AresFactoryPlant";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {VeteranLevel} from "@/game/gameobject/unit/VeteranLevel";
import {DeathType} from "@/game/gameobject/common/DeathType";
import {WeaponType} from "@/game/WeaponType";
import {LandType} from "@/game/type/LandType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";

export const YR_ORDINARY_EXACT_VETERAN_POLICY="yr-ordinary-direct-exact-first-veteran-v1" as const;
export type YrOrdinaryExactVeteranPolicy=typeof YR_ORDINARY_EXACT_VETERAN_POLICY|"legacy";
export function resolveYrOrdinaryExactVeteranPolicy(profile:YrAreaArmorProfile|undefined,policy:MultiEngineerPolicy,npatch:string,phobos:string):YrOrdinaryExactVeteranPolicy{
    return isMountedStockYrLegacyProfile(profile,policy,npatch,phobos)?YR_ORDINARY_EXACT_VETERAN_POLICY:"legacy";
}
const positiveInt=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=0x7fffffff;
/** Both relevant native categories must have nominal country prices.
 * Native Record_The_Kill asks Cost_Of(victim house) for both operands.
 * Also hold nonnominal source-house price history, rather than infer it. */
function neutralPrices(game:any,owner:any,source:any,target:any):boolean{
    const ini=game.rules.getIni?.(),country=owner.country?.id,house=owner.houseName;
    const neutral=(s:any)=>!s?.has("$Inherits")&&["CostInfantryMult","CostUnitsMult"].every(k=>!s?.has(k)||/^1(?:\.0*)?$/.test(s.getString(k).trim()));
    if(!ini||typeof country!=="string"||!country||!neutral(house?ini.getSection(house):undefined))return false;
    const seen=new Set<string>();let name=country,resolved=false;
    for(let n=0;n<8&&name;n++){
        const k=name.toLowerCase(),section=ini.getSection(name);
        if(seen.has(k)||!section||!neutral(section))return false;
        seen.add(k);name=section.getString("ParentCountry").trim();
        if(!name||name.toLowerCase()===k){resolved=true;break;}
    }
    if(!resolved||!owner.buildings||typeof owner.buildings[Symbol.iterator]!=="function")return false;
    for(const b of owner.buildings){
        if(b.owner!==owner||!b.isSpawned||b.isDestroyed||b.isDisposed)continue;
        const bonus=b.rules?.factoryPlantBonuses;
        if(bonus&&(bonus.Infantry!==1||bonus.Units!==1))return false;
    }
    return resolveAresFactoryPlantCost(source.rules,owner,"none","none")===source.rules.cost&&
        resolveAresFactoryPlantCost(target.rules,owner,"none","none")===target.rules.cost;
}
const exceptional=(o:any)=>!!(o.isCrashing||o.limboData||o.cloakableTrait||o.disguiseTrait||o.transportTrait||
    o.harvesterTrait||o.airSpawnTrait||o.spawnLinkTrait||o.carryallTrait||o.phobosShieldTrait||o.aresAttachEffectTrait||
    o.mindControllerTrait||o.mindControllableTrait?.getController?.()||o.mindControllableTrait?.isActive?.()||
    o.warpedOutTrait?.isActive?.()||o.invulnerableTrait?.isActive?.()||o.empTrait?.isUnderEMP?.()||
    o.parasiteableTrait?.isInfested?.()||o.berserkTrait?.isActive?.()||o.magnetizedTrait?.isActive?.()||
    o.temporalTrait?.getTarget?.()||o.rules?.aresVeterancy||o.rules?.aresPromotionType||o.rules?.aresAntaresType?.fakeOf||
    o.rules?.aresAntaresType?.convert||o.rules?.aresChronoPrison||o.rules?.aresAttachEffect||o.rules?.spawned||
    o.rules?.spawns||o.rules?.missileSpawn||o.rules?.consideredAircraft||o.rules?.teleporter||o.rules?.balloonHover||
    o.rules?.passengers||o.rules?.operatorAny||o.rules?.operator?.length||o.rules?.deployer||o.rules?.deploysInto);
const present=(game:any,o:any,destroyed:boolean)=>{
    const owner=o.owner,tile=o.tile,world=game.getWorld?.(),map=game.map;
    return o.isSpawned===true&&o.isDestroyed===destroyed&&!o.isDisposed&&
        owner?.isCombatant?.()===true&&owner.isAi===false&&!owner.defeated&&!owner.resigned&&
        Number.isSafeInteger(owner.playerListIndex)&&game.playerList?.getAll?.()[owner.playerListIndex]===owner&&
        world?.hasObjectId?.(o.id)===true&&world.getObjectById(o.id)===o&&owner.getOwnedObjectById?.(o.id)===o&&
        tile&&o.zone===ZoneType.Ground&&!o.onBridge&&o.tileElevation===0&&
        map?.tiles?.getByMapCoords(tile.rx,tile.ry)===tile&&map.mapBounds.isWithinBounds(tile)&&tile.rampType===0&&
        tile.landType===LandType.Clear&&!map.tileOccupation.getBridgeOnTile(tile)&&
        map.getTileZone(tile)===ZoneType.Ground&&map.getGroundObjectsOnTile(tile).includes(o);
};

/** Native exact one-rank-from-zero award. Map that exact rank to the existing
 * XP storage scale (one historical threshold, zero remainder), not a new
 * numerator, cumulative floating model, price calculation, or promotion
 * state. Any unproven pricing/attribution/status/history uses legacy XP. */
export function quoteYrOrdinaryExactFirstVeteran(game:any,source:any,target:any,weapon:any,attribution:any,
    recipient:any,level:number,xp:number,legacyThreshold:number,legacyGain:number):number|undefined{
    const rules=game?.rules,s=source?.rules,t=target?.rules,w=weapon?.rules,p=weapon?.projectileRules,h=weapon?.warhead?.rules;
    if(rules?.yrOrdinaryExactVeteranPolicy!==YR_ORDINARY_EXACT_VETERAN_POLICY||rules.multiEngineerPolicy!=="legacy"||
        rules.npatchEdition!=="none"||rules.phobosEdition!=="none"||level!==VeteranLevel.None||xp!==0||
        !s||!t||source===target||attribution?.source!==source||attribution.sourcePlayer!==source.owner||recipient?.object!==source||recipient.multiplier!==1||
        attribution.passenger||attribution.spawner||attribution.airstrikeDesignator||attribution.firingPassenger||attribution.firingGarrison||
        !source.isInfantry?.()||!target.isVehicle?.()||s.trainable!==true||source.veteranLevel!==VeteranLevel.None||
        target.veteranLevel!==VeteranLevel.None||target.deathType!==DeathType.Normal||target.healthTrait?.getHitPoints?.()!==0||
        t.dontScore||t.insignificant||source.owner===target.owner||game.areFriendly?.(source,target)!==false||
        !present(game,source,false)||!present(game,target,true)||exceptional(source)||exceptional(target))return;
    if(s.organic!==true||s.movementZone!==MovementZone.Infantry||s.locomotor!==LocomotorType.Infantry||s.speedType!==SpeedType.Foot||
        t.organic!==false||t.naval||t.underwater||t.movementZone!==MovementZone.Normal||t.locomotor!==LocomotorType.Vehicle||t.speedType!==SpeedType.Track||
        weapon!==source.primaryWeapon||weapon.gameObject!==source||weapon.type!==WeaponType.Primary||
        source.attackTrait?.currentTarget?.obj!==target||!w||!p||!h||!p.inviso||h.cellSpread!==0||
        !isYrOrdinaryAreaArmorProjectile(w,p,h))return;
    if(!positiveInt(s.cost)||!positiveInt(t.cost)||source.purchaseValue!==s.cost||target.purchaseValue!==t.cost||
        (s.effectiveCost!==undefined&&s.effectiveCost!==s.cost)||(t.effectiveCost!==undefined&&t.effectiveCost!==t.cost)||
        s.aresGeneralVeteranRatio!==undefined||s.aresUnit?.other?.factoryPlantMultiplier!==undefined&&s.aresUnit.other.factoryPlantMultiplier!==1||
        t.aresUnit?.other?.factoryPlantMultiplier!==undefined&&t.aresUnit.other.factoryPlantMultiplier!==1||
        !neutralPrices(game,source.owner,source,target)||!neutralPrices(game,target.owner,source,target))return;
    const ratio=rules.general.veteran.veteranRatio,cap=rules.general.veteran.getVeteranCap?.();
    const exact=s.cost*ratio;
    if(!positiveInt(ratio)||cap!==VeteranLevel.Elite||!positiveInt(exact)||
        Math.fround(s.cost)!==s.cost||Math.fround(ratio)!==ratio||Math.fround(exact)!==exact||
        Math.fround(Math.fround(s.cost)*Math.fround(ratio))!==exact||
        t.cost!==exact||Math.fround(t.cost)!==t.cost||legacyGain!==exact||legacyThreshold!==exact+1)return;
    return legacyThreshold;
}
