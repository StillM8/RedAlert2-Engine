import { selectAresPromotableValue } from "./AresTechnoUnitRules";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { Warhead } from "@/game/Warhead";
import { CollisionType } from "@/game/gameobject/unit/CollisionType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { SpeedType } from "@/game/type/SpeedType";
import { MovementZone } from "@/game/type/MovementZone";
import {WarheadRules} from "@/game/rules/WarheadRules";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {VeteranAbility} from "@/game/gameobject/unit/VeteranAbility";
import {hasSpecialOrdinaryCrushTypeRules} from "./AresCrushScope";

/**
 * Antares 3.0p1 `CrushDamage.*` and `CrushDamage.Warhead`.
 *
 * The reference is Antares' src/Ext/Techno/Hooks.cpp
 * (UnitClass_CrushCell_CrushDamage):
 *
 *     auto const pWarhead = pExt->CrushDamageWarhead.Get(
 *         RulesClass::Instance->C4Warhead);
 *     auto damage = pExt->CrushDamage.Get(pTechno);
 *     if(pWarhead && damage) {
 *         pThis->ReceiveDamage(&damage, 0, pWarhead, nullptr, false, false, nullptr);
 *     }
 *
 * The victim type provides the authored amount and rank; pThis is the
 * crusher, not the victim. Native ReceiveDamage has no attacker or house.
 * The selected warhead defaults to the shared C4 warhead.
 */
export function resolveAresCrushDamage(
    victimRules: { aresUnit?: { crush?: { damage: { rookie: number; veteran: number; elite: number } } } } | undefined,
    victimLevel: number | undefined,
): number {
    const damage = victimRules?.aresUnit?.crush?.damage;
    if (!damage) {
        return 0;
    }
    const rank = victimLevel === undefined
        ? VeteranLevel.None
        : victimLevel;
    return selectAresPromotableValue(damage, rank);
}

/** Some traits are factory-installed only on special types, others are on
 * ordinary types too and therefore must be checked for actual active state. */
function plainCrushActor(actor:any):boolean {
    const r=actor?.rules;
    return !!r&&!hasSpecialOrdinaryCrushTypeRules(r.ini)&&
        !r.deployer&&!r.harvester&&!r.slaved&&!r.poweredUnit&&!r.operatorAny&&!r.operator?.length&&
        !r.cloakable&&!r.aresAntaresType?.convert&&!r.ares?.poweredBy?.providers?.length&&
        !r.aresAttachEffect&&!r.canDisguise&&!r.isGattling&&!r.explodes&&!r.crashable&&!r.engineer&&!r.agent&&
        !actor.deployerTrait&&!actor.harvesterTrait&&!actor.aresConvertTrait&&!actor.robotControlTrait&&
        !actor.aresPoweredByTrait&&!actor.poweredTrait&&!actor.operatorTrait&&!actor.cloakableTrait&&
        !actor.aresAttachEffectTrait&&!actor.disguiseTrait&&!actor.crashableTrait&&!actor.phobosShieldTrait&&
        !actor.parasiteableTrait?.isInfested?.()&&!actor.magnetizedTrait?.isActive?.()&&
        !actor.berserkTrait?.isActive?.()&&!actor.invulnerableTrait?.isActive?.()&&
        !(actor.empTrait?.getRemainingFrames?.()>0)&&!actor.aresDriverTrait?.isDriverKilled?.()&&
        actor.aresVehicleHijackerTrait?.captureState?.().hijackerId==null&&
        ![VeteranAbility.CLOAK,VeteranAbility.EXPLODES,VeteranAbility.C4,VeteranAbility.CRUSHER]
            .some(ability=>actor.veteranTrait?.hasVeteranAbility?.(ability));
}

/** Only genuine ordinary ground walkover, not teleport/bridge/hover or
 * mixed/special unit combinations. Keep unsupported legacy paths untouched. */
