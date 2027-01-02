import {skipsOrdinaryNonCrawlingSuppression} from "@/game/rules/YrOrdinaryNonCrawlingInfantryPolicy";
import {yrOrdinaryProneDamage,YR_ORDINARY_INFANTRY_PRONE_POLICY,type YrOrdinaryInfantryPronePolicy} from "@/game/rules/YrOrdinaryInfantryPronePolicy";
import { PhobosImpactCreditDisplayEvent } from "./event/PhobosImpactCreditDisplayEvent";
import type {ImpactCreditDisplay} from "@/extensions/phobos/ImpactCreditDisplay";
import { settleImpactMoney } from "@/extensions/phobos/ImpactMoney";
import { DeathType } from "@/game/gameobject/common/DeathType";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { CallbackTask } from "@/game/gameobject/task/system/CallbackTask";
import { ScatterTask } from "@/game/gameobject/task/ScatterTask";
import { BridgeOverlayTypes, OverlayBridgeType } from "@/game/map/BridgeOverlayTypes";
import { NotifyAttack } from "@/game/trait/interface/NotifyAttack";
import type { DamageNotificationPolicy } from "@/game/gameobject/trait/interface/NotifyDamage";
import { ArmorType } from "@/game/type/ArmorType";
import { CollisionType } from "@/game/gameobject/unit/CollisionType";
import { RangeHelper } from "@/game/gameobject/unit/RangeHelper";
import { RadialTileFinder } from "@/game/map/tileFinder/RadialTileFinder";
import { Coords } from "@/game/Coords";
import * as MathUtils from "@/util/math";
import { FacingUtil } from "@/game/gameobject/unit/FacingUtil";
import { ObjectType } from "@/engine/type/ObjectType";
import { WarheadDetonateEvent } from "@/game/event/WarheadDetonateEvent";
import { WeaponType } from "@/game/WeaponType";
import { WeaponRules } from "@/game/rules/WeaponRules";
import { IniSection } from "@/data/IniSection";
import { ProjectileRules } from "@/game/rules/ProjectileRules";
import { AnimTerrainEffect } from "@/game/gameobject/common/AnimTerrainEffect";
import { ObjectAttackedEvent } from "@/game/event/ObjectAttackedEvent";
import { aresEmpThresholdExceeded, isAresEmpTypeImmune } from "@/extensions/ares/AresEMP";
import { applyAresKillDriver } from "@/extensions/ares/AresKillingDrivers";
import {
    resolveAresAttachEffectCombat,
    type AresAttachEffectAggregateInput,
} from "@/extensions/ares/AresAttachEffectCombat";
import { calculateAresRelativeDamage, type AresRelativeDamageCategory } from "@/extensions/ares/AresRelativeDamage";
import { FlashTrait } from "@/game/gameobject/trait/FlashTrait";
import type { AresAttachEffectDefinition } from "@/extensions/ares/AresAttachEffect";
import { isLaserFenceDamageInvariant } from "@/extensions/ares/AresLaserFences";
import type { AresAttachEffectApplyResult } from "@/extensions/ares/AresAttachEffectRuntime";
import { resolveAresLightningRodDamage } from "@/extensions/ares/AresLightningRods";
import { AresAttachEffectTrait } from "@/game/gameobject/trait/AresAttachEffectTrait";
import { CloakableTrait } from "@/game/gameobject/trait/CloakableTrait";
import { applyAresChronoPrison } from "@/extensions/ares/AresChronoPrisonIntegration";
import { canAffectAresWarheadTarget } from "@/extensions/ares/AresWarheadEffects";
import { resolveMakeInfantryAnimationChain } from "@/extensions/ares/AresMakeInfantry";
import { isAresCrashableType } from "@/extensions/ares/AresTechnoUnitRules";
import { npatchImmediateAirborneDeath } from "@/extensions/npatch/AircraftDeath";
import { npatchLegacyEmpDuration } from "@/extensions/npatch/LegacyEMP";
import { npatchBunkerPenetrationMode } from "@/extensions/npatch/BunkerPenetration";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import { shouldApplyAresCulling } from "@/extensions/ares/AresWarheadExtensions";
import type { AresWarheadExtensionRules } from "@/extensions/ares/AresWarheadExtensions";
import { effectiveShieldArmor, penetratesShield, type ShieldWarheadFilter, type ShieldHitLimits } from "@/extensions/phobos/ShieldRules";
import type { PhobosShieldTrait } from "@/game/gameobject/trait/PhobosShieldTrait";
import { PhobosShieldBrokenEvent } from "@/game/event/PhobosShieldBrokenEvent";
import { TriggerAnimEvent } from "@/game/event/TriggerAnimEvent";
import { yrOrdinaryAreaArmorDamage, YR_ORDINARY_AREA_ARMOR_POLICY, type YrOrdinaryAreaArmorPolicy, type YrAreaArmorBounds } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
interface GameObject {
    id?: number;
    isSpawned: boolean;
    isDisposed: boolean;
    isDestroyed: boolean;
    isCrashing: boolean;
    healthTrait?: HealthTrait;
    phobosShieldTrait?: PhobosShieldTrait;
    /** The damage flash, which makes the object show white for a few frames. */
    flashTrait?: {
        flash(durationFrames: number): void;
        isFlashing?(): boolean;
    };
    rules: GameObjectRules;
    position: Position;
    tile: any;
    direction: number;
    owner: Player;
    name: string;
    zone?: ZoneType;
    overlayId?: number;
    tileElevation: number;
    onBridge?: boolean;
    isTechno(): boolean;
    isUnit(): boolean;
    isBuilding(): boolean;
    isInfantry(): boolean;
    isAircraft(): boolean;
    isVehicle(): boolean;
    isOverlay(): boolean;
    isTerrain(): boolean;
    isBridge(): boolean;
    onAttack(source: GameObject, weaponInfo?: WeaponInfo): void;
    applyRocking(direction: number, intensity: number): void;
    getBridge?(): GameObject;
}
interface TechnoObject extends GameObject {
    warpedOutTrait: WarpedOutTrait;
    invulnerableTrait: InvulnerableTrait;
    cloakableTrait?: CloakableTrait;
    veteranTrait?: VeteranTrait;
    disguiseTrait?:{
        isDisguised():boolean;
        removeOnImpact(object:GameObject,world:GameWorld):void;
    };
    mindControllableTrait?:{
        getController():unknown;
        isPermanent():boolean;
        restore(world:GameWorld):void;
    };
    phobosInnateEffectTrait?:{adjustArmor(damage:number,warhead:string):number};
    aresAttachEffectTrait?: {
        getAggregateMultipliers(): AresAttachEffectAggregateInput;
        apply(
            effectId: string,
            definition: AresAttachEffectDefinition,
            options?: {
                protectedByIronCurtainOrForceShield?: boolean;
                context?: GameWorld;
                sourcePlayer?: Player;
            },
        ): AresAttachEffectApplyResult;
    };
    traits?: { add(trait: unknown): void };
    addTrait?(trait: unknown): void;
    moveTrait: MoveTrait;
    unitOrderTrait: UnitOrderTrait;
    suppressionTrait?: SuppressionTrait;
    missileSpawnTrait?: MissileSpawnTrait;
    crashableTrait?: CrashableTrait;
    submergibleTrait?: SubmergibleTrait;
    delayedKillTrait?: DelayedKillTrait;
    gunnerTrait?: object;
    transportTrait?: {
        units: GameObject[];
        getMaxCapacity(): number;
        getOccupiedCapacity(): number;
    };
    empTrait?: {
        isUnderEMP(): boolean;
        getRemainingFrames?(): number;
        apply(duration: number, cap: number, modifier?: number, sourcePlayer?: any, world?: any): boolean;
        applyNpatch?(duration: number, sourcePlayer?: any, world?: any): boolean;
    };
    /** The damage flash, which makes the object show white for a few frames. */
    flashTrait?: {
        flash(durationFrames: number): void;
        isFlashing?(): boolean;
    };
}
interface UnitObject extends TechnoObject {
    crateBonuses: CrateBonuses;
    parasiteableTrait?:{removeByWarhead(target:GameObject,world:GameWorld,source?:GameObject):void};
}
interface InfantryObject extends UnitObject {
    stance: StanceType;
    isPanicked: boolean;
    infDeathType: DeathType;
}
interface HealthTrait {
    health: number;
    getHitPoints(): number;
    getMaxHitPoints?(): number;
    inflictDamage(amount: number, weaponInfo?: WeaponInfo, gameWorld?: GameWorld, policy?:DamageNotificationPolicy): void;
    healBy(amount: number, healer: GameObject, gameWorld: GameWorld, options?:{skipParasiteRemoval?:boolean}): void;
}
interface GameObjectRules {
    explodes?: boolean;
    armor: ArmorType;
    warpable: boolean;
    immune: boolean;
    immuneToRadiation: boolean;
    immuneToPsionics: boolean;
    invisibleInGame: boolean;
    fraidycat: boolean;
    insignificant: boolean;
    typeImmune: boolean;
    immuneToEMP?: boolean;
    empModifier?: number;
    empThreshold?: number;
    ironCurtainModifier?: number;
    isHuman?: boolean;
    organic?: boolean;
    naval?: boolean;
    underwater?: boolean;
    wall: boolean;
    lightningRod?: boolean;
    lightningRodModifier?: number;
}
interface WarheadRules extends ShieldWarheadFilter {
    readonly impactMoney?:number;
    readonly phobosImpactSpySat?:boolean;
    readonly phobosImpactBigGap?:boolean;
    readonly impactCreditDisplay?:ImpactCreditDisplay;
    phobosShieldBreak?: boolean;
    phobosShieldBreakTypes?: readonly string[];
    phobosShieldAbsorbPercent?: number;
    phobosShieldPassPercent?: number;
    phobosShieldHitLimits?: ShieldHitLimits;
    aresAttachEffect?: AresAttachEffectDefinition;
    temporal: boolean;
    radiation: boolean;
    psychicDamage: boolean;
    proneDamage: number;
    killDriver: boolean;
    /** Ares `Flash.Duration`: the frames the victim flashes white for. */
    flashDuration: number;
    /**
     * Ares `DamageAirThreshold`: the height above the ground at which the
     * detonation starts reaching the units in the air.
     */
    damageAirThreshold: number;
    npatch3dExplosion?: boolean;
    npatchFlatExplosion?: boolean;
    killDriverBelowPercent: number;
    killDriverChance: number;
    killDriverOwner: string;
    killDriverRemoveVeterancy: boolean;
    /** Ares `Sonar.Duration`: how long the target is revealed by the sonar. */
    sonarDuration: number;
    /** Ares `DisableWeapons.Duration`: how long the target cannot fire. */
    disableWeaponsDuration: number;
    verses: Map<ArmorType, number>;
    wallAbsoluteDestroyer: boolean;
    wall: boolean;
    wood: boolean;
    infDeath: DeathType;
    infDeathAnim?: string;
    affectsAllies: boolean;
    affectsEnemies?: boolean;
    npatchBunkerPenetrationLevel?: number;
    affectsOwner?: boolean;
    allowZeroDamage?: boolean;
    malicious?: boolean;
    preventScatter?: boolean;
    effectsRequireDamage: boolean;
    effectsRequireVerses: boolean;
    causesDelayKill: boolean;
    delayKillAtMax: number;
    delayKillFrames: number;
    rocker: boolean;
    conventional: boolean;
    emEffect: boolean;
    empDuration: number;
    empCap: number;
    ironCurtainDuration: number;
    ironCurtainCap: number;
    rippleRadius: number;
    npatchImpactRipple?: boolean;
    deployedDamage: number;
    temporalWarpAway?: string;
    preImpactAnim?: string;
    mindControlPermanent?: boolean;
    readonly phobosParasiteRemoval?:"always"|"never"|"negative";
    readonly phobosRemoveDisguise?:boolean;
    readonly phobosRemoveMindControl?:boolean;
    readonly phobosNonprovocative?:boolean;
    readonly phobosDecloakDamagedTargets?:boolean;
    readonly phobosPenetratesIronCurtain?:boolean;
    readonly phobosPenetratesForceShield?:boolean;
    animList: string[];
    name: string;
    cellSpread: number;
    percentAtMax: number;
    radLevel: number;
    /** Antares `Culling=yes`: the warhead may cull the victim outright. */
    culling: boolean;
    /** Antares 3.0p1 `[Warhead]` extension payload. */
    aresExtension?: AresWarheadExtensionRules;
}
interface WeaponInfo {
    npatchGarrisonFiring?: import("@/extensions/npatch/GarrisonFireAttribution").GarrisonFiringAttribution;
    ordinaryProjectileImpact?: boolean;
    /** Set only by the actual unmodified ordinary primary/secondary projectile. */
    yrOrdinaryUnmodifiedProjectile?: boolean;
    /** The projectile already settled its separate per-detonation effects. */
    readonly projectileImpactMoneySettled?:boolean;
    minRange: number;
    range: number;
    speed: number;
    type: WeaponType;
    rules: WeaponRules;
    projectileRules: ProjectileRules;
    warhead: Warhead;
    weapon?: WeaponRules;
    obj?: GameObject;
    player?: Player;
}
interface GameWorld {
    map: GameMap;
    alliances: AllianceManager;
    areAllied?(player1: Player, player2: Player): boolean;
    traits: TraitContainer;
    events: EventDispatcher;
    art?: { getAnimation?(name: string): any };
    currentTick?: number;
    rules: GameRules;
    gameOpts: GameOptions;
    mapRadiationTrait: MapRadiationTrait;
    mapShroudTrait?:{
        revealMap(player:Player,game:GameWorld):void;
        resetShroud(player:Player,game:GameWorld):void;
    };
    destroyObject(obj: GameObject, source?: WeaponInfo, cause?: any, isDirectHit?: boolean): void;
    startAresMakeInfantryFromInfDeathAnim?(
        victim: GameObject,
        animationName: string,
        killer?: WeaponInfo,
    ): unknown;
    generateRandomInt(min: number, max: number): number;
    generateRandom?(): number;
    changeObjectOwner?(obj: GameObject, newOwner: Player): void;
    limboObject(obj: GameObject, limboData: { selected: boolean; controlGroup?: number; inTransport: boolean }): void;
    getUnitSelection?(): {
        isSelected?(obj: GameObject): boolean;
        getOrCreateSelectionModel?(obj: GameObject): { getControlGroupNumber?(): number | undefined };
    };
    getCivilianPlayer?(): Player | undefined;
    getAllPlayers?(): Player[];
    areAllied?(player1: Player, player2: Player): boolean;
    unlimboObject?(obj: GameObject, tile: Position, skipSelection?: boolean): void;
    addObjectTrait?(obj: GameObject, trait: unknown): void;
}
interface GameMap {
    tiles: Tile[][];
    mapBounds: Rectangle;
    tileOccupation: TileOccupation;
    getObjectsOnTile(tile: Position): GameObject[];
}
interface Player {
    credits:number;
    isAi?:boolean;
    country?: { id: string };
    houseName?: string;
    isObserver?:boolean;
    defeated?:boolean;
    isCombatant(): boolean;
}
interface Position {
    getMapPosition(): Vector3;
    worldPosition: Vector3;
    clone(): Position;
    sub(other: Vector3): Position;
}
interface Vector3 {
    x: number;
    y: number;
    z: number;
    clone?(): Vector3;
}
interface Rectangle {
    width: number;
    height: number;
}
interface WarpedOutTrait {
    isActive(): boolean;
    isInvulnerable(): boolean;
}
interface InvulnerableTrait {
    isActive(): boolean;
    isIronCurtained?(): boolean;
    isForceShielded?(): boolean;
    applyIronCurtain?(duration: number, cap: number, modifier: number, timestamp?: number): unknown;
}
interface VeteranTrait {
    getVeteranArmorMultiplier(): number;
}
interface MoveTrait {
    reservedPathNodes: PathNode[];
    isIdle(): boolean;
}
interface PathNode {
    tile: Position;
}
interface UnitOrderTrait {
    hasTasks(): boolean;
    addTask(task: any): void;
}
interface SuppressionTrait {
    isSuppressed(): boolean;
    suppress(): void;
}
interface MissileSpawnTrait {
}
interface CrashableTrait {
    crash(source?: WeaponInfo, world?: GameWorld): void;
}
interface SubmergibleTrait {
}
interface DelayedKillTrait {
    isActive(): boolean;
    activate(frames: number, weaponInfo: WeaponInfo): void;
}
interface CrateBonuses {
    armor: number;
}
interface TraitContainer {
    filter(trait: any): any[];
}
interface EventDispatcher {
    dispatch(event: any): void;
}
interface GameRules {
    yrOrdinaryInfantryPronePolicy?:YrOrdinaryInfantryPronePolicy;
    yrOrdinaryAreaArmorPolicy?: YrOrdinaryAreaArmorPolicy;
    yrAreaArmorBounds?: YrAreaArmorBounds;
    isYrAreaArmorNeutralHouse?(country: string, houseName?: string): boolean;
    npatchEdition?: NpatchEdition;
    general: { cloakDelay: number };
    audioVisual: AudioVisualRules;
    combatDamage: CombatDamageRules;
}
interface AudioVisualRules {
    weaponNullifyAnim: string;
    weatherConBoltExplosion: string;
}
interface CombatDamageRules {
    splashList: string[];
    c4Warhead: string;
}
interface GameOptions {
    destroyableBridges: boolean;
}
interface MapRadiationTrait {
    createRadSite(position: Position, level: number, radius: number): void;
}
interface AllianceManager {
    areAllied(player1: Player, player2: Player): boolean;
}
interface Tile {
}
interface TileOccupation {
}
/**
 * The category a victim falls into for the Ares relative damage.
 *
 * A unit that is an aircraft is an aircraft even when it is a unit, and an
 * infantry unit is infantry rather than a vehicle.
 */
