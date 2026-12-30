import {ordinaryPhobosRearmDelay} from "@/extensions/phobos/OrdinaryRearmDelay";
import { suppressAresOrdinaryShotDamage } from "@/extensions/ares/AresOrdinaryShotDamage";
import type { WeaponRules as ParsedWeaponRules } from "@/game/rules/WeaponRules";
import type { ProjectileRules as ParsedProjectileRules } from "@/game/rules/ProjectileRules";
import type { WarheadRules as ParsedWarheadRules } from "@/game/rules/WarheadRules";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import {captureNpatchGarrisonFiringAttribution,type GarrisonFiringAttribution} from "@/extensions/npatch/GarrisonFireAttribution";
import { authoredWeaponAmmo, weaponHasAmmo } from "@/extensions/ares/AresWeaponAmmo";
import { getNpatchRofBurstDelay, usesNpatchAlternateBurstFlh } from "@/extensions/npatch/BurstRof";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import { Warhead } from "@/game/Warhead";
import type { PhobosInnateEffects } from "@/extensions/phobos/InnateEffects";
import { fnv32aStrings } from "@/util/math";
import { FlhCoords } from "@/game/art/FlhCoords";
import { WeaponFireEvent } from "@/game/event/WeaponFireEvent";
import * as geometry from "@/game/math/geometry";
import { ObjectRules } from "@/game/rules/ObjectRules";
import { Coords } from "@/game/Coords";
import { ObjectType } from "@/engine/type/ObjectType";
import { WeaponTargeting } from "@/game/WeaponTargeting";
import { WeaponType } from "@/game/WeaponType";
import { Vector2 } from "@/game/math/Vector2";
import { Vector3 } from "@/game/math/Vector3";
import {
    resolveAresAttachEffectCombat,
    type AresAttachEffectAggregateInput,
} from "@/extensions/ares/AresAttachEffectCombat";
interface GameMap {
    isWithinHardBounds(position: any): boolean;
}
interface GameEngine {
    rules?: { npatchEdition?: NpatchEdition; phobosEdition?: string };
    map: GameMap;
    events: {
        dispatch(event: WeaponFireEvent): void;
    };
    createProjectile(name: string, gameObject: GameObject, weapon: Weapon, target: Target, flag: boolean): GameObject;
    spawnObject(obj: GameObject, tile: any): void;
    unlimboObject(obj: GameObject, tile: any): void;
    limboObject(obj: GameObject, options: {
        selected: boolean;
        controlGroup: number;
    }): void;
    getUnitSelection(): {
        isSelected(obj: GameObject): boolean;
        getOrCreateSelectionModel(obj: GameObject): {
            getControlGroupNumber(): number;
        };
    };
    generateRandomInt(min: number, max: number): number;
    mapShroudTrait: {
        getPlayerShroud(owner: any): {
            isShrouded(tile: any, elevation: number): boolean;
            revealTemporarily(obj: GameObject): void;
        } | null;
    };
}
interface GameObject {
    rules: any;
    zone?: ZoneType;
    position: {
        getMapPosition(): any;
        moveToLeptons(position: any): void;
        moveByLeptons(x: number, y: number): void;
        moveByLeptons3(vector: Vector3): void;
        tileElevation: number;
        tile: any;
        worldPosition: Vector3;
    };
    direction: number;
    art: {
        turretOffset: number;
        getNpatchAlternateBurstFlh?(shotIndex: number): FlhCoords;
    };
    tile: any;
    tileElevation: number;
    owner: {
        removeOwnedObject(obj: GameObject): void;
    };
    baseDamageMultiplier?: number;
    npatchGarrisonFiring?: GarrisonFiringAttribution;
    isBuilding(): boolean;
    isUnit(): boolean;
    isAircraft(): boolean;
    isInfantry(): boolean;
    isVehicle(): boolean;
    isTechno(): boolean;
    dispose(): void;
    overpoweredTrait?: any;
    baseDamageBonus?: number;
    prismBeamThicknessOffset?: number;
    primaryWeapon?: Weapon;
    secondaryWeapon?: Weapon;
    veteranLevel?: VeteranLevel;
    garrisonTrait?: {
        isOccupied(): boolean;
        units: {
            length: number;
        };
    };
    openToppedTrait?: {
        getArmedPassengerCount(): number;
        isPassengerWeapon?(weapon: Weapon): boolean;
    };
    /** Antares `Berserk.ROFMultiplier`: the berserk state of the unit. */
    berserkTrait?: {
        isActive(): boolean;
    };
    veteranTrait?: {
        getVeteranRofMultiplier(): number;
    };
    phobosInnateEffectTrait?:{getFirepower():number};
    aresAttachEffectTrait?: {
        getAggregateMultipliers(): AresAttachEffectAggregateInput;
    };
    ammoTrait?: {
        ammo: number;
    };
    airSpawnTrait?: {
        prepareLaunch(gameObject: GameObject, target: Target, engine: GameEngine): GameObject | null;
        availableSpawns: number;
    };
    turretTrait?: {
        facing: number;
    };
    cloakableTrait?: {
        uncloak(engine: GameEngine): void;
    };
    parasiteableTrait?: {
        beingBoarded: boolean;
    };
    crateBonuses: {
        firepower: number;
    };
    getFoundationCenterOffset(): {
        x: number;
        y: number;
    };
}
interface Target {
    obj?: GameObject;
}
interface WeaponRules {
    name: string;
    damage?:number;
    aresApplyDamage?: boolean;
    warhead: string;
    projectile: string;
    spawner?: boolean;
    minimumRange: number;
    range: number;
    rof: number;
    burst: number;
    ammoCost?: number;
    iniSpeed: number;
    limboLaunch?: boolean;
    revealOnFire?: boolean;
    decloakToFire?: boolean;
    /** Antares `[CombatDamage] BerserkROFMultiplier` global fallback. */
    combatDamage?: { berserkRofMultiplier?: number; openToppedDamageMultiplier?: number };
}
interface ProjectileRules {
    name: string;
    arcing?: boolean;
    rot?: boolean;
    inviso?: boolean;
    iniRot: number;
}
interface WarheadRules {
    parasite?: boolean;
}
interface RulesEngine {
    phobosInnateEffects?:PhobosInnateEffects;
    getWeapon(name: string): WeaponRules;
    getWarhead(name: string): any;
    getProjectile(name: string): ProjectileRules;
    getObject(type: string, objectType: ObjectType): GameObject;
    general: {
        v3Rocket: {
            type: string;
        };
        dMisl: {
            type: string;
        };
    };
    combatDamage: {
        v3Warhead: string;
        dMislWarhead: string;
    };
}
export interface WeaponFireOptions {
    beamThicknessOffset?: number;
}
const ARCING_PROJECTILE_SPEED = 50;
const AIRCRAFT_BURST_COUNT_HIGH_ROT = 5;
const AIRCRAFT_BURST_COUNT_MEDIUM = 2;
const AIRCRAFT_BURST_COUNT_LOW = 1;
const ordinaryGroundVehicle = (obj: GameObject | undefined) =>
    !!obj?.isVehicle() && obj.zone === ZoneType.Ground && !obj.rules.naval && !obj.rules.organic;