function isOrdinaryCrushPair(victim:any,crusher:any,game:any,ordinaryMovement:boolean):boolean {
    const v=victim?.rules,c=crusher?.rules;
    const omniCrusher=c?.ini?.get?.("OmniCrusher");
    return ordinaryMovement&&game.rules?.npatchEdition==="none"&&game.rules?.phobosEdition==="none"&&
        victim?.isInfantry?.()===true&&crusher?.isVehicle?.()===true&&victim.isSpawned&&crusher.isSpawned&&
        victim.stance!==StanceType.Deployed&&victim.stance!==StanceType.Paradrop&&
        plainCrushActor(victim)&&plainCrushActor(crusher)&&
        !victim.isDestroyed&&!crusher.isDestroyed&&!victim.isDisposed&&!crusher.isDisposed&&!victim.isCrashing&&!crusher.isCrashing&&
        victim.zone===ZoneType.Ground&&crusher.zone===ZoneType.Ground&&!victim.onBridge&&!crusher.onBridge&&
        !victim.limboData&&!crusher.limboData&&!victim.bunkerLinkedItem&&!crusher.bunkerLinkedItem&&
        victim.tile===crusher.tile&&victim.owner?.isCombatant?.()===true&&crusher.owner?.isCombatant?.()===true&&
        victim.owner!==crusher.owner&&!game.areFriendly(victim,crusher)&&v?.crushable===true&&c?.crusher===true&&crusher.crusher===true&&
        v.locomotor===LocomotorType.Infantry&&v.speedType===SpeedType.Foot&&v.movementZone===MovementZone.Infantry&&
        c.locomotor===LocomotorType.Vehicle&&c.speedType===SpeedType.Track&&
        (c.movementZone===MovementZone.Normal||c.movementZone===MovementZone.Crusher)&&
        !v.consideredAircraft&&!c.consideredAircraft&&!v.naval&&!c.naval&&!v.balloonHover&&!c.balloonHover&&
        !c.organic&&!v.ini?.has?.("$Inherits")&&!c.ini?.has?.("$Inherits")&&
        (omniCrusher===undefined||(typeof omniCrusher==="string"&&/^(no|0|false|off)$/i.test(omniCrusher.trim())))&&
        !c.ini?.has?.("OmniCrusher.Aggressive")&&!crusher.transportTrait&&!victim.transportTrait&&
        !victim.mindControllableTrait?.isActive?.()&&!crusher.mindControllableTrait?.isActive?.()&&
        !victim.warpedOutTrait?.isActive?.()&&!crusher.warpedOutTrait?.isActive?.()&&
        !!crusher.healthTrait&&!!victim.healthTrait;
}

function hasOrdinaryScalarCrushDamage(type:any):boolean {
    const fields=[...(type.ini?.entries??[])].filter(([k]:[string,unknown])=>/^crushdamage(?:\.(?:rookie|veteran|elite|warhead))?$/i.test(k));
    const damage=fields.filter(([k]:[string,unknown])=>!/^crushdamage\.warhead$/i.test(k));
    return damage.length>0&&fields.every(([k,value]:[string,unknown])=>typeof value==="string"&&
        (/^crushdamage\.warhead$/i.test(k)?value.trim()!=="":/^\d+$/.test(value.trim())&&Number.isSafeInteger(Number(value))));
}

/** Plain body damage only. A spread radius is safe here precisely because
 * native ReceiveDamage is direct, not a detonation. Authored special effects
 * and their sequencing remain outside this slice. */