export function aresRelativeDamageCategoryOf(target: any): AresRelativeDamageCategory {
    if (target?.isAircraft?.() === true) return "aircraft";
    if (target?.isBuilding?.() === true) return "building";
    if (target?.isTerrain?.() === true) return "terrain";
    if (target?.isInfantry?.() === true) return "infantry";
    return "vehicles";
}

export class Warhead {
    static readonly SPECIAL_WARHEAD_NAME = "Special";
    static readonly HE_WARHEAD_NAME = "HE";
    constructor(public rules: WarheadRules) { }
    /** Once per attributed detonation, independently of damage and of the UI. */
    applyImpactVision(world:GameWorld,house:Player|undefined):void{
        if(!house || !world.mapShroudTrait)return;
        // Source order matters for combinations: opposing maps are first
        // covered, then the owner's map is revealed, then credit effects.
        if(this.rules.phobosImpactBigGap){
            for(const player of world.getAllPlayers?.()??[]){
                if(player!==house && player.isCombatant() && !player.isAi && !player.isObserver && !player.defeated &&
                    !world.alliances.areAllied(house,player)){
                    world.mapShroudTrait.resetShroud(player,world);
                }
            }
        }
        if(this.rules.phobosImpactSpySat)world.mapShroudTrait.revealMap(house,world);
    }
    settleCredits(world:{events:EventDispatcher;currentTick?:number},house:{credits:number}|undefined,
        source:{position?:{worldPosition?:Vector3};tile?:any;tileElevation?:number;isDestroyed?:boolean;isDisposed?:boolean}|undefined,
        tile:any,elevation:number,point:Vector3):void {
        const amount=this.rules.impactMoney;
        if(!amount || !house)return;
        settleImpactMoney(amount,house);
        const display=this.rules.impactCreditDisplay;
        if(!display)return;
        if(display.atFirer && source && !source.isDestroyed && !source.isDisposed && source.tile && source.position?.worldPosition){
            tile=source.tile;elevation=source.tileElevation??0;point=source.position.worldPosition;
        }
        if(!tile || !point || !Number.isFinite(tile.rx) || !Number.isFinite(tile.ry))return;
        world.events.dispatch(new PhobosImpactCreditDisplayEvent(house,amount,display,tile.rx,tile.ry,elevation,
            {x:point.x,y:point.y,z:point.z},world.currentTick??0));
    }
    canDamage(obj: GameObject, tile: Position, zone: ZoneType, detonationHeight?: number, ordinaryExplosion = false): boolean {
        if (!obj.isSpawned || obj.isDisposed || obj.isDestroyed || obj.isCrashing) {
            return false;
        }
        if (obj.isTechno() && (obj as TechnoObject).warpedOutTrait.isInvulnerable() && !this.rules.temporal) {
            return false;
        }
        if (obj.isUnit()) {
            const unitObj = obj as UnitObject;
            if (unitObj.moveTrait.reservedPathNodes.find(node => node.tile === tile)) {
                return false;
            }
        }
        if (!obj.healthTrait) {
            return false;
        }
        if (obj.isUnit() && obj.zone === ZoneType.Air) {
            if (ordinaryExplosion && this.rules.npatch3dExplosion) {
                // #169 ordinary detonations may reach airborne units even
                // at ground height. A flat explosion never affects an
                // airborne unit, including an airborne direct hit.
                if (this.rules.npatchFlatExplosion) return false;
            }
            else if (zone !== ZoneType.Air) {
                // Stock/Ares DamageAirThreshold and all non-detonation
                // callers (e.g. projectile collision) retain their route.
                const threshold = this.rules.damageAirThreshold ?? 0;
                if (!(detonationHeight !== undefined && detonationHeight > threshold)) {
                    return false;
                }
            }
        }
        if (!obj.isUnit() && zone === ZoneType.Air) {
            return false;
        }
        if (obj.isBuilding() && obj.rules.invisibleInGame) {
            return false;
        }
        if ((obj.isTechno() || obj.isTerrain()) && obj.rules.immune && !this.rules.temporal) {
            return false;
        }
        if (obj.isTechno() && !obj.rules.warpable && this.rules.temporal) {
            return false;
        }
        if (this.rules.radiation && (!obj.isUnit() || obj.rules.immuneToRadiation)) {
            return false;
        }
        if (this.rules.psychicDamage && !obj.isInfantry()) {
            return false;
        }
        if (obj.isOverlay() && BridgeOverlayTypes.isLowBridgeHead(obj.overlayId!)) {
            return false;
        }
        return true;
    }
    canAffectTarget(target: GameObject, sourcePlayer: Player | undefined, gameWorld: GameWorld): boolean {
        return canAffectAresWarheadTarget(target, sourcePlayer, gameWorld, this.rules as any);
    }