export class Weapon {
    static readonly NUKE_PAYLOAD_NAME = "NukePayload";
    public readonly type: WeaponType;
    public readonly gameObject: GameObject;
    public readonly rules: WeaponRules;
    public readonly warhead: Warhead;
    public readonly projectileRules: ProjectileRules;
    public readonly flh: FlhCoords;
    public readonly targeting: WeaponTargeting;
    private cooldownTicks: number = 0;
    private burstsLeft: number = 0;
    private burstIndex: number = 0;
    private useBurstDelay: boolean = false;
    private lateralMuzzleMult: number = 1;
    private distributedFireAngle: number;
    public rangeBonus: number = 0;
    static factory(weaponName: string, weaponType: WeaponType, gameObject: GameObject, rulesEngine: RulesEngine, flh?: FlhCoords): Weapon {
        const weaponRules = rulesEngine.getWeapon(weaponName);
        let warheadName = weaponRules.warhead;
        if (warheadName === Warhead.SPECIAL_WARHEAD_NAME) {
            warheadName = this.findSpecialWarheadName(weaponRules, gameObject, rulesEngine);
        }
        const warhead = new Warhead(rulesEngine.getWarhead(warheadName));
        const projectileRules = rulesEngine.getProjectile(weaponRules.projectile);
        const filter=rulesEngine.phobosInnateEffects?.weapon(weaponName);
        const targeting = new WeaponTargeting(weaponType, projectileRules as any, weaponRules as any, warhead.rules, gameObject as any, rulesEngine.general as any,
            filter?target=>filter(target,gameObject as any,warheadName):undefined);
        return new this(weaponType, gameObject, weaponRules, warhead, projectileRules, flh || new FlhCoords(), targeting);
    }
    static findSpecialWarheadName(weaponRules: WeaponRules, gameObject: GameObject, rulesEngine: RulesEngine): string {
        if (!weaponRules.spawner) {
            throw new Error(`Weapon "${weaponRules.name}" can't use "Special" warhead without Spawner=yes`);
        }
        let warheadName: string;
        if ((gameObject as any).rules.spawns === rulesEngine.general.v3Rocket.type) {
            warheadName = rulesEngine.combatDamage.v3Warhead;
        }
        else if ((gameObject as any).rules.spawns === rulesEngine.general.dMisl.type) {
            warheadName = rulesEngine.combatDamage.dMislWarhead;
        }
        else {
            if (!(gameObject as any).rules.spawns) {
                throw new Error(`Can't use "Special" warhead on unit type "${(gameObject as any).rules.name || (gameObject as any).name}" without "Spawns"`);
            }
            const spawnedUnitRules: any = rulesEngine.getObject((gameObject as any).rules.spawns, ObjectType.Aircraft);
            if (!spawnedUnitRules.primary) {
                throw new Error(`Spawned unit doesn't have a primary weapon`);
            }
            warheadName = rulesEngine.getWeapon(spawnedUnitRules.primary).warhead;
        }
        return warheadName;
    }
    static computeSpeed(weaponRules: WeaponRules, projectileRules: ProjectileRules): number {
        if (projectileRules.arcing) {
            return 0.75 * ObjectRules.iniSpeedToLeptonsPerTick(ARCING_PROJECTILE_SPEED, 100);
        }
        if (!projectileRules.rot ||
            projectileRules.inviso ||
            (weaponRules as any).isLaser ||
            (weaponRules as any).isElectricBolt ||
            (weaponRules as any).aresWeaponVisuals?.waveIsLaser ||
            (weaponRules as any).aresWeaponVisuals?.waveIsBigLaser) {
            return Number.POSITIVE_INFINITY;
        }
        return (weaponRules as any).speed;
    }
    constructor(type: WeaponType, gameObject: GameObject, rules: WeaponRules, warhead: Warhead, projectileRules: ProjectileRules, flh: FlhCoords, targeting: WeaponTargeting) {
        this.type = type;
        this.gameObject = gameObject;
        this.rules = rules;
        this.warhead = warhead;
        this.projectileRules = projectileRules;
        this.flh = flh;
        this.targeting = targeting;
        this.distributedFireAngle =
            gameObject.rules.distributedFire && gameObject.rules.radialFireSegments ? -90 : 0;
    }
    get name(): string {
        return this.rules.name;
    }
    /** Internal Primary/Secondary enum is also used for numbered weapon
     * stages and proxy weapons. Require the actual current own authored slot,
     * matching ArmedTrait's standard rank resolution and no special remap. */
    private isOwnAuthoredOrdinarySlot(): boolean {
        const obj = this.gameObject, rules = obj.rules;
        if (rules.weaponCount || rules.isGattling || rules.gunner ||
            obj.openToppedTrait?.isPassengerWeapon?.(this)) return false;
        const primary = this.type === WeaponType.Primary;
        if (!primary && this.type !== WeaponType.Secondary) return false;
        if ((primary ? obj.primaryWeapon : obj.secondaryWeapon) !== this) return false;
        const elite = obj.veteranLevel === VeteranLevel.Elite;
        const authoredName = primary
            ? (elite && rules.elitePrimary) || rules.primary
            : (elite && rules.eliteSecondary) || rules.secondary;
        return typeof authoredName === "string" &&
            authoredName.toLowerCase() === this.rules.name.toLowerCase();
    }