function ordinaryBacklashWarhead(w:unknown):boolean {
    // The existing Warhead runtime constructor retains its parsed rule
    // object. Admit only the real Rules.getWarhead result, not an invented
    // structural runtime shape or weapon-owned radiation value.
    if(!(w instanceof WarheadRules))return false;
    return !w.allowZeroDamage&&!w.aresAttachEffect&&!w.aresExtension&&!w.animList?.length&&!w.preImpactAnim&&!w.infDeathAnim&&
        w.rippleRadius===0&&!(w.flashDuration>0)&&!w.sonic&&!w.parasite&&!w.ivanBomb&&!w.bombDisarm&&!w.mindControl&&
        !w.isLocomotor&&!w.airstrike&&!w.psychedelic&&!w.temporal&&!w.makesDisguise&&!w.electricAssault&&!w.nukeMaker&&
        !w.causesDelayKill&&!w.culling&&!w.rocker&&!w.radiation&&!w.psychicDamage&&!w.emEffect&&!w.empDuration&&
        !w.ironCurtainDuration&&!w.paralyzes&&!w.killDriver&&!w.sonarDuration&&!w.disableWeaponsDuration&&
        !w.relativeDamage&&!w.relativeDamageBuildings&&!w.relativeDamageAircraft&&!w.relativeDamageInfantry&&!w.relativeDamageVehicles&&!w.relativeDamageTerrain&&
        !w.wallAbsoluteDestroyer&&!w.wall&&!w.wood&&!w.phobosShieldBreak&&!w.phobosShieldPenetrate&&
        !w.phobosShieldBreakTypes?.length&&!w.phobosShieldAffectTypes?.length&&!w.phobosShieldPenetrateTypes?.length&&
        !w.phobosShieldHitLimits&&w.phobosShieldAbsorbPercent===undefined&&w.phobosShieldPassPercent===undefined;
}

/** Handle the narrow supported actual backlash. If the computed hit could
 * destroy the moving crusher synchronously inside MoveTrait, keep the prior
 * route held rather than introduce an unqualified mid-movement death path. */
function tryOrdinaryCrusherBacklash(victim:any,crusher:any,game:any,ordinaryMovement:boolean):boolean {
    if(!isOrdinaryCrushPair(victim,crusher,game,ordinaryMovement)||!hasOrdinaryScalarCrushDamage(victim.rules))return false;
    const amount=resolveAresCrushDamage(victim.rules,victim.veteranLevel);
    if(!Number.isSafeInteger(amount)||amount<0)return false;
    if(amount===0)return true;
    const name=victim.rules.aresUnit?.crush?.warhead??game.rules.combatDamage.c4Warhead;
    if(!name||(!game.rules.warheadRules?.has(name.toLowerCase())&&!game.rules.getIni?.().getSection(name)))return true;
    let warhead:Warhead;
    try { warhead=new Warhead(game.rules.getWarhead(name)); }
    catch { return true; }
    if(!ordinaryBacklashWarhead(warhead.rules))return false;
    const effective=warhead.computeDamage(amount,crusher,game);
    if(!Number.isSafeInteger(effective)||effective<0||effective>=crusher.healthTrait.getHitPoints())return false;
    if(effective>0)warhead.inflictDamage(effective,crusher,undefined,game,false,{fixedAmount:true});
    return true;
}

/** Apply ordinary direct crush backlash, or preserve the held old route for
 * unsupported damage/actor profiles. The caller still owns the normal victim
 * crush destruction and attribution, independently of this damage. */
export function applyAresCrushDamage(
    victim: any,
    crusher: any,
    gameState: any,
    ordinaryMovement=false,
): void {
    if(tryOrdinaryCrusherBacklash(victim,crusher,gameState,ordinaryMovement))return;
    // Historical legacy behavior retained for unqualified lethal, negative,
    // mixed, special and malformed cases. Do not imply native parity here.
    const damage = resolveAresCrushDamage(victim.rules, victim.veteranTrait?.veteranLevel);
    if (damage <= 0) {
        return;
    }
    const warheadName = victim.rules?.aresUnit?.crush?.warhead;
    let warheadRules: any;
    try {
        warheadRules = warheadName
            ? gameState.rules.getWarhead(warheadName)
            : gameState.rules.getWarhead(gameState.rules.combatDamage.c4Warhead);
    }
    catch {
        return;
    }
    if (!warheadRules) {
        return;
    }
    const warhead = new Warhead(warheadRules);
    const target = gameState.createTarget?.(victim, victim.tile);
    if (!target) {
        return;
    }
    warhead.detonate(
        gameState,
        damage,
        victim.tile,
        victim.position?.tileElevation ?? 0,
        victim.position?.worldPosition,
        victim.zone ?? ZoneType.Ground,
        CollisionType.None,
        target,
        { player: crusher.owner, obj: crusher } as any,
        false,
        undefined,
        0,
    );
}