    /** Phobos v0.4.0.2 ReceiveDamage_PenetratesIronCurtain: inspect the
     * protection source at impact. Only the ordinary nonorganic ground
     * vehicle/building body-damage seam is qualified. Generic protection,
     * live named Phobos shield pools and other damage mechanisms keep their
     * previous gates, rather than letting HP leak through a second shield. */
    private penetratesPhobosProtection(target: GameObject): boolean {
        if ((!this.rules.phobosPenetratesIronCurtain && !this.rules.phobosPenetratesForceShield) ||
            !target.isTechno() || target.rules.organic || this.rules.temporal || this.rules.radiation ||
            !(target.isBuilding() || (target.isVehicle() && target.zone === ZoneType.Ground)) ||
            target.phobosShieldTrait?.isActive()) return false;
        const inv = (target as TechnoObject).invulnerableTrait;
        if (!inv?.isActive()) return false;
        return inv.isForceShielded?.() === true ? this.rules.phobosPenetratesForceShield === true :
            inv.isIronCurtained?.() === true && this.rules.phobosPenetratesIronCurtain === true;
    }

    computeDamage(baseDamage: number, target: GameObject, gameWorld: GameWorld, isWeatherStorm = false, ignoreLightningRod = false, armorOverride?: ArmorType): number {
        if (isLaserFenceDamageInvariant(target)) return 0;
        let damage = baseDamage;
        // Ares `RelativeDamage`: the warhead's damage is a percentage of the
        // victim's own strength rather than a fixed amount. The variant for
        // the victim's category wins over the plain key.
        const relative = calculateAresRelativeDamage(this.rules as any, {
            category: aresRelativeDamageCategoryOf(target),
            strength: (target as any)?.rules?.strength,
            health: (target as any)?.healthTrait?.health,
        });
        if (relative > 0) {
            damage = relative;
        }
        if (damage > 0 && target.isTechno() && (target as TechnoObject).invulnerableTrait.isActive() &&
            !this.penetratesPhobosProtection(target)) {
            return 0;
        }
        if (target.isAircraft()) {
            const aircraft = target as TechnoObject;
            if (aircraft.missileSpawnTrait && target.zone !== ZoneType.Air) {
                return 0;
            }
        }
        if (!gameWorld.gameOpts.destroyableBridges && target.isOverlay() && target.isBridge()) {
            return 0;
        }
        if(target.isTechno()){
            const named=(target as TechnoObject).phobosInnateEffectTrait;
            if(named)damage=named.adjustArmor(damage,this.rules.name);
        }
        if (target.isInfantry()) {
            const infantry = target as InfantryObject;
            if (!this.rules.radiation && !this.rules.temporal && infantry.stance === StanceType.Prone) {
                damage *= this.rules.proneDamage;
            }
            if (infantry.stance === StanceType.Deployed) {
                damage *= this.rules.deployedDamage;
            }
        }
        if (target.isTechno() || target.isOverlay() || target.isTerrain()) {
            let armorType = armorOverride ?? (target.isTerrain() ? ArmorType.Wood : target.rules.armor);
            if (target.isOverlay() && target.isBridge()) {
                const bridgeType = BridgeOverlayTypes.getOverlayBridgeType(target.overlayId!);
                if (bridgeType === OverlayBridgeType.Wood) {
                    armorType = ArmorType.Wood;
                }
                else if (bridgeType === OverlayBridgeType.Concrete) {
                    armorType = ArmorType.Concrete;
                }
            }
            if (!(isWeatherStorm && target.isOverlay() && (target.isBridge() || target.rules.wall))) {
                damage *= this.rules.verses.get(armorType) ?? 1;
            }
            if (damage > 0 && target.isTechno()) {
                const techno = target as TechnoObject;
                if (techno.veteranTrait) {
                    damage /= techno.veteranTrait.getVeteranArmorMultiplier();
                }
                damage /= resolveAresAttachEffectCombat(
                    { armor: 1 },
                    techno.aresAttachEffectTrait?.getAggregateMultipliers(),
                ).effective.armor;
            }
            if (damage > 0 && target.isUnit()) {
                const unit = target as UnitObject;
                damage /= unit.crateBonuses.armor;
            }
        }
        if ((target.isOverlay() || target.isBuilding()) && target.rules.wall) {
            if (this.rules.wallAbsoluteDestroyer) {
                damage = Number.POSITIVE_INFINITY;
            }
            else if (!this.rules.wall && !(this.rules.wood && target.rules.armor === ArmorType.Wood)) {
                damage = 0;
            }
        }
        if (target.isOverlay() && target.isBridge() && !this.rules.wall) {
            damage = 0;
        }
        damage = resolveAresLightningRodDamage(damage, target, isWeatherStorm, ignoreLightningRod);
        return damage > 0 ? Math.floor(damage) : Math.ceil(damage);
    }
    inflictDamage(damage: number, target: GameObject, weaponInfo: WeaponInfo | undefined, gameWorld: GameWorld,
        isDirectHit = false, options?: { fixedAmount?: boolean; ordinaryTargetedBodyImpact?: boolean }): boolean {
        // A projectile/effect can retain a target reference after another
        // impact in the same simulation tick has removed that object.  The
        // retail engine treats that as a stale hit, not as a second death.
        // Keep direct callers safe as well as the normal canDamage path.
        if (target.isDestroyed || target.isDisposed || target.isCrashing || !target.healthTrait) {
            return false;
        }
        const healthTrait = target.healthTrait;
        if (damage === Number.POSITIVE_INFINITY) {
            damage = healthTrait.getHitPoints();
        }
        else if (damage > 0 && !options?.fixedAmount) {
            // Fixed-HP interactions such as multi-engineer entry cannot roll a replacement lethal hit.
            // Antares `Culling`: a warhead may cull the victim outright, but
            // only inside the health band its rank-specific
            // `Culling.BelowHealth` allows, and only after the
            // `Culling.Chance` roll succeeds.
            const culled = this.resolveAresCullingDamage(target, weaponInfo, gameWorld, damage);
            if (culled !== undefined) {
                damage = culled;
            }
        }
        const beforeBodyHp=healthTrait.getHitPoints();
        // The currently executing warhead owns this policy (including
        // unattributed area damage and any alternate warhead), not the
        // source object's current weapon. Leave other damage effects intact.
        if (this.rules.phobosDecloakDamagedTargets === false)
            healthTrait.inflictDamage(damage, weaponInfo, gameWorld, {skipDecloak:true});
        else healthTrait.inflictDamage(damage, weaponInfo, gameWorld);
        gameWorld.traits.filter(NotifyAttack).forEach((trait: any) => {
            trait[NotifyAttack.onAttack](target, weaponInfo?.obj, gameWorld, this.rules);
        });
        target.onAttack(gameWorld as any, weaponInfo);
        // Phobos v0.4.0.2 Nonprovocative suppresses attacked triggers,
        // not body damage or the object's own hit processing.
        if (!this.rules.phobosNonprovocative) {
            gameWorld.events.dispatch(new ObjectAttackedEvent(target, weaponInfo, isDirectHit));
        }
        if (target.isTechno() && !this.rules.temporal && !this.rules.preventScatter) {
            this.suppressOrScatterTarget(target as TechnoObject, gameWorld,
                options?.ordinaryTargetedBodyImpact===true&&damage>0&&healthTrait.getHitPoints()>0&&
                healthTrait.getHitPoints()<beforeBodyHp&&skipsOrdinaryNonCrawlingSuppression(gameWorld,target,weaponInfo));
        }
        if (!healthTrait.health) {
            if (target.isInfantry()) {
                (target as InfantryObject).infDeathType = this.rules.infDeath;
            }
            const infDeathAnimation = target.isInfantry()
                ? this.handleInfDeathAnimation(target, weaponInfo, gameWorld)
                : "none";
            if (infDeathAnimation === "mutation") {
                return true;
            }
            if (this.rules.temporal) {
                (target as any).deathType = DeathType.Temporal;
                (target as any).temporalWarpAwayOverride = this.rules.temporalWarpAway;
            }
            if (target.isUnit() && (target as TechnoObject).crashableTrait && target.zone === ZoneType.Air && !this.rules.temporal) {
                // Antares `Crashable`: a type may opt out of crashing and
                // simply die where it is.
                if (!npatchImmediateAirborneDeath(gameWorld.rules.npatchEdition, target) &&
                    isAresCrashableType((target as any).rules)) {
                    (target as TechnoObject).crashableTrait!.crash(weaponInfo, gameWorld);
                }
                else {
                    gameWorld.destroyObject(target, weaponInfo, undefined, isDirectHit);
                }
            }
            else {
                gameWorld.destroyObject(target, weaponInfo, undefined, isDirectHit);
            }
            return true;
        }
        return false;
    }

