import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {VeteranLevel} from "@/game/gameobject/unit/VeteranLevel";
export type OrdinaryRearmDelay = readonly [number,number] | null | undefined;
/** Missing is inherited; malformed explicit declarations hold legacy, not
 * an accidentally enabled global delay. Stable native selects the first
 * value for single, equal or descending ranges. */
export function readOrdinaryRearmDelay(value:unknown):OrdinaryRearmDelay{
 if(value===undefined)return undefined;
 if(typeof value!=="string")return null;
 const fields=value.split(",").map(x=>x.trim());
 if(fields.length<1||fields.length>2||fields.some(x=>!/^\+?\d+$/.test(x)))return null;
 const a=Number(fields[0]),b=fields.length===2?Number(fields[1]):a;
 if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<0||b<0||Math.max(a,b)>0x7fffffff)return null;
 return [a,b];
}
/** Only emitted ordinary single-shot direct ground infantry full rearm.
 * No new state: caller adds the selected value to existing serialized weapon
 * cooldown, using the existing serialized scenario PRNG only for a true range. */
export function ordinaryPhobosRearmDelay(source:any,target:any,weapon:any,engine:any,ownSlot:boolean,cooldown:number):number{
 const w=weapon?.rules,p=weapon?.projectileRules,h=weapon?.warhead?.rules,r=source?.rules;
 const authored=w?.phobosOrdinaryRearmDelay;
 const setting=authored===undefined?w?.combatDamage?.phobosOrdinaryRearmDelay:authored;
 if(!setting)return 0;
 if(engine?.rules?.phobosEdition!=="0.4.0.2"||engine.rules.npatchEdition!=="none"||!ownSlot||
    !source?.isInfantry?.()||source.owner?.isAi!==false||!source.owner?.isCombatant?.()||
    source.isSpawned!==true||source.isDestroyed||source.isDisposed||source.limboData||
    source.zone!==ZoneType.Ground||source.onBridge||source.tileElevation!==0||
    source.stance===StanceType.Paradrop||source.stance===StanceType.Deployed||
    r?.locomotor!==LocomotorType.Infantry||r.movementZone!==MovementZone.Infantry||r.speedType!==SpeedType.Foot||
    r.deployer||r.deployFire||r.isDesolator||r.isGattling||r.weaponCount||r.gunner||r.naval||r.consideredAircraft||
    source.transportTrait||source.gunnerTrait||source.deployerTrait||source.ammoTrait||
    source.veteranLevel!==VeteranLevel.None||source.warpedOutTrait?.isActive?.()||
    // DecloakToFire has already completed at the actual emitted-shot seam.
    // Hold all cloak-capable / trait-bearing actors, even when just decloaked.
    source.berserkTrait?.isActive?.()||r.cloakable||source.cloakableTrait||source.phobosInnateEffectTrait||
    source.aresAttachEffectTrait||!target?.isBuilding?.()||!target.owner?.isCombatant?.()||target.rules?.wall||
    target.isDestroyed||target.isDisposed||target.isSpawned!==true||target.tileElevation!==0||
    source.owner===target.owner||typeof engine.areFriendly!=="function"||engine.areFriendly(source,target)||
    w?.burst!==1||!Number.isSafeInteger(w.damage)||w.damage<=0||w.fireOnce||w.areaFire||w.spawner||w.limboLaunch||w.suicide||
    w.isSonic||w.isLaser||w.isMagBeam||w.isRadBeam||w.isElectricBolt||w.ambientDamage||w.radLevel||w.aresChronoPrison||
    w.useFireParticles||w.useSparkParticles||w.aresApplyDamage===false||w.hasAuthoredPhobosTargetSelection?.()!==false||
    !p?.inviso||!p.isAntiGround||p.isAntiAir||p.arcing||p.airburst||p.splits||p.shrapnelCount||
    !h||h.cellSpread!==0||h.temporal||h.mindControl||h.ivanBomb||h.bombDisarm||h.airstrike||h.psychedelic||
    h.electricAssault||h.nukeMaker||h.parasite||h.isLocomotor||h.makesDisguise||h.aresAttachEffect||
    !Number.isSafeInteger(cooldown)||cooldown<=0)return 0;
 const [a,b]=setting;
 if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<0||b<0||Math.max(a,b)+cooldown>0x7fffffff)return 0;
 return a>=b?a:engine.generateRandomInt(a,b);
}