    /**
     * Canonical firing state: cooldown decides when the next shot may fire,
     * burst position decides which burst-delay and muzzle offset applies.
     * distributedFireAngle is constructor-derived from rules, so it is not
     * part of the fingerprint. rangeBonus is mutated at runtime (guard-range
     * override) and is canonical.
     */
    getHash(): number {
        return fnv32aStrings([
            "Weapon",
            this.cooldownTicks,
            this.burstsLeft,
            this.burstIndex,
            this.useBurstDelay ? 1 : 0,
            this.lateralMuzzleMult,
            this.rangeBonus,
        ]);
    }
    captureState(): Record<string, unknown> {
        return {
            version: 1,
            cooldownTicks: this.cooldownTicks,
            burstsLeft: this.burstsLeft,
            burstIndex: this.burstIndex,
            useBurstDelay: this.useBurstDelay,
            lateralMuzzleMult: this.lateralMuzzleMult,
            rangeBonus: this.rangeBonus,
        };
    }
    restoreState(state: unknown): void {
        if (!state || typeof state !== "object" || (state as any).version !== 1 ||
            !Number.isSafeInteger((state as any).cooldownTicks) || (state as any).cooldownTicks < 0 ||
            !Number.isSafeInteger((state as any).burstsLeft) || (state as any).burstsLeft < 0 ||
            !Number.isSafeInteger((state as any).burstIndex) || (state as any).burstIndex < 0 ||
            typeof (state as any).useBurstDelay !== "boolean" || !Number.isFinite((state as any).lateralMuzzleMult) ||
            !Number.isFinite((state as any).rangeBonus)) {
            throw new Error("Invalid weapon state");
        }
        this.cooldownTicks = (state as any).cooldownTicks;
        this.burstsLeft = (state as any).burstsLeft;
        this.burstIndex = (state as any).burstIndex;
        this.useBurstDelay = (state as any).useBurstDelay;
        this.lateralMuzzleMult = (state as any).lateralMuzzleMult;
        this.rangeBonus = (state as any).rangeBonus;
    }
    get minRange(): number {
        return this.rules.minimumRange;
    }
    get range(): number {
        if (this.gameObject.isBuilding() &&
            !this.gameObject.overpoweredTrait &&
            this.type === WeaponType.Secondary &&
            this.gameObject.primaryWeapon) {
            return Math.min(this.gameObject.primaryWeapon.rules.range, this.rules.range);
        }
        return this.rules.range + this.rangeBonus;
    }
    get speed(): number {
        return Weapon.computeSpeed(this.rules, this.projectileRules);
    }
    get rof(): number {
        let rateOfFire = this.rules.rof;
        if (this.gameObject.isBuilding() &&
            this.gameObject.garrisonTrait?.isOccupied()) {
            rateOfFire /= this.gameObject.garrisonTrait.units.length;
        }
        const armedPassengers = this.gameObject.isVehicle()
            ? (this.gameObject.openToppedTrait?.getArmedPassengerCount() ?? 0)
            : 0;
        if (armedPassengers > 0) {
            rateOfFire /= armedPassengers;
        }
        if (this.gameObject.veteranTrait) {
            rateOfFire *= this.gameObject.veteranTrait.getVeteranRofMultiplier();
        }
        // Antares `Berserk.ROFMultiplier`: a berserk unit fires at a
        // different rate. The global `[CombatDamage] BerserkROFMultiplier`
        // applies when the type does not author its own value.
        if (this.gameObject.berserkTrait?.isActive?.() === true) {
            const authored = this.gameObject.rules?.aresUnit?.berserk?.rofMultiplier;
            const multiplier = authored !== undefined
                ? authored
                : this.rules.combatDamage?.berserkRofMultiplier;
            if (typeof multiplier === "number" && Number.isFinite(multiplier) && multiplier > 0) {
                rateOfFire *= multiplier;
            }
        }
        return Math.floor(resolveAresAttachEffectCombat(
            { rof: rateOfFire },
            this.gameObject.aresAttachEffectTrait?.getAggregateMultipliers(),
        ).effective.rof);
    }
    getCooldownTicks(): number {
        return this.cooldownTicks;
    }
    expireCooldown(): void {
        this.cooldownTicks = 0;
    }
    resetCooldown(): void {
        this.cooldownTicks = this.rof;
    }
    hasBurstsLeft(): boolean {
        return this.burstsLeft > 0;
    }
    resetBursts(): void {
        this.burstsLeft = 0;
        this.burstIndex = 0;
        this.resetCooldown();
        if (authoredWeaponAmmo(this.gameObject, this) === undefined &&
            this.gameObject.ammoTrait && this.gameObject.ammoTrait.ammo > 0) {
            this.gameObject.ammoTrait.ammo--;
        }
    }
    tick(): void {
        if (this.cooldownTicks > 0) {
            this.cooldownTicks--;
        }
    }
    getBurstsFired(): number {
        return this.burstIndex;
    }
    fire(
        target: Target,
        engine: GameEngine,
        damageMultiplier: number = 1,
        damageBonus: number = 0,
        options: WeaponFireOptions = {},
    ): void {
        const gameObject = this.gameObject;
        const authoredCost = authoredWeaponAmmo(gameObject, this);
        if (authoredCost !== undefined && !weaponHasAmmo(gameObject, this)) return;
        const firepowerMultiplier = resolveAresAttachEffectCombat(
            { firepower: 1 },
            gameObject.aresAttachEffectTrait?.getAggregateMultipliers(),
        ).effective.firepower;
        // Apply the authored open-topped bonus to the actual passenger proxy
        // only, not the transport's own turret or another infantry's weapon.
        const transportDamageMultiplier = gameObject.openToppedTrait?.isPassengerWeapon?.(this)
            ? (gameObject.rules?.openToppedDamageMultiplier ?? this.rules.combatDamage?.openToppedDamageMultiplier ?? 1)
            : 1;
        const effectiveDamageMultiplier = damageMultiplier * firepowerMultiplier * transportDamageMultiplier;
        // Phobos 0.4.0.2 TechnoClass_FirepowerMultiplier truncates the
        // integer shot damage at firing, before the impact's armor/verses.
        // Use the existing per-projectile bonus so a later expiry cannot
        // change an already-fired projectile and stock projectiles are identical.
        const namedFirepower=gameObject.phobosInnateEffectTrait?.getFirepower() ?? 1;
        const authoredDamage=this.rules.damage ?? 0;
        const shotBonus=namedFirepower===1 ? damageBonus :
            Math.trunc((authoredDamage + damageBonus) * namedFirepower) - authoredDamage;
        let spawnedProjectile: GameObject | null = null;
        let availableSpawns = 0;
        if (gameObject.airSpawnTrait && this.rules.spawner) {
            spawnedProjectile = gameObject.airSpawnTrait.prepareLaunch(gameObject, target, engine);
            availableSpawns = gameObject.airSpawnTrait.availableSpawns;
            if (!spawnedProjectile) {
                return;
            }
        }
        const npatchRofDelay = getNpatchRofBurstDelay(engine.rules?.npatchEdition, gameObject, this.rules);
        if (this.burstsLeft > 0) {
            this.burstsLeft--;
            this.burstIndex++;
            this.lateralMuzzleMult *= -1;
        }
        else {
            this.useBurstDelay = false;
            this.burstIndex = 0;
            if (spawnedProjectile) {
                this.burstsLeft = availableSpawns;
            }
            else if (npatchRofDelay !== undefined) {
                // #169's flag requires an authored multi-shot Burst. Use
                // that count even for an aircraft which otherwise follows
                // the engine's legacy aircraft-special count.
                this.burstsLeft = this.rules.burst - 1;
                this.useBurstDelay = true;
            }
            else if (gameObject.isAircraft()) {
                this.burstsLeft =
                    this.projectileRules.iniRot <= 1
                        ? AIRCRAFT_BURST_COUNT_HIGH_ROT - 1
                        : gameObject.rules.fighter
                            ? AIRCRAFT_BURST_COUNT_LOW - 1
                            : AIRCRAFT_BURST_COUNT_MEDIUM - 1;
            }
            else {
                this.burstsLeft = this.rules.burst - 1;
                this.useBurstDelay = true;
            }
            this.lateralMuzzleMult = 1;
        }
        // The final emitted shot still belongs to its current barrel even
        // though resetBursts immediately resets the canonical state index.
        const emittedBurstIndex = this.burstIndex;
        if (this.burstsLeft > 0) {
            if (spawnedProjectile && availableSpawns > 0) {
                this.cooldownTicks = this.rules.iniSpeed;
            }
            else if (npatchRofDelay !== undefined) {
                this.cooldownTicks = npatchRofDelay;
            }
            else if (gameObject.isAircraft()) {
                // Keep the existing aircraft burst/veterancy behavior while
                // applying the generic Ares ROF multiplier to this reload
                // interval as well.
                this.cooldownTicks = Math.floor(resolveAresAttachEffectCombat(
                    { rof: this.rules.rof },
                    gameObject.aresAttachEffectTrait?.getAggregateMultipliers(),
                ).effective.rof);
            }
            else {
                this.cooldownTicks =
                    this.useBurstDelay && gameObject.rules.burstDelay?.[this.burstIndex] !== undefined
                        ? gameObject.rules.burstDelay[this.burstIndex]
                        : engine.generateRandomInt(3, 5);
            }
        }
        else {
            this.resetBursts();
        }
        if (this.rules.limboLaunch) {
            const unitSelection = engine.getUnitSelection();
            engine.limboObject(gameObject, {
                selected: unitSelection.isSelected(gameObject),
                controlGroup: unitSelection.getOrCreateSelectionModel(gameObject).getControlGroupNumber(),
            });
            if ((this.warhead.rules as any).parasite &&
                (target.obj?.isVehicle() || target.obj?.isAircraft()) &&
                target.obj.parasiteableTrait) {
                target.obj.parasiteableTrait.beingBoarded = true;
            }
        }
        const projectile = spawnedProjectile ??
            engine.createProjectile(this.projectileRules.name, gameObject, this, target, false);
        const garrisonFiring = captureNpatchGarrisonFiringAttribution(engine.rules?.npatchEdition, gameObject, this);
        if (garrisonFiring && !projectile.isAircraft()) projectile.npatchGarrisonFiring = garrisonFiring;
        projectile.baseDamageBonus = shotBonus;
        projectile.prismBeamThicknessOffset = options.beamThicknessOffset ?? 0;
        if (!projectile.isAircraft()) {
            // Antares decides conventional damage on Fire, not by mutating
            // Damage on the weapon. In the ordinary direct-shot slice the
            // existing fire-time multiplier feeds both projected HP on spawn
            // and actual impact. Keep the emitted projectile, ammo and ROF.
            const suppressDamage = this.rules.aresApplyDamage === false &&
                suppressAresOrdinaryShotDamage(
                    this.rules as ParsedWeaponRules,
                    this.projectileRules as unknown as ParsedProjectileRules,
                    this.warhead.rules as unknown as ParsedWarheadRules,
                    {
                        ordinaryProfiles: engine.rules?.npatchEdition === "none" && engine.rules?.phobosEdition === "none",
                        ownPrimaryOrSecondary: this.isOwnAuthoredOrdinarySlot(),
                        ordinaryGroundVehiclePair: target.obj !== gameObject &&
                            ordinaryGroundVehicle(gameObject) && ordinaryGroundVehicle(target.obj),
                    },
                );
            projectile.baseDamageMultiplier = suppressDamage ? 0 :
                effectiveDamageMultiplier *
                    (gameObject.isUnit() ? gameObject.crateBonuses.firepower : 1);
        }
        const firingFlh = this.flh.clone();
        if (usesNpatchAlternateBurstFlh(engine.rules?.npatchEdition, gameObject, this.rules)) {
            const offset = gameObject.art.getNpatchAlternateBurstFlh?.(emittedBurstIndex) ?? new FlhCoords();
            firingFlh.forward += offset.forward;
            firingFlh.lateral += offset.lateral;
            firingFlh.vertical += offset.vertical;
            // The authored table contains signed lateral offsets already.
        }
        else {
            firingFlh.lateral *= this.lateralMuzzleMult;
        }
        const gameObjectPosition = gameObject.position.getMapPosition();
        if (!engine.map.isWithinHardBounds(gameObjectPosition)) {
            if (spawnedProjectile) {
                spawnedProjectile.owner.removeOwnedObject(spawnedProjectile);
                spawnedProjectile.dispose();
            }
            return;
        }
        projectile.position.moveToLeptons(gameObjectPosition);
        projectile.position.tileElevation = gameObject.position.tileElevation;
        let muzzleOffset = new Vector2(firingFlh.lateral, firingFlh.forward);
        const muzzleFacing = this.getMuzzleFacing() + this.distributedFireAngle;
        muzzleOffset = geometry.rotateVec2(muzzleOffset, muzzleFacing);
        let turretOffset = new Vector2(0, gameObject.art.turretOffset);
        turretOffset = geometry.rotateVec2(turretOffset, gameObject.direction);
        muzzleOffset.add(turretOffset);
        if (gameObject.rules.radialFireSegments && gameObject.rules.distributedFire) {
            const segmentAngle = Math.floor(180 / gameObject.rules.radialFireSegments);
            this.distributedFireAngle =
                ((this.distributedFireAngle + segmentAngle + 90) % 180) - 90;
        }
        projectile.direction = muzzleFacing;
        if (gameObject.isBuilding() && gameObject.rules.turretAnim) {
            const turretAnimOffset = Coords.screenDistanceToWorld(gameObject.rules.turretAnimX, gameObject.rules.turretAnimY);
            const foundationOffset = gameObject.getFoundationCenterOffset();
            projectile.position.moveByLeptons(-foundationOffset.x + turretAnimOffset.x, -foundationOffset.y + turretAnimOffset.y);
        }
        const position3D = new Vector3(muzzleOffset.x, firingFlh.vertical, -muzzleOffset.y);
        const worldPosition = position3D.clone().add(projectile.position.worldPosition);
        if (engine.map.isWithinHardBounds(worldPosition)) {
            projectile.position.moveByLeptons3(position3D);
        }
        if (projectile.tileElevation < 0) {
            projectile.position.tileElevation = 0;
        }
        // Charge only on an emitted shot, not aim, preparation, a rejected
        // target or a cancelled burst. An authored free shot leaves the
        // magazine setter (and therefore its reload countdown) untouched.
        if (authoredCost !== undefined && authoredCost > 0 && gameObject.ammoTrait &&
            gameObject.ammoTrait.ammo >= authoredCost) gameObject.ammoTrait.ammo -= authoredCost;
        if (projectile.isAircraft()) {
            engine.unlimboObject(projectile, projectile.position.tile);
        }
        else {
            engine.spawnObject(projectile, projectile.position.tile);
        }
        if (this.rules.revealOnFire && target.obj?.isTechno()) {
            const playerShroud = engine.mapShroudTrait.getPlayerShroud(target.obj.owner);
            if (playerShroud?.isShrouded(gameObject.tile, gameObject.tileElevation)) {
                playerShroud.revealTemporarily(gameObject);
            }
        }
        if (this.rules.decloakToFire) {
            gameObject.cloakableTrait?.uncloak(engine);
        }
        // Only a genuinely emitted ordinary final shot; cancellation and
        // resetBursts/resetCooldown callers do not consume a Phobos RNG draw.
        if(this.burstsLeft===0&&engine.rules?.phobosEdition==="0.4.0.2"&&engine.rules.npatchEdition==="none") this.cooldownTicks+=ordinaryPhobosRearmDelay(gameObject,target.obj,this,engine,this.isOwnAuthoredOrdinarySlot(),this.cooldownTicks);
        engine.events.dispatch(new WeaponFireEvent(this, gameObject));
        if (gameObject.isAircraft()) {
            (gameObject as any).transportTrait?.dropPassengersForWeaponFire?.(gameObject, engine);
        }
    }
    getMuzzleFacing(): number {
        const gameObject = this.gameObject;
        if (!gameObject.isInfantry() &&
            !gameObject.isAircraft() &&
            (gameObject.isBuilding() || gameObject.isVehicle()) &&
            gameObject.turretTrait) {
            return gameObject.turretTrait.facing;
        }
        return gameObject.direction;
    }
}