    /**
     * Antares `Culling` resolution.
     *
     * Returns the damage that should be applied (the victim's remaining hit
     * points, which kills it) when the cull applies, or undefined when the
     * cull does not apply and the ordinary damage must be used.
     *
     * Antares only culls when the warhead itself is marked `Culling=yes`, the
     * attacker exists, and the damage is positive. The health band is
     * selected by the attacker's rank: a positive `Culling.BelowHealth` is a
     * health percentage the victim must be at or below, a non-positive one is
     * the negated damage state the victim may be in at most.
     */
    private resolveAresCullingDamage(
        target: GameObject,
        weaponInfo: WeaponInfo | undefined,
        gameWorld: GameWorld,
        damage: number,
    ): number | undefined {
        const culling = this.rules.aresExtension?.culling;
        if (!culling || !this.rules.culling) {
            return undefined;
        }
        const attacker = weaponInfo?.obj;
        if (!attacker || !attacker.isTechno?.()) {
            return undefined;
        }
        const healthTrait = target.healthTrait!;
        const maxHitPoints = healthTrait.getMaxHitPoints?.() ?? 0;
        const healthPercent = maxHitPoints > 0
            ? (healthTrait.getHitPoints() / maxHitPoints) * 100
            : 0;
        // The retail damage state runs from 0 (destroyed) to 5 (untouched);
        // Ares compares it against the negated `Culling.BelowHealth` value.
        const damageState = maxHitPoints > 0
            ? Math.round((healthTrait.getHitPoints() / maxHitPoints) * 5)
            : 0;
        const veteranLevel = (attacker as any).veteranLevel ?? 0;
        const randomPercent = gameWorld.generateRandomInt(0, 99);
        if (!shouldApplyAresCulling(culling, veteranLevel, healthPercent, damageState, randomPercent)) {
            return undefined;
        }
        return healthTrait.getHitPoints();
    }

    /**
     * Antares `CellSpread.MaxAffect`.
     *
     * A cell spread may hit the same object several times, once per cell it
     * covers. Ares limits how many of those hits actually land: the closest
     * ones are kept and the farther ones are dropped. A negative value means
     * no limit.
     */
    private selectAresMaxAffectDistances(
        obj: GameObject,
        distances: readonly number[],
    ): readonly number[] {
        const maxAffect = this.rules.aresExtension?.cellSpreadMaxAffect;
        if (maxAffect === undefined || maxAffect < 0 || distances.length <= maxAffect) {
            return distances;
        }
        // Ares sorts the hits by distance and keeps the closest ones. The
        // sort is stable so equal distances keep their authored order.
        return [...distances]
            .map((distance, index) => ({ distance, index }))
            .sort((a, b) => a.distance - b.distance || a.index - b.index)
            .slice(0, maxAffect)
            .map(entry => entry.distance);
    }

    /**
     * Antares `IonCannon.Blast`/`IonCannon.Beam`.
     *
     * A warhead that authors these plays the blast animation at the impact
     * point and the beam animation above it. Both are presentation only, so
     * they are dispatched as ordinary animation events.
     */
    private playAresIonCannonBlast(gameWorld: GameWorld, centerTile: any, centerCoords: Vector3): void {
        const extension = this.rules.aresExtension;
        if (!extension?.ionCannonBlast && !extension?.ionCannonBeam) {
            return;
        }
        const dispatch = gameWorld.events?.dispatch;
        if (!dispatch) return;
        if (extension.ionCannonBlast) {
            dispatch(new TriggerAnimEvent(
                extension.ionCannonBlast,
                centerTile,
                centerCoords?.clone?.() ?? centerCoords,
            ));
        }
        if (extension.ionCannonBeam) {
            dispatch(new TriggerAnimEvent(
                extension.ionCannonBeam,
                centerTile,
                centerCoords?.clone?.() ?? centerCoords,
            ));
        }
    }

