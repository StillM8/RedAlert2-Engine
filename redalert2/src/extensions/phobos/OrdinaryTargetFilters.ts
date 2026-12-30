import {LandType} from "@/game/type/LandType";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";
import {WeaponType} from "@/game/WeaponType";

const targetBits:Readonly<Record<string,number>>=Object.freeze({none:0,land:1,water:2,empty:4,infantry:8,units:16,buildings:32,all:63});
const houseBits:Readonly<Record<string,number>>=Object.freeze({none:0,owner:1,self:1,allies:2,ally:2,team:3,enemies:4,enemy:4,all:7});
export type OrdinaryPhobosTargetMasks={target?:number;houses?:number};
/** Only exactly authored, supported scalar lists. Unsupported lists retain the
 * previous engine route, not a claim to interpret unknown native tokens. */
function mask(value:unknown,table:Readonly<Record<string,number>>):number|undefined{
 if(typeof value!=="string"||!value.trim())return undefined;
 const names=value.split(",").map(x=>x.trim().toLowerCase());
 if(names.some(n=>!Object.prototype.hasOwnProperty.call(table,n)))return undefined;
 return names.reduce((m,n)=>m|table[n],0);
}
export function readOrdinaryPhobosTargetMasks(section:{get(key:string):unknown}):OrdinaryPhobosTargetMasks{
 return {target:mask(section.get("CanTarget"),targetBits),houses:mask(section.get("CanTargetHouses"),houseBits)};
}
/** Shared human ordinary primary/secondary ground weapon eligibility.
 * Explicit orders, passive acquisition and retaliation use this same predicate.
 * This narrows existing eligibility; it never grants force-fire, sight,
 * armor, ammunition, task or special weapon permission. Cell-only shots,
 * aircraft/naval, strange buildings, AI, special and mixed profiles held. */
export function ordinaryPhobosTargetPermitted(masks:OrdinaryPhobosTargetMasks|undefined,weaponType:WeaponType,w:any,p:any,h:any,source:any,target:any,cell:any,game:any):boolean{
 if(!masks||(masks.target===undefined&&masks.houses===undefined)||
    game?.rules?.phobosEdition!=="0.4.0.2"||game.rules.npatchEdition!=="none"||
    (weaponType!==WeaponType.Primary&&weaponType!==WeaponType.Secondary)||
    source?.zone!==ZoneType.Ground||source.owner?.isAi!==false||
    // Ordinary infantry are inherently organic; keep the existing vehicle-only
    // Organic exclusion and admit only genuine Foot/Infantry/Infantry shooters.
    !(source.isVehicle?.()&&source.rules?.locomotor===LocomotorType.Vehicle&&
      source.rules?.movementZone===MovementZone.Normal&&source.rules?.speedType===SpeedType.Track&&!source.rules?.organic||
      source.isInfantry?.()&&source.rules?.locomotor===LocomotorType.Infantry&&
      source.rules?.movementZone===MovementZone.Infantry&&source.rules?.speedType===SpeedType.Foot&&
      source.stance!==StanceType.Paradrop&&source.stance!==StanceType.Deployed&&source.stance!==StanceType.Cheer&&
      !source.rules?.engineer&&!source.rules?.agent&&!source.rules?.infiltrate&&!source.rules?.occupier&&
      !source.rules?.c4&&!source.rules?.harvester)||
    source.rules?.consideredAircraft||source.rules?.balloonHover||
    source.rules?.teleporter||source.rules?.spawned||source.rules?.missileSpawn||
    !source.owner?.isCombatant?.()||!target?.owner?.isCombatant?.()||
    (!target.isInfantry?.()&&!target.isVehicle?.()&&!target.isBuilding?.())||
    (!target.isBuilding?.()&&target.zone!==ZoneType.Ground)||source.rules?.naval||target.rules?.naval||
    target.rules?.consideredAircraft||target.rules?.balloonHover||
    (target.isInfantry?.()&&target.stance===StanceType.Paradrop)||
    (target.isVehicle?.()&&(target.rules?.locomotor!==LocomotorType.Vehicle||target.rules?.movementZone!==MovementZone.Normal||
      target.rules?.speedType!==SpeedType.Track||target.rules?.organic||target.rules?.teleporter))||source.onBridge||target.onBridge||
    source.rules?.isGattling||source.rules?.weaponCount||source.rules?.gunner||source.rules?.deployer||
    source.rules?.deployFire||source.rules?.isDesolator||source.rules?.openTopped||
    source.transportTrait||source.gunnerTrait||source.rules?.aresUnit?.reload?.noAmmoWeapon!==undefined&&source.rules.aresUnit.reload.noAmmoWeapon>=0||
    !p?.inviso||!p.isAntiGround||p.isAntiAir||p.arcing||p.airburst||p.splits||p.shrapnelCount||
    !Number.isFinite(w?.damage)||w.damage<=0||w.burst!==1||w.areaFire||w.limboLaunch||w.spawner||
    w.suicide||w.isSonic||w.isLaser||w.isMagBeam||w.isRadBeam||w.isElectricBolt||w.ambientDamage||w.aresChronoPrison||
    h?.cellSpread!==0||h.temporal||h.mindControl||h.ivanBomb||h.bombDisarm||h.airstrike||h.psychedelic||
    h.electricAssault||h.nukeMaker||h.parasite||h.isLocomotor||h.makesDisguise)return true;
 const t=masks.target;
 if(t!==undefined&&t!==targetBits.all){
  if(t===0)return false;
  const terrain=t&(targetBits.land|targetBits.water);
  if(terrain&&typeof cell?.landType!=="number")return true; // unqualified missing cell context
  if(terrain&&!(terrain&(cell.landType===LandType.Water?targetBits.water:targetBits.land)))return false;
  const contents=t&(targetBits.empty|targetBits.infantry|targetBits.units|targetBits.buildings);
  const category=target.isInfantry()?targetBits.infantry:target.isVehicle()?targetBits.units:targetBits.buildings;
  if(contents&&!(contents&category))return false;
 }
 const house=masks.houses;
 if(house!==undefined&&house!==houseBits.all){
  if(!source.owner||!target.owner||typeof game.alliances?.areAllied!=="function")return true;
  const relation=source.owner===target.owner?houseBits.owner:game.alliances.areAllied(source.owner,target.owner)?houseBits.allies:houseBits.enemies;
  if(!(house&relation))return false;
 }
 return true;
}
