import {permitsYrOrdinaryMedicTarget} from "@/game/rules/YrOrdinaryMedicTargetPolicy";
import {phobosAirstrikePermitted} from "@/extensions/phobos/AirstrikeEligibility";
import {ordinaryPhobosTargetPermitted,type OrdinaryPhobosTargetMasks} from "@/extensions/phobos/OrdinaryTargetFilters";
import { DockableTrait } from "@/game/gameobject/trait/DockableTrait";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import { penetratesShield, type ShieldWarheadFilter } from "@/extensions/phobos/ShieldRules";
import type { PhobosShieldTrait } from "@/game/gameobject/trait/PhobosShieldTrait";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { LandTargeting } from "@/game/type/LandTargeting";
import { LandType } from "@/game/type/LandType";
import { NavalTargeting } from "@/game/type/NavalTargeting";
import { SpeedType } from "@/game/type/SpeedType";
import { WeaponType } from "@/game/WeaponType";
import { yrMode4FloatBeachWeaponPair, type YrOrdinaryNavalFloatBeachPolicy } from "@/game/rules/YrOrdinaryNavalFloatBeachPolicy";
import { yrMode3UnnaturalWeaponPair, type YrOrdinaryNavalUnnaturalPolicy } from "@/game/rules/YrOrdinaryNavalUnnaturalPolicy";
import type { InnateEffectTrait } from "@/extensions/phobos/InnateEffects";
interface GameObject {
    phobosInnateEffectTrait?: InnateEffectTrait;
    name: string;
    owner: any;
    rules: {
        attackCursorOnFriendlies?: boolean;
        ivan?: boolean;
        natural?: boolean;
        unnatural?: boolean;
        spawned?: boolean;
        missileSpawn?: boolean;
        airportBound?: boolean;
        fighter?: boolean;
        landable?: boolean;
        organic?: boolean;
        naval?: boolean;
        speedType?: SpeedType;
        navalTargeting: NavalTargeting;
        landTargeting: LandTargeting;
    };
    zone?: ZoneType;
    stance?: StanceType;
    tileElevation?: number;
    phobosShieldTrait?: PhobosShieldTrait;
    traits?: { find<T>(trait: new (...args: any[]) => T): T | undefined };
    healthTrait?: {
        health: number;
    };
    overpoweredTrait?: any;
    cloakableTrait?: {
        isCloaked(): boolean;
    };
    tntChargeTrait?: {
        hasCharge(): boolean;
        canBeDisarmed?(): boolean;
    };
    parasiteableTrait?: {
        isInfested(): boolean;
    };
    gunnerTrait?: { getIfvMode?(): {mode:number} | undefined };
    primaryWeapon?: {rules?:WeaponRules};
    transportTrait?: { units: readonly unknown[] };
    mindControllableTrait?: any;
    mindControllerTrait?: { canCapturePhobos?(target: any, edition: string | undefined): boolean };
    warpedOutTrait?: {
        isInvulnerable(): boolean;
    };
    submergibleTrait?: {
        isSubmerged(): boolean;
    };
    isUnit(): boolean;
    isInfantry(): boolean;
    isVehicle(): boolean;
    isAircraft(): boolean;
    isBuilding(): boolean;
    isTechno(): boolean;
}
interface ProjectileRules {
    isAntiGround: boolean;
    isAntiAir: boolean;
}
interface WeaponRules {
    phobosOrdinaryTargetMasks?:OrdinaryPhobosTargetMasks;
    damage: number;
    limboLaunch?: boolean;
}
interface WarheadRules extends ShieldWarheadFilter {
    airstrike?:boolean;
    npatchDisallowsEnemyTarget?: boolean;
    electricAssault?: boolean;
    bombDisarm?: boolean;
    ivanBomb?: boolean;
    mindControl?: boolean;
    mindControlPermanent?: boolean;
    parasite?: boolean;
    temporal?: boolean;
}
interface GeneralRules {
    prism: {
        type: string;
    };
}
interface GameContext {
    landType: LandType;
}
interface AllianceSystem {
    rules?: { phobosEdition?: string; npatchEdition?: NpatchEdition; yrOrdinaryNavalFloatBeachPolicy?: YrOrdinaryNavalFloatBeachPolicy; yrOrdinaryNavalUnnaturalPolicy?: YrOrdinaryNavalUnnaturalPolicy };
    areFriendly(unit1: GameObject, unit2: GameObject): boolean;
    alliances: {
        haveSharedIntel(owner1: any, owner2: any): boolean;
    };
}
type TargetCheckFunction = (target?: GameObject, context?: GameContext, alliances?: AllianceSystem, forcefire?: boolean, shift?: boolean, probeMode4Slots?: boolean, probeMode3Slots?: boolean) => boolean;
export class WeaponTargeting {
    private targetChecks: TargetCheckFunction[] = [];
    constructor(private weaponType: WeaponType, private projectileRules: ProjectileRules, private weaponRules: WeaponRules, private warheadRules: WarheadRules, private gameObject: GameObject, _generalRules: GeneralRules,
        private readonly phobosEffectFilter?: (target:GameObject)=>boolean) {
        this.initConditions();
    }
    private initConditions(): void {
        if(this.warheadRules.airstrike)this.targetChecks.push((target,_cell,game)=>phobosAirstrikePermitted(this.gameObject,target,game));
        this.targetChecks.push((target,cell,game)=>ordinaryPhobosTargetPermitted(this.weaponRules.phobosOrdinaryTargetMasks,this.weaponType,this.weaponRules,this.projectileRules,this.warheadRules,this.gameObject,target,cell,game));
        if (this.warheadRules.npatchDisallowsEnemyTarget) {
            // Do not reserve this weapon for a hostile unit. Other weapon
            // slots may still qualify, and an explicit ground shot has no
            // object to reject; its area effects use the warhead house mask.
            this.targetChecks.push((target, _tile, game) =>
                !target?.isTechno() || game?.areFriendly(target, this.gameObject) === true);
        }
        if (!this.projectileRules.isAntiGround) {
            this.targetChecks.push((target) => !!target);
        }
        if (this.warheadRules.electricAssault) {
            this.targetChecks.push((target, context, alliances, forcefire, shift) => !((!forcefire && !shift) || !target?.isBuilding() || !target.overpoweredTrait || target.owner !== this.gameObject.owner));
        }
        else if (this.weaponRules.damage < 0) {
            // Native ordinary foot infantry healers cannot select a vehicle
            // for negative weapon fire. Shared target check also stops
            // explicit force orders and active re-admission before firing.
            this.targetChecks.push((target,cell,game)=>permitsYrOrdinaryMedicTarget(game,this.gameObject,target,cell,
                this.weaponType,this.weaponRules,this.projectileRules,this.warheadRules));
            // NPatch Extended #169 B37: a passenger-configured repair IFV
            // cannot select an organic vehicle. Keep the rule on the real
            // direct-target path so force orders and active tasks agree, and
            // do not change ordinary healing weapons or other profiles.
            this.targetChecks.push((target, _context, game) => !(
                game?.rules?.npatchEdition === "extended-169" &&
                this.gameObject.isVehicle() && this.gameObject.gunnerTrait &&
                this.gameObject.transportTrait?.units.length &&
                target?.isVehicle() && target.rules.organic
            ));
            this.targetChecks.push((target, context, alliances) => !!(target !== this.gameObject &&
                target?.isUnit() &&
                alliances?.areFriendly(target, this.gameObject) &&
                target.healthTrait && (target.healthTrait.health < 100 || (target.phobosShieldTrait?.needsRepair() &&
                    !penetratesShield(this.warheadRules, target.phobosShieldTrait.definition))) &&
                (this.gameObject.isAircraft() === target.isAircraft() ||
                    this.canRepairNpatchDockedFighter(target, alliances))));
        }
        else {
            if (this.gameObject.rules.attackCursorOnFriendlies || this.warheadRules.bombDisarm) {
                this.targetChecks.push((target, context, alliances, forcefire, shift) => !shift && !!(!this.warheadRules.bombDisarm ||
                    (target?.isTechno() && target.tntChargeTrait?.hasCharge() &&
                        target.tntChargeTrait?.canBeDisarmed?.() !== false)));
            }
            else {
                this.targetChecks.push((target, context, alliances, forcefire) => !((!forcefire || this.warheadRules.mindControl) &&
                    target?.isTechno() &&
                    alliances?.areFriendly(target, this.gameObject)));
            }
            this.targetChecks.push((target, context, alliances) => !(target?.isTechno() &&
                target.cloakableTrait?.isCloaked() &&
                !alliances?.alliances.haveSharedIntel(this.gameObject.owner, target.owner)));
            if (this.weaponRules.limboLaunch) {
                this.targetChecks.push((target, context, alliances, forcefire, shift) => !(shift && target &&
                    (target.isVehicle() || target.isAircraft()) &&
                    target.parasiteableTrait?.isInfested()));
            }
            // Ares permits any TechnoType to fire an Ivan-bomb warhead. The
            // retail Ivan flag is still honored for vanilla behavior, but it
            // must not be the gate that prevents a weapon-authored bomb from
            // attaching to its target.
            if (this.gameObject.rules.ivan || this.warheadRules.ivanBomb) {
                this.targetChecks.push((target) => !(!target?.isTechno() || !target.tntChargeTrait || target.tntChargeTrait.hasCharge()));
            }
            if (this.warheadRules.parasite) {
                this.targetChecks.push((target, context, alliances, forcefire) => !!((!target && forcefire) ||
                    target?.isInfantry() ||
                    ((target?.isVehicle() || target?.isAircraft()) && target.parasiteableTrait)));
            }
            if (this.warheadRules.mindControl) {
                this.targetChecks.push((target) => !(!target?.isTechno() || !target.mindControllableTrait));
                this.targetChecks.push((target, _context, game) => this.canApplyPhobosMindControlCapacity(target, game));
            }
            if (!this.warheadRules.temporal) {
                this.targetChecks.push((target, context, alliances, forcefire, shift) => !(shift && target?.isTechno() && target.warpedOutTrait?.isInvulnerable()));
            }
            if (this.gameObject.rules.natural) {
                this.targetChecks.push((target) => !target?.isTechno() || !target.rules.unnatural);
            }
        }
        this.targetChecks.push((target, context, game, forcefire, shift, probeMode4Slots, probeMode3Slots) =>
            this.canTargetZone(target, context, game, forcefire, shift, probeMode4Slots, probeMode3Slots));
        if(this.phobosEffectFilter)this.targetChecks.push(target=>this.canApplyPhobosEffectFilter(target));
    }
    /** #169 B36: occupied repair IFVs may service a real fighter at its
     * airfield. Merely being on the ground or reserving a pad is insufficient;
     * all ordinary negative-damage, eligibility and projectile checks remain. */
    private canRepairNpatchDockedFighter(target: GameObject, game?: AllianceSystem): boolean {
        if (game?.rules?.npatchEdition !== "extended-169" ||
            !this.gameObject.isVehicle() || !this.gameObject.gunnerTrait ||
            !this.gameObject.transportTrait?.units.length ||
            !target.isAircraft() || target.zone !== ZoneType.Ground ||
            !target.rules.fighter || !target.rules.airportBound || !target.rules.landable ||
            target.rules.missileSpawn || target.rules.spawned) return false;
        const passenger = this.gameObject.transportTrait.units[0] as
            {rules?:{engineer?:boolean;ifvMode?:number}} | undefined;
        if (!passenger?.rules?.engineer || !Number.isInteger(passenger.rules.ifvMode) ||
            this.gameObject.gunnerTrait.getIfvMode?.()?.mode !== passenger.rules.ifvMode ||
            this.gameObject.primaryWeapon?.rules !== this.weaponRules) return false;
        const dock = target.traits?.find(DockableTrait)?.dock;
        return !!dock?.helipadTrait && dock.isSpawned && !dock.isDestroyed && !dock.isDisposed &&
            dock.owner === target.owner && dock.dockTrait?.occupiesDockTile(target) === true;
    }
    canApplyPhobosMindControlCapacity(target?: GameObject, game?: {rules?: {phobosEdition?: string}}): boolean {
        return !this.warheadRules.mindControl || !!this.warheadRules.mindControlPermanent ||
            this.gameObject.mindControllerTrait?.canCapturePhobos?.(target, game?.rules?.phobosEdition) !== false;
    }
    get hasPhobosEffectFilter():boolean{return !!this.phobosEffectFilter;}
    canApplyPhobosEffectFilter(target?:GameObject):boolean{
        // This slice qualifies direct techno targets, not cell force-fire or
        // projectile interception, where the native hooks differ.
        return !this.phobosEffectFilter||!target?.isTechno()||this.phobosEffectFilter(target);
    }
    public canTarget(target?: GameObject, context?: GameContext, alliances?: AllianceSystem, forcefire?: boolean, shift?: boolean): boolean {
        return this.targetChecks.every(check => check(target, context, alliances, forcefire, shift));
    }
    /** Probe the exact two mounted ordinary weapons independently. Skip only
     * the mode4 slot decision, never the ordinary target/veto checks, and
     * never invoke public canTarget recursively or mutate an evaluation flag. */
    private prefersYrFloatBeachSecondary(target: GameObject | undefined, context: GameContext | undefined,
        game: AllianceSystem | undefined): boolean {
        const pair = yrMode4FloatBeachWeaponPair(this.gameObject, target, context, game);
        if (!pair || !pair.some(w => w.targeting === this)) return false;
        return pair.every(w => {
            const targeting = w.targeting;
            return targeting instanceof WeaponTargeting && targeting.gameObject === this.gameObject &&
                targeting.weaponType === w.type && targeting.weaponRules === w.rules &&
                targeting.projectileRules === w.projectileRules && targeting.warheadRules === w.warhead.rules &&
                targeting.targetChecks.every(check => check(target, context, game, false, false, true));
        });
    }
    /** Independent mode3 probe, not a request to relax other targeting
     * conditions or the mode4 selector. Both exact equipped weapons must
     * pass the normal, hostile force and passive target checks; the pair
     * also proves all four armor permission modes, including retaliation. */
    private prefersYrMode3Secondary(target: GameObject | undefined, context: GameContext | undefined,
        game: AllianceSystem | undefined): boolean {
        const pair = yrMode3UnnaturalWeaponPair(this.gameObject, target, context, game);
        if (!pair || !pair.some(w => w.targeting === this)) return false;
        const modes = [[false, false], [true, false], [false, true]] as const;
        return pair.every(w => {
            const targeting = w.targeting;
            return targeting instanceof WeaponTargeting && targeting.gameObject === this.gameObject &&
                targeting.weaponType === w.type && targeting.weaponRules === w.rules &&
                targeting.projectileRules === w.projectileRules && targeting.warheadRules === w.warhead.rules &&
                modes.every(([force, passive]) => targeting.targetChecks.every(check =>
                    check(target, context, game, force, passive, false, true)));
        });
    }
    private canTargetZone(target?: GameObject, context?: GameContext, game?: AllianceSystem,
        forcefire?: boolean, shift?: boolean, probeMode4Slots?: boolean, probeMode3Slots?: boolean): boolean {
        let zone: ZoneType;
        if (target?.isUnit()) {
            if (target?.isInfantry() &&
                target.stance === StanceType.Paradrop &&
                (target.tileElevation ?? 0) > 2) {
                return this.projectileRules.isAntiAir &&
                    (this.projectileRules.isAntiGround || this.weaponType === WeaponType.Secondary);
            }
            if (target.zone === ZoneType.Air) {
                return this.projectileRules.isAntiAir;
            }
            if (this.weaponType === WeaponType.Secondary &&
                this.projectileRules.isAntiAir &&
                !this.projectileRules.isAntiGround) {
                return false;
            }
            zone = target.zone ?? ZoneType.Ground;
        }
        else {
            zone = context?.landType === LandType.Water ? ZoneType.Water : ZoneType.Ground;
        }
        if (zone === ZoneType.Water && this.gameObject.rules.navalTargeting === NavalTargeting.SealSpecial) {
            // Only the proven Water two-slot comparison bypasses the slot
            // gate in its private read-only probes. Ordinary calls keep all
            // existing terrain, special and force/passive target semantics.
            if (probeMode4Slots) return true;
            if (!forcefire && !shift && this.prefersYrFloatBeachSecondary(target, context, game))
                return this.weaponType === WeaponType.Secondary;
        }
        if (zone === ZoneType.Water && this.gameObject.rules.navalTargeting === NavalTargeting.OrganicSecondary) {
            // The private probe is reached only after the actual current-cell
            // pair is proven. Retain the ordinary cell/organic/unsupported
            // and combined force-passive decisions in their original path.
            if (probeMode3Slots) return true;
            if (!(forcefire && shift) && this.prefersYrMode3Secondary(target, context, game))
                return this.weaponType === WeaponType.Secondary;
        }
        return zone === ZoneType.Water
            ? this.canTargetNaval(this.gameObject.rules.navalTargeting, this.gameObject, target, this.weaponType)
            : this.canTargetLand(this.gameObject.rules.landTargeting, this.weaponType);
    }
    private canTargetLand(landTargeting: LandTargeting, weaponType: WeaponType): boolean {
        switch (landTargeting) {
            case LandTargeting.LandOk:
                return true;
            case LandTargeting.LandNotOk:
                return false;
            case LandTargeting.LandSecondary:
                return weaponType === WeaponType.Secondary;
            default:
                throw new Error(`Unhandled LandTargeting value "${landTargeting}"`);
        }
    }
    private canTargetNaval(navalTargeting: NavalTargeting, shooter: GameObject, target?: GameObject, weaponType?: WeaponType): boolean {
        switch (navalTargeting) {
            case NavalTargeting.UnderwaterNever:
                return !target || !(target.isVehicle() && target.submergibleTrait?.isSubmerged());
            case NavalTargeting.UnderwaterSecondary:
                return target && target.isVehicle() && target.submergibleTrait && !shooter.rules.spawned
                    ? weaponType === WeaponType.Secondary
                    : weaponType === WeaponType.Primary;
            case NavalTargeting.UnderwaterOnly:
                return !!(target && target.isVehicle() && target.submergibleTrait);
            case NavalTargeting.OrganicSecondary:
                return target?.isTechno() && target.rules.organic
                    ? weaponType === WeaponType.Secondary
                    : weaponType === WeaponType.Primary;
            case NavalTargeting.SealSpecial:
                return target?.isTechno() &&
                    target.rules.naval &&
                    !target.rules.organic &&
                    (target.isBuilding() || target.rules.speedType === SpeedType.Float)
                    ? weaponType === WeaponType.Secondary
                    : weaponType === WeaponType.Primary;
            case NavalTargeting.NavalAll:
            // YR value 7 follows the same naval targeting branch as 5;
            // land weapon selection remains governed by LandTargeting.
            case NavalTargeting.NavalPrimary:
                return true;
            case NavalTargeting.NavalNone:
                return false;
            default:
                throw new Error(`Unhandled NavalTargeting value "${navalTargeting}"`);
        }
    }
}