    private handleInfDeathAnimation(
        target: GameObject,
        weaponInfo: WeaponInfo | undefined,
        gameWorld: GameWorld,
    ): "none" | "mutation" | "nonmutation" {
        const animationName = this.rules.infDeathAnim;
        if (!animationName || !target.isInfantry() || target.rules.isHuman === false ||
            target.zone === ZoneType.Air || (target.tileElevation ?? 0) >= 10) {
            return "none";
        }
        let chain;
        try {
            chain = resolveMakeInfantryAnimationChain(
                animationName,
                (name) => gameWorld.art?.getAnimation?.(name),
            );
        }
        catch {
            return "none";
        }
        if (!chain?.valid) return "none";
        if (chain.makeInfantry >= 0) {
            return gameWorld.startAresMakeInfantryFromInfDeathAnim?.(
                target,
                animationName,
                weaponInfo,
            ) ? "mutation" : "none";
        }
        (target as any).aresInfDeathAnimationHandled = true;
        const sourcePlayer = weaponInfo?.player ?? weaponInfo?.obj?.owner;
        gameWorld.events.dispatch(new TriggerAnimEvent(
            animationName,
            target.tile,
            target.position?.worldPosition?.clone?.() ?? target.position?.worldPosition,
            sourcePlayer,
            weaponInfo?.obj,
        ));
        return "nonmutation";
    }
    private suppressOrScatterTarget(target: TechnoObject, gameWorld: GameWorld, skipOrdinaryNonCrawling=false): void {
        if (target.rules.fraidycat || (target.isVehicle() && !target.owner.isCombatant() && target.rules.insignificant)) {
            if (!target.unitOrderTrait.hasTasks()) {
                if (target.isInfantry()) {
                    (target as InfantryObject).isPanicked = true;
                }
                target.unitOrderTrait.addTask(new ScatterTask(gameWorld, undefined as any, undefined as any));
                if (target.isInfantry()) {
                    target.unitOrderTrait.addTask(new CallbackTask(() => (target as InfantryObject).isPanicked = false).setCancellable(false));
                }
            }
        }
        else if (target.isInfantry()) {
            const infantry = target as InfantryObject;
            // Extended #169 B69: a swimming infantry hit must not start
            // or refresh the ground prone response. The ordinary damage,
            // retaliation, scatter and existing suppression timers remain.
            if (gameWorld.rules.npatchEdition === "extended-169" && infantry.zone === ZoneType.Water) {
                return;
            }
            if (!skipOrdinaryNonCrawling && (infantry.moveTrait.isIdle() || infantry.suppressionTrait?.isSuppressed()) && infantry.suppressionTrait) {
                infantry.suppressionTrait.suppress();
            }
        }
    }
    createDummyWeaponInfo(): WeaponInfo {
        return {
            minRange: 0,
            range: 0,
            speed: Number.POSITIVE_INFINITY,
            type: WeaponType.Primary,
            rules: new WeaponRules(new IniSection("Dummy")),
            projectileRules: new ProjectileRules(ObjectType.Projectile, new IniSection("Dummy")),
            warhead: this
        };
    }
    /** Native YR 1.001 positive ordinary body integer order. No changes to
     * damage admission, other geometry, min/max, effects, shield or healing. */
    private yrOrdinaryVehicleBlastDamage(gameWorld: GameWorld, raw: number, body: number, legacy: number,
        obj: GameObject, source: GameObject | undefined, sourcePlayer: Player | undefined,
        directTarget: GameObject | undefined, weaponInfo: WeaponInfo | undefined, centerCoords: Vector3,
        zone: ZoneType, collisionType: CollisionType | undefined, spread: number, distance: number,
        customSpread: number | undefined, isWeatherStorm: boolean, friendly: boolean, areaDetonation: boolean): number | undefined {
        if (gameWorld.rules.yrOrdinaryAreaArmorPolicy !== YR_ORDINARY_AREA_ARMOR_POLICY ||
            weaponInfo?.ordinaryProjectileImpact !== true || weaponInfo.yrOrdinaryUnmodifiedProjectile !== true ||
            friendly || areaDetonation || customSpread !== undefined || isWeatherStorm ||
            zone !== ZoneType.Ground || (collisionType !== undefined && collisionType !== CollisionType.None && collisionType !== CollisionType.Ground) ||
            spread < 1 || distance <= 0 || !directTarget || !source || !sourcePlayer || source.owner !== sourcePlayer || source === obj) return undefined;
        const ordinaryVehicle = (o: GameObject) => o.isVehicle() && o.zone === ZoneType.Ground &&
            !o.onBridge && !o.rules.organic && !o.rules.naval && !o.rules.underwater &&
            o.tile?.rampType === 0 && o.tile?.onBridgeLandType === undefined;
        if (!ordinaryVehicle(obj) || !ordinaryVehicle(directTarget) || !ordinaryVehicle(source) ||
            obj.position.worldPosition.y !== centerCoords.y || directTarget.position.worldPosition.y !== centerCoords.y ||
            obj.phobosShieldTrait || (obj as TechnoObject).invulnerableTrait?.isActive() ||
            (directTarget as TechnoObject).invulnerableTrait?.isActive() ||
            (obj as TechnoObject).warpedOutTrait?.isActive() || (obj as TechnoObject).phobosInnateEffectTrait ||
            obj.rules.armor < ArmorType.None || obj.rules.armor > ArmorType.Special_2) return undefined;
        // This first proven slice holds AI difficulty and nonneutral house
        // bias, allies, and source-less/forced-amount damage outside the fix.
        const neutralHuman = (owner: Player) => owner.isAi === false && owner.isCombatant() &&
            !!owner.country && gameWorld.rules.isYrAreaArmorNeutralHouse?.(owner.country.id, owner.houseName) === true;
        if (!neutralHuman(sourcePlayer) || !neutralHuman(obj.owner) || !neutralHuman(directTarget.owner) ||
            obj.owner === sourcePlayer || directTarget.owner === sourcePlayer ||
            gameWorld.alliances.areAllied(obj.owner, sourcePlayer) || gameWorld.alliances.areAllied(directTarget.owner, sourcePlayer)) return undefined;
        const victim = obj as UnitObject;
        if ((victim.veteranTrait?.getVeteranArmorMultiplier() ?? 1) !== 1 || victim.crateBonuses.armor !== 1 ||
            resolveAresAttachEffectCombat({armor: 1}, victim.aresAttachEffectTrait?.getAggregateMultipliers()).effective.armor !== 1) return undefined;
        return yrOrdinaryAreaArmorDamage(raw, this.rules.verses.get(obj.rules.armor) ?? 1,
            distance * Coords.LEPTONS_PER_TILE, spread * Coords.LEPTONS_PER_TILE, this.rules.percentAtMax,
            body, legacy, gameWorld.rules.yrAreaArmorBounds);
    }
    /** Narrow native direct ordinary prone infantry integer boundary.
     * Reuse established actual unmodified projectile evidence; never
     * reapply armor/weapon modifiers or change admission/zero damage. */
    private yrOrdinaryInfantryProneDamage(gameWorld:GameWorld,raw:number,legacy:number,
        obj:GameObject,source:GameObject|undefined,sourcePlayer:Player|undefined,directTarget:GameObject|undefined,
        weaponInfo:WeaponInfo|undefined,centerCoords:Vector3,zone:ZoneType,collisionType:CollisionType|undefined,
        spread:number,distance:number,customSpread:number|undefined,isWeatherStorm:boolean,friendly:boolean,areaDetonation:boolean):number|undefined{
        if(gameWorld.rules.yrOrdinaryInfantryPronePolicy!==YR_ORDINARY_INFANTRY_PRONE_POLICY||
            weaponInfo?.ordinaryProjectileImpact!==true||weaponInfo.yrOrdinaryUnmodifiedProjectile!==true||
            friendly||areaDetonation||customSpread!==undefined||isWeatherStorm||spread!==0||distance!==0||
            zone!==ZoneType.Ground||(collisionType!==undefined&&collisionType!==CollisionType.None&&collisionType!==CollisionType.Ground)||
            !source||!sourcePlayer||source.owner!==sourcePlayer||source===obj||obj!==directTarget||
            !source.isVehicle()||source.zone!==ZoneType.Ground||source.onBridge||source.rules.organic||source.rules.naval||source.rules.underwater||
            source.tile?.rampType!==0||source.tile?.onBridgeLandType!==undefined||
            !obj.isInfantry()||!obj.isSpawned||obj.isDestroyed||obj.isDisposed||obj.zone!==ZoneType.Ground||obj.onBridge||
            !obj.rules.organic||obj.rules.armor!==ArmorType.None||obj.tile?.rampType!==0||obj.tile?.onBridgeLandType!==undefined||
            obj.position.worldPosition.y!==centerCoords.y||obj.phobosShieldTrait)return undefined;
        const victim=obj as InfantryObject;
        if(victim.stance!==StanceType.Prone||!victim.suppressionTrait?.isSuppressed()||
            victim.invulnerableTrait?.isActive()||victim.warpedOutTrait?.isActive()||victim.phobosInnateEffectTrait||
            (victim.veteranTrait?.getVeteranArmorMultiplier()??1)!==1||victim.crateBonuses.armor!==1||
            resolveAresAttachEffectCombat({armor:1},victim.aresAttachEffectTrait?.getAggregateMultipliers()).effective.armor!==1)return undefined;
        const neutralHuman=(owner:Player)=>owner.isAi===false&&owner.isCombatant()&&!!owner.country&&
            gameWorld.rules.isYrAreaArmorNeutralHouse?.(owner.country.id,owner.houseName)===true;
        if(!neutralHuman(sourcePlayer)||!neutralHuman(obj.owner)||obj.owner===sourcePlayer||
            gameWorld.alliances.areAllied(obj.owner,sourcePlayer))return undefined;
        return yrOrdinaryProneDamage(raw,this.rules.proneDamage,this.rules.verses.get(obj.rules.armor)??1,
            legacy,gameWorld.rules.yrAreaArmorBounds);
    }
    detonate(gameWorld: GameWorld, baseDamage: number, centerTile: Position, elevation: number, centerCoords: Vector3, zone: ZoneType, collisionType: CollisionType | undefined, target: {
        obj?: GameObject;
        getBridge?(): GameObject;
    }, weaponInfo: WeaponInfo | undefined, friendly: boolean, areaEffectSmudge: string | undefined, customSpread?: number, isWeatherStorm = false, targetFilter?: (object: GameObject, tile: Position) => boolean, areaDetonation = false, npatchLightningSounds?: readonly string[]): void {
        const weapon = weaponInfo?.weapon ?? this.createDummyWeaponInfo() as any;
        const sourceObj = weaponInfo?.obj;
        const sourcePlayer = weaponInfo?.player ?? weaponInfo?.obj?.owner;
        // The independently attributed area route keeps its supplied owner.
        // Like the other Phobos impact effects, a bullet uses the surviving
        // shooter's current house, otherwise its saved launch house.
        const phobosImpactOwner=weaponInfo?.projectileImpactMoneySettled && sourceObj && !sourceObj.isDestroyed && !sourceObj.isDisposed
            ? sourceObj.owner??sourcePlayer : sourcePlayer;
        // Unattributed explosions pay nobody; an explicit area owner takes
        // precedence over its source object. A bullet must not settle twice.
        if (!weaponInfo?.projectileImpactMoneySettled) {
            if (this.rules.phobosImpactSpySat || this.rules.phobosImpactBigGap) {
                this.applyImpactVision(gameWorld,sourcePlayer);
            }
            this.settleCredits(gameWorld,sourcePlayer,sourceObj,centerTile,elevation,centerCoords);
        }
        const cellSpread = customSpread ? customSpread / Coords.LEPTONS_PER_TILE : this.rules.cellSpread;
        // #169 B35: a direct, zero-spread repair IFV hit on a parked
        // vehicle must not heal the overlapping building. Its footprint
        // still participates in independently authored impact effects.
        // No special factory name, visual bib, or armor is required.
        const isolateRepairBody = gameWorld.rules.npatchEdition === "extended-169" &&
            weaponInfo?.ordinaryProjectileImpact && !areaDetonation && cellSpread === 0 &&
            baseDamage < 0 && weapon?.rules?.damage < 0 && target.obj?.isVehicle() &&
            target.obj.zone === ZoneType.Ground && zone === ZoneType.Ground &&
            target.obj.tile === centerTile && sourceObj?.isVehicle() &&
            !!(sourceObj as TechnoObject).gunnerTrait &&
            !!(sourceObj as TechnoObject).transportTrait?.units.length;
        const percentAtMax = this.rules.percentAtMax;
        const processedObjects = new Set<GameObject>();
        const objectDistances = new Map<GameObject, number[]>();
        const friendlyInfantry = new Set<GameObject>();
        const rangeHelper = new RangeHelper(gameWorld.map.tileOccupation as any);
        const tileFinder = new RadialTileFinder(gameWorld.map.tiles as any, gameWorld.map.mapBounds as any, centerTile as any, { width: 1, height: 1 }, 0, Math.ceil(cellSpread), () => true);
        let currentTile: any;
        while ((currentTile = tileFinder.getNextTile())) {
            for (const obj of gameWorld.map.getObjectsOnTile(currentTile)) {
                if (processedObjects.has(obj) && !obj.isBuilding())
                    continue;
                if (targetFilter && !targetFilter(obj, currentTile))
                    continue;
                if (collisionType === CollisionType.UnderBridge && obj.isUnit() && (obj as UnitObject).onBridge)
                    continue;
                if (sourceObj && obj.isTechno() && obj.rules.typeImmune && obj.owner === sourcePlayer && obj.name === sourceObj.name)
                    continue;
                if (!this.canDamage(obj, currentTile, zone, elevation, true))
                    continue;
                if (obj.isOverlay()) {
                    if ((!collisionType && Math.abs(obj.tileElevation - elevation) > 0.1) ||
                        (collisionType === CollisionType.OnBridge && !obj.isBridge())) {
                        continue;
                    }
                }
                let distance: number;
                if (obj.isBuilding()) {
                    distance = currentTile === centerTile ? 0 : rangeHelper.distance3(currentTile as any, centerCoords) / Coords.LEPTONS_PER_TILE;
                }
                else if (obj.isTerrain() || obj.isOverlay()) {
                    distance = rangeHelper.distance3(currentTile as any, centerTile as any) / Coords.LEPTONS_PER_TILE;
                }
                else {
                    // #169 scales the vertical part of a unit's explosion
                    // distance, not weapon range or projectile trajectory.
                    distance = rangeHelper.distance3(obj as any, centerCoords,
                        this.rules.npatch3dExplosion && obj.isUnit() ? 3 : 1) / Coords.LEPTONS_PER_TILE;
                }
                if (distance < 0.001)
                    distance = 0;
                if (friendly && obj.isInfantry() && sourcePlayer &&
                    (obj.owner === sourcePlayer ||
                        gameWorld.alliances?.areAllied?.(obj.owner, sourcePlayer) === true ||
                        gameWorld.areAllied?.(obj.owner, sourcePlayer) === true)) {
                    friendlyInfantry.add(obj);
                }
                if (!cellSpread) {
                    if (obj.isTerrain()) {
                        if (currentTile !== centerTile || !this.rules.wall)
                            continue;
                    }
                    else if (!friendly && (currentTile !== centerTile || (!areaDetonation && !obj.isBuilding() && obj !== (target.obj || target.getBridge?.())))) {
                        continue;
                    }
                }
                if (cellSpread && distance > cellSpread)
                    continue;
                processedObjects.add(obj);
                const distances = obj.isBuilding() ? (objectDistances.get(obj) || []).concat(distance) : [distance];
                objectDistances.set(obj, distances);
            }
        }
        let hasInvulnerableHit = false;
        let directHitTarget: GameObject | undefined;
        const npatchLegacyEmp = gameWorld.rules.npatchEdition === "extended-169" && this.rules.emEffect;
        for (const obj of processedObjects) {
            if (obj.isDestroyed || obj.isCrashing)
                continue;
            if (npatchLegacyEmp) {
                // #169 legacy EMEffect uses Damage as time, not body or
                // shield HP damage. Keep the Ares and Phobos ordinary impact
                // routes below intact for their own warhead semantics.
                if (obj.isTechno() && !friendlyInfantry.has(obj) && this.canAffectTarget(obj, sourcePlayer, gameWorld)) {
                    const techno = obj as TechnoObject;
                    if (techno.invulnerableTrait?.isActive()) {
                        hasInvulnerableHit = true;
                    }
                    else if (!techno.warpedOutTrait?.isActive()) {
                        const duration = npatchLegacyEmpDuration(baseDamage,
                            this.rules.verses.get(obj.rules.armor) ?? 1, cellSpread,
                            Math.min(...(objectDistances.get(obj) ?? [0])), percentAtMax);
                        if (techno.empTrait?.applyNpatch?.(duration, sourcePlayer, gameWorld) && obj === target.obj)
                            directHitTarget = obj;
                    }
                }
                continue;
            }
            const carrier=(obj as any).phobosInnateEffectTrait;
            const namedRule=carrier && (gameWorld.rules as any).phobosInnateEffects?.warhead(this.rules.name);
            if(namedRule && obj.isTechno() && ((obj as any).healthTrait?.getHitPoints?.()??0)>0 && !((obj as any).warpedOutTrait?.isActive?.()) &&
                this.canAffectTarget(obj,sourcePlayer,gameWorld) &&
                (!this.rules.effectsRequireVerses || (this.rules.verses.get(obj.rules.armor)??1)!==0) &&
                ((this.rules.cellSpread>0 && Math.min(...(objectDistances.get(obj)??[Infinity]))<=this.rules.cellSpread) ||
                    (obj===target.obj && Math.hypot(
                        obj.position.worldPosition.x-centerCoords.x,obj.position.worldPosition.y-centerCoords.y,
                        obj.position.worldPosition.z-centerCoords.z)<Coords.LEPTONS_PER_TILE/4))){
                const inv=(obj as any).invulnerableTrait;
                carrier.applyWarhead(namedRule,inv?.isActive()?inv.isForceShielded?.()?"force":"iron":"none",
                    sourceObj?.isTechno()&&Number.isSafeInteger(sourceObj.id)?sourceObj:null);
            }
            let damage = this.computeDamage(
                baseDamage, obj, gameWorld, isWeatherStorm,
                (weaponInfo as any)?.aresIgnoreLightningRod === true,
            );
            // Select shield armor independently of body armor. Read current state again
            // for each impact; another projectile may already have broken the pool.
            const shieldState=obj.phobosShieldTrait;
            const mindControl=this.rules.phobosRemoveMindControl && obj.isTechno()?(obj as TechnoObject).mindControllableTrait:undefined;
            const disguise=this.rules.phobosRemoveDisguise && obj.isTechno()?(obj as TechnoObject).disguiseTrait:undefined;
            const wantMindRelease=this.rules.phobosRemoveMindControl && !!mindControl?.getController() && !mindControl.isPermanent();
            const wantDisguiseRelease=this.rules.phobosRemoveDisguise && disguise?.isDisguised() && (obj.isInfantry()||obj.isVehicle());
            const eligiblePhobosRelease=(wantMindRelease||wantDisguiseRelease) && (obj.healthTrait?.getHitPoints()??0)>0 &&
                !(obj as TechnoObject).warpedOutTrait?.isActive() &&
                this.canAffectTarget(obj,phobosImpactOwner,gameWorld) &&
                (!this.rules.effectsRequireVerses || (this.rules.verses.get(effectiveShieldArmor(
                    obj.rules.armor,shieldState?.isActive()?shieldState.definition:undefined,this.rules))??1)!==0) &&
                (cellSpread>0 || (obj===target.obj && Math.hypot(
                    obj.position.worldPosition.x-centerCoords.x,obj.position.worldPosition.y-centerCoords.y,
                    obj.position.worldPosition.z-centerCoords.z)<Coords.LEPTONS_PER_TILE/4));
            if (this.rules.phobosShieldBreak && shieldState?.isActive() && obj.isTechno() &&
                !(obj as TechnoObject).warpedOutTrait?.isActive() && !friendlyInfantry.has(obj) &&
                (!sourcePlayer || this.canAffectTarget(obj,sourcePlayer,gameWorld))) {
                const explicit=this.rules.phobosShieldBreakTypes;
                const eligible=explicit?.length ? explicit : this.rules.phobosShieldAffectTypes;
                const armor=effectiveShieldArmor(obj.rules.armor,shieldState.definition,this.rules);
                if ((!eligible?.length || eligible.includes(shieldState.definition.id)) &&
                    (!this.rules.effectsRequireVerses || (this.rules.verses.get(armor) ?? 1)!==0)) {
                    shieldState.breakFromWarhead(gameWorld.currentTick ?? 0);
                }
            }
            // Native ordering: eligible target/armor before changing the
            // shield, then remove disguise before freeing a mind-controlled
            // unit. These are independent of ordinary damage.
            if(eligiblePhobosRelease){
                if(wantDisguiseRelease)disguise!.removeOnImpact(obj,gameWorld);
                if(wantMindRelease)mindControl!.restore(gameWorld);
            }
            const shield: PhobosShieldTrait | undefined =
                baseDamage !== 0 && Number.isFinite(baseDamage) && Number.isFinite(damage) &&
                obj.isTechno() && !this.rules.temporal && shieldState && !penetratesShield(this.rules, shieldState.definition) &&
                !obj.rules.immune && !(obj as TechnoObject).invulnerableTrait.isActive() &&
                !(obj as TechnoObject).warpedOutTrait?.isActive() && obj.phobosShieldTrait?.isActive()
                    ? obj.phobosShieldTrait : undefined;
            let shieldDamage=shield ? this.computeDamage(baseDamage,obj,gameWorld,isWeatherStorm,
                (weaponInfo as any)?.aresIgnoreLightningRod === true,
                shield.definition.inheritArmor ? obj.rules.armor : shield.definition.armor) : 0;
            if (isolateRepairBody && obj.isBuilding()) {
                // Suppress only healing, not an explicitly damaging sign
                // conversion or other independent warhead effects.
                damage = Math.max(0, damage);
                shieldDamage = Math.max(0, shieldDamage);
            }
            if ((baseDamage > 0 || shield) && obj.isTechno() && sourcePlayer &&
                !this.canAffectTarget(obj, sourcePlayer, gameWorld)) {
                damage = 0;
                shieldDamage = 0;
            }
            if (friendlyInfantry.has(obj)) {
                damage = 0;
                shieldDamage = 0;
            }
            // The pinned Foot receive-damage hook decides the cleanup from
            // the original signed damage, not armor-adjusted body damage.
            // Explicit zero-damage effects still require the ordinary
            // zero-damage delivery path. Do not infer a cleanup from a later
            // positive->negative Verses conversion.
            const parasiteMode=this.rules.phobosParasiteRemoval;
            if((parasiteMode==="always" || (parasiteMode==="negative" && baseDamage<0)) &&
                (baseDamage!==0 || this.rules.allowZeroDamage) && obj.isUnit() && !friendlyInfantry.has(obj) &&
                (!sourcePlayer || this.canAffectTarget(obj,sourcePlayer,gameWorld))){
                (obj as UnitObject).parasiteableTrait?.removeByWarhead(obj,gameWorld,sourceObj);
            }
            const verses = obj.isTechno() ? (this.rules.verses.get(obj.rules.armor) ?? 1) : 1;
            const aresEffectsAllowed = (!this.rules.effectsRequireVerses || verses !== 0) &&
                (!this.rules.effectsRequireDamage || damage > 0);
            if (aresEffectsAllowed && sourceObj && sourceObj !== obj && obj.isUnit() &&
                (sourceObj as TechnoObject).transportTrait) {
                const chronoDecision = applyAresChronoPrison(
                    sourceObj,
                    obj,
                    weapon,
                    gameWorld as any,
                    {
                        warheadIsTemporal: this.rules.temporal,
                        warheadCanAffect: true,
                    },
                );
                if (chronoDecision.eligible) {
                    if (obj === target.obj) {
                        directHitTarget = obj;
                    }
                    continue;
                }
                // Temporal abductors are completed by TemporalTrait at the
                // erase point; they must not fall through to conventional
                // detonation while waiting for that lifecycle.
                if (chronoDecision.waitForTemporalErasure) {
                    continue;
                }
            }
            // Ares `Flash.Duration`: the victim flashes white so the player
            // sees that the hit landed. A warhead that names no duration uses
            // the retail seven frames.
            obj.flashTrait?.flash?.(
                this.rules.flashDuration > 0 ? this.rules.flashDuration : FlashTrait.DEFAULT_DURATION,
            );
            const empApplied = this.applyEmp(obj, weaponInfo, gameWorld);
            if (empApplied && obj.isTechno() && !obj.isAircraft() &&
                obj.rules.empThreshold !== undefined &&
                aresEmpThresholdExceeded(
                    obj.rules.empThreshold,
                    (obj as TechnoObject).empTrait?.getRemainingFrames?.() ?? 0,
                    obj.zone === ZoneType.Air,
                    !!(obj as any).isParachuting?.() || !!(obj as any).parachuting,
                )) {
                gameWorld.destroyObject(obj, weaponInfo);
                continue;
            }
            const attachEffectApplied = this.applyAresAttachEffect(obj, gameWorld, sourcePlayer);
            // Ares `Sonar.Duration` and `DisableWeapons.Duration`: the warhead
            // reveals the target by the sonar or stops it firing, for the
            // duration the content names.
            if (aresEffectsAllowed && obj.isTechno()) {
                const effectTrait = (obj as any).aresWarheadEffectTrait;
                if (effectTrait) {
                    if (this.rules.sonarDuration !== 0) {
                        effectTrait.revealBySonar(this.rules.sonarDuration);
                    }
                    if (this.rules.disableWeaponsDuration !== 0) {
                        effectTrait.disableWeapons(this.rules.disableWeaponsDuration);
                    }
                }
            }
            const killDriverApplied = aresEffectsAllowed && this.rules.killDriver && obj.isTechno() &&
                sourceObj &&
                applyAresKillDriver(obj as any, sourceObj, gameWorld as any, {
                    killDriver: this.rules.killDriver,
                    killDriverBelowPercent: this.rules.killDriverBelowPercent,
                    killDriverChance: this.rules.killDriverChance,
                    killDriverOwner: this.rules.killDriverOwner,
                    killDriverRemoveVeterancy: this.rules.killDriverRemoveVeterancy,
                    affectsAllies: this.rules.affectsAllies,
                    affectsEnemies: this.rules.affectsEnemies,
                });
             if (killDriverApplied) {
                 if (obj === target.obj) {
                     directHitTarget = obj;
                 }
                  this.applyIronCurtain(obj, weaponInfo, gameWorld, baseDamage);
                 continue;
             }

            // AllowZeroDamage lets a zero-damage warhead still pass through the
            // remaining damage/notification path (e.g. so Malicious=no or
            // attack notifications still apply). Without it, zero-damage hits
            // are skipped after effects have been attempted.
            if (!damage && !shieldDamage && !empApplied && !attachEffectApplied && !this.rules.allowZeroDamage &&
                !this.rules.ironCurtainDuration)
                continue;
            let penetratedBodyDamage = false;
            for (const distance of this.selectAresMaxAffectDistances(
                obj,
                damage || shieldDamage ? objectDistances.get(obj)! : [],
            )) {
                const atDistance=(amount:number):number=>{
                    let result=amount;
                    if (cellSpread > 0 && Number.isFinite(result)) {
                        result = MathUtils.lerp(result, percentAtMax * result, distance / cellSpread);
                    }
                    if (Math.abs(result) < 1 && (!cellSpread || result / amount >= 0.25)) {
                        result = Math.sign(result);
                    }
                    return result > 0 ? Math.floor(result) : Math.ceil(result);
                };
                let finalDamage = atDistance(damage);
                const corrected = this.yrOrdinaryVehicleBlastDamage(gameWorld,
                    baseDamage, damage, finalDamage, obj, sourceObj, sourcePlayer, target.obj,
                    weaponInfo, centerCoords, zone, collisionType, cellSpread, distance,
                    customSpread, isWeatherStorm, friendly, areaDetonation);
                if (corrected !== undefined) finalDamage = corrected;
                const proneCorrected=this.yrOrdinaryInfantryProneDamage(gameWorld,baseDamage,finalDamage,obj,sourceObj,sourcePlayer,
                    target.obj,weaponInfo,centerCoords,zone,collisionType,cellSpread,distance,customSpread,isWeatherStorm,friendly,areaDetonation);
                if(proneCorrected!==undefined)finalDamage=proneCorrected;
                const activeShield = shield?.isActive() &&
                    Number.isFinite(shieldDamage) && Number.isFinite(finalDamage);
                if (activeShield) {
                    const absorbed=atDistance(shieldDamage);
                    if (!absorbed && !finalDamage) continue;
                    const types=this.rules.phobosShieldAffectTypes;
                    const applies=!types?.length || types.includes(shield!.definition.id);
                    finalDamage=shield!.absorb(absorbed,finalDamage,
                        applies ? this.rules.phobosShieldAbsorbPercent : undefined,
                        applies ? this.rules.phobosShieldPassPercent : undefined, gameWorld.currentTick ?? 0,
                        this.rules.phobosShieldHitLimits);
                    // Native TEvent 600 is raised from the receive-damage hook, not
                    // every time a pool is observed at zero. In particular, a
                    // pre-damage Shield.Break or isolated self-decay is not this event.
                    if (!shield!.isActive() && finalDamage>=0) {
                        gameWorld.events.dispatch(new PhobosShieldBrokenEvent(obj));
                    }
                }
                // Healing a shield is not an attack on its owner (no body-damage events).
                if (!finalDamage && (!activeShield || baseDamage < 0))
                    continue;
                const healthTrait = obj.healthTrait!;
                if (finalDamage < 0) {
                    // Target-cell effects such as Ares GenericWarhead can
                    // intentionally heal without an attacking TechnoType.
                    // HealthTrait/parasite cleanup already accepts an absent
                    // healer, so do not turn a valid area heal into a match
                    // crash merely because there is no source object.
                    healthTrait.healBy(-finalDamage, sourceObj as any, gameWorld,
                        parasiteMode===undefined?undefined:{skipParasiteRemoval:true});
                    if (healthTrait.health === 100)
                        break;
                }
                else {
                    if (obj === target.obj && distance < 1) {
                        directHitTarget = obj;
                    }
                    if (this.rules.causesDelayKill && obj.isBuilding() && (obj as any).delayedKillTrait) {
                        const currentHP = healthTrait.getHitPoints();
                        if (finalDamage >= currentHP) {
                            finalDamage = currentHP - 1;
                            const delayedKill = (obj as any).delayedKillTrait;
                            if (!delayedKill.isActive()) {
                                const maxDelay = this.rules.delayKillAtMax;
                                let delayFrames = this.rules.delayKillFrames;
                                delayFrames = MathUtils.lerp(delayFrames, maxDelay * delayFrames, distance / cellSpread);
                                delayedKill.activate(delayFrames, weaponInfo);
                            }
                        }
                    }
                    if (finalDamage > 0 && gameWorld.rules.npatchEdition === "extended-169" &&
                        !this.rules.temporal && obj.isBuilding()) {
                        this.applyNpatchBunkerPenetration(obj, weaponInfo, gameWorld);
                    }
                    if (finalDamage > 0 && this.penetratesPhobosProtection(obj)) penetratedBodyDamage = true;
                    const ordinaryTargetedBodyImpact=weaponInfo?.ordinaryProjectileImpact===true&&
                        weaponInfo.yrOrdinaryUnmodifiedProjectile===true&&obj===target.obj&&cellSpread===0&&distance===0&&
                        !areaDetonation&&customSpread===undefined&&!isWeatherStorm&&zone===ZoneType.Ground;
                    if (this.inflictDamage(finalDamage, obj, weaponInfo, gameWorld, !directHitTarget,
                        ordinaryTargetedBodyImpact?{ordinaryTargetedBodyImpact:true}:undefined)) {
                        break;
                    }
                    if (obj.isVehicle() && this.rules.rocker) {
                        const rockIntensity = MathUtils.clamp(damage / 300, 0, 1);
                        if (rockIntensity > 0) {
                            const rockDirection = FacingUtil.fromMapCoords((obj.position.getMapPosition() as any).clone().sub(Coords.vecWorldToGround(centerCoords as any) as any) as any) - obj.direction;
                            obj.applyRocking(rockDirection, rockIntensity);
                        }
                    }
                 }
             }
             this.applyIronCurtain(obj, weaponInfo, gameWorld, baseDamage);
             // A genuinely damaging penetrating hit is not nullified merely
             // because the protection timer remains active afterward.
             if (obj.isTechno() && (obj as TechnoObject).invulnerableTrait.isActive() && !penetratedBodyDamage) {
                hasInvulnerableHit = true;
            }
        }
        const radLevel = (weapon as any).rules.radLevel;
        if (radLevel && cellSpread) {
            gameWorld.mapRadiationTrait.createRadSite(centerTile, radLevel, cellSpread + 1);
        }
        const animation = isWeatherStorm ? undefined :
            hasInvulnerableHit ? gameWorld.rules.audioVisual.weaponNullifyAnim :
                this.pickExplodeAnim(baseDamage, directHitTarget, zone, gameWorld, isWeatherStorm);
        if (!hasInvulnerableHit && zone === ZoneType.Ground) {
            const terrainEffect = new AnimTerrainEffect();
            if (animation)
                terrainEffect.destroyOre(animation, centerTile, gameWorld);
            if (areaEffectSmudge)
                terrainEffect.spawnSmudges(areaEffectSmudge, centerTile, gameWorld);
            if (animation)
                terrainEffect.spawnSmudges(animation, centerTile, gameWorld);
        }
        gameWorld.events.dispatch(new WarheadDetonateEvent(
            this,
            centerCoords,
            animation,
            isWeatherStorm,
            centerTile,
            elevation,
            zone,
             sourcePlayer,
             sourceObj,
             this.rules.rippleRadius,
             this.rules.npatchImpactRipple === true && weaponInfo?.ordinaryProjectileImpact === true,
             isWeatherStorm ? npatchLightningSounds : undefined,
         ));
        this.playAresIonCannonBlast(gameWorld, centerTile, centerCoords);

    }

    private applyNpatchBunkerPenetration(
        building: GameObject, weaponInfo: WeaponInfo | undefined, world: GameWorld,
    ): void {
        if (building.isDestroyed || building.isDisposed) return;
        const rules = (building as any).rules;
        const garrison = (building as any).garrisonTrait;
        if (!garrison?.getOccupantsInEntryOrder) return;
        const mode = npatchBunkerPenetrationMode(world.rules.npatchEdition,
            rules.ini?.getNumber("BunkerProtectionLevel", 0) ?? 0,
            this.rules.npatchBunkerPenetrationLevel ?? 0, rules.occupantsPowerBonus ?? 0);
        if (mode === "none") return;
        const occupants = (garrison.getOccupantsInEntryOrder() as GameObject[])
            .filter(unit => !unit.isDestroyed && !unit.isDisposed);
        const victims = mode === "all" ? occupants : occupants.slice(-1);
        for (const unit of victims) {
            // Existing destruction notifications remove the limbo infantry,
            // refresh the garrison and account for the actual attacker.
            // Do not splice the membership or fabricate kills ourselves.
            if (!unit.isDestroyed && !unit.isDisposed) world.destroyObject(unit, weaponInfo);
        }
    }

    private applyIronCurtain(
        target: GameObject,
        weaponInfo: WeaponInfo | undefined,
        gameWorld: GameWorld,
        damage: number,
    ): void {
        if (!this.rules.ironCurtainDuration || !target.isTechno() ||
            target.isDestroyed || target.isDisposed || target.isCrashing || !target.healthTrait) {
            return;
        }
        const sourcePlayer = weaponInfo?.player ?? weaponInfo?.obj?.owner;
        if (!this.canAffectTarget(target, sourcePlayer, gameWorld)) return;
        const verses = this.rules.verses.get(target.rules.armor) ?? 1;
        if (verses === 0) return;
        const modifier = target.rules.ironCurtainModifier ?? 1;
        const duration = this.rules.ironCurtainDuration > 0
            ? Math.trunc(this.rules.ironCurtainDuration * modifier)
            : this.rules.ironCurtainDuration;
        const protection = (target as TechnoObject).invulnerableTrait;
        const wasProtected = protection?.isActive?.() === true;
        if (damage !== 0 && duration > 0 && !wasProtected && (target.isInfantry() || target.rules.organic === true)) {
            this.inflictDamage(Number.POSITIVE_INFINITY, target, weaponInfo, gameWorld, false);
            return;
        }
        protection?.applyIronCurtain?.(
            this.rules.ironCurtainDuration,
            this.rules.ironCurtainCap,
            modifier,
            gameWorld.currentTick,
        );
        // Antares `IronCurtain.Flash`: a warhead may suppress the visual
        // flash of the iron curtain protection it applies.
        const flash = this.rules.aresExtension?.ironCurtainFlash;
        if (flash !== undefined && (protection as any)) {
            (protection as any).aresFlashEnabled = flash;
        }
    }

    private applyAresAttachEffect(
        target: GameObject,
        gameWorld: GameWorld,
        sourcePlayer?: Player,
    ): AresAttachEffectApplyResult | undefined {
        const definition = this.rules.aresAttachEffect;
        if (!definition || !target.isTechno() || target.isDestroyed || target.isCrashing) {
            return undefined;
        }
        if (sourcePlayer && !this.canAffectTarget(target, sourcePlayer, gameWorld)) {
            return undefined;
        }

        const techno = target as TechnoObject & {
            aresAttachEffectTrait?: {
                apply(effectId: string, definition: unknown, options: {
                    protectedByIronCurtainOrForceShield?: boolean;
                    context?: GameWorld;
                    sourcePlayer?: Player;
                    origin?: { kind: "warhead" | "techno"; ownerName: string };
                }): AresAttachEffectApplyResult;
            };
        };
        const verses = this.rules.verses.get(target.rules.armor) ?? 1;
        if (verses === 0) {
            return undefined;
        }

        // Warhead-owned AttachEffects are valid on every TechnoType.  The
        // trait is created lazily so ordinary retail units do not pay an
        // idle per-tick cost when the loaded rules contain no AttachEffect.
        if (definition.cloakable && !techno.cloakableTrait) {
            techno.cloakableTrait = new CloakableTrait(
                techno,
                gameWorld.rules.general.cloakDelay,
                false,
                (techno.rules as any)?.aresUnit?.cloak,
                (techno.rules as any)?.aresUnit?.cloak?.stages,
            );
            if (gameWorld.addObjectTrait) {
                gameWorld.addObjectTrait(techno, techno.cloakableTrait);
            }
            else if (techno.addTrait) {
                techno.addTrait(techno.cloakableTrait);
            }
            else {
                techno.traits?.add(techno.cloakableTrait);
            }
        }
        if (!techno.aresAttachEffectTrait) {
            const trait = new AresAttachEffectTrait({
                gameObject: techno,
                // Canonical snapshot identity for damage attribution: the
                // player's index in the deterministic PlayerList order.
                getPlayerIndex: (player: Player) => {
                    const players = gameWorld.getAllPlayers?.() ?? [];
                    const index = players.indexOf(player);
                    return index === -1 ? undefined : index;
                },
            });
            techno.aresAttachEffectTrait = trait;
            if (gameWorld.addObjectTrait) {
                gameWorld.addObjectTrait(techno, trait);
            }
            else if (techno.addTrait) {
                techno.addTrait(trait);
            }
            else {
                techno.traits?.add(trait);
            }
        }

        const result = techno.aresAttachEffectTrait.apply(
            this.rules.name,
            definition,
            {
                protectedByIronCurtainOrForceShield: techno.invulnerableTrait.isActive(),
                context: gameWorld,
                sourcePlayer,
                origin: {
                    kind: "warhead",
                    ownerName: String(this.rules.name ?? ""),
                },
            },
        );
        if (result.forceDecloak) {
            (techno as any).cloakableTrait?.uncloak?.(gameWorld);
        }
        return result;
    }
    /**
     * Ares delivers EMP independently from ordinary weapon damage.  In
     * particular, a warhead may paralyze a target while its Damage/Verses
     * calculation produces zero; only a 0% Verses entry suppresses the EMP.
     */
    private applyEmp(target: GameObject, weaponInfo: WeaponInfo | undefined, gameWorld: GameWorld): boolean {
        if (!this.rules.empDuration || !target.isTechno()) {
            return false;
        }
        const techno = target as TechnoObject;
        const sourcePlayer = weaponInfo?.player ?? weaponInfo?.obj?.owner;
        if (!techno.empTrait || techno.rules.immuneToEMP || isAresEmpTypeImmune(techno, sourcePlayer)) {
            return false;
        }
        const verses = this.rules.verses.get(target.rules.armor);
        if (verses === 0) {
            return false;
        }

        if (!this.canAffectTarget(target, sourcePlayer, gameWorld)) {
            return false;
        }

        return techno.empTrait.apply(
            this.rules.empDuration,
            this.rules.empCap,
            techno.rules.empModifier ?? 1,
            sourcePlayer,
            gameWorld,
        );
    }
    private pickExplodeAnim(damage: number, directHitTarget: GameObject | undefined, zone: ZoneType, gameWorld: GameWorld, isWeatherStorm: boolean): string | undefined {
        // A negative Damage is a repair/heal warhead. It must not play an
        // explosion, and because the same animation drives AnimTerrainEffect,
        // it must not destroy ore either. The old truthiness guard let a
        // negative value through, so repair beams blew up the tile they healed.
        if (!(damage > 0))
            return undefined;
        if (isWeatherStorm) {
            return gameWorld.rules.audioVisual.weatherConBoltExplosion;
        }
        if (this.rules.conventional && zone === ZoneType.Water) {
            if (!directHitTarget || directHitTarget.isBuilding() ||
                (directHitTarget.isVehicle() && (directHitTarget as TechnoObject).submergibleTrait)) {
                const splashList = gameWorld.rules.combatDamage.splashList;
                const index = MathUtils.clamp(Math.floor(damage / 50), 0, splashList.length - 1);
                return splashList[index];
            }
        }
        const animCount = this.rules.animList.length;
        if (!animCount)
            return undefined;
        let animIndex: number;
        if (gameWorld.rules.combatDamage.c4Warhead === this.rules.name) {
            animIndex = animCount - 1;
        }
        else if (this.rules.emEffect) {
            animIndex = gameWorld.generateRandomInt(0, animCount - 1);
        }
        else {
            animIndex = MathUtils.clamp(Math.floor(damage / 25), 0, animCount - 1);
        }
        return this.rules.animList[animIndex];
    }
}
