import {isNpatchDescendingInfantry,isPositiveNpatchShrapnelBodyDamage,qualifiesNpatchOrdinaryShrapnelImpact} from "@/extensions/npatch/ShrapnelParadropDamage";
import type {WarheadRules as ParsedWarheadRules} from "@/game/rules/WarheadRules";
import { isYrOrdinaryAreaArmorProjectile, YR_ORDINARY_AREA_ARMOR_POLICY } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import type { GarrisonFiringAttribution } from "@/extensions/npatch/GarrisonFireAttribution";
import { planNpatchImpactAirburst, npatchImpactAirburstCells } from "@/extensions/npatch/ImpactAirburst";
import { GameObject } from './GameObject';
import { ObjectType } from '@/engine/type/ObjectType';
import { Weapon } from '@/game/Weapon';
import { WeaponType } from '@/game/WeaponType';
import { FacingUtil } from './unit/FacingUtil';
import { Coords } from '@/game/Coords';
import { ZoneType } from './unit/ZoneType';
import { TileOccupation, LayerType } from '@/game/map/TileOccupation';
import { RadialTileFinder } from '@/game/map/tileFinder/RadialTileFinder';
import { RangeHelper } from './unit/RangeHelper';
import { TargetUtil } from './unit/TargetUtil';
import * as geometry from '@/game/math/geometry';
import { RandomTileFinder } from '@/game/map/tileFinder/RandomTileFinder';
import { clamp, lerp, fnv32aStrings } from "@/util/math";
import { TriggerAnimEvent } from '@/game/event/TriggerAnimEvent';
import { AresIvanBombAttachEvent } from '@/game/event/AresIvanBombAttachEvent';
import { MovementZone } from '@/game/type/MovementZone';
import { StanceType } from './infantry/StanceType';
import { MovePositionHelper } from './unit/MovePositionHelper';
import { VeteranLevel } from './unit/VeteranLevel';
import {
    advanceAresWave,
    createAresWaveState,
    resolveAresWaveKind,
    type AresWaveState,
    type AresWaveKind,
} from '@/extensions/ares/AresWaveLifecycle';
import { ScatterTask } from './task/ScatterTask';
import { Warhead } from '@/game/Warhead';
import { ObjectRules } from '@/game/rules/ObjectRules';
import { CollisionHelper } from './unit/CollisionHelper';
import { CollisionType } from './unit/CollisionType';
import { Vector2 } from '@/game/math/Vector2';
import { Vector3 } from '@/game/math/Vector3';
import { Box2 } from '@/game/math/Box2';
import {
    chooseAresSplitTargetIndex,
    getAresAirburstCellOffsets,
    hasAresProjectileSplitBehavior,
    sortAresSplitCandidates,
    shouldRetargetAresSplit,
    resolveAresRangedTravel,
    traceAresWaveCells,
} from '@/extensions/ares/AresProjectileExtensions';
import {
    applyAresFirestormWallDamage,
    isAresActiveFirestormWall,
} from '@/extensions/ares/AresFirestorm';
import {
    canAffectAresWarheadTarget,
    resolveAresPreImpactDurationTicks,
} from '@/extensions/ares/AresWarheadEffects';
import {
    getAresUrbanCombatPassThroughChance,
    resolveAresUrbanCombatHit,
} from '@/extensions/ares/AresUrbanCombatRuntime';
import { resolveAresIvanBombRules } from '@/extensions/ares/AresIvanBombs';
import { isAresImmuneToBerserk } from '@/extensions/ares/AresTechnoUnitRules';
import { composePrismProjectileDamage } from '@/extensions/ares/AresPrismForwarding';
export enum ProjectileState {
    Travel = 0,
    Impact = 1,
    Detonation = 2
}
export class Projectile extends GameObject {
    private _fromObject?: any;
    public npatchGarrisonFiring?: GarrisonFiringAttribution;
    private tileOccupation: TileOccupation;
    private state: ProjectileState;
    private detonationTimer: number;
    private preImpactPending: boolean = false;
    private preImpactCollisionType: CollisionType = CollisionType.None;
    private preImpactAnimName?: string;
    /** Antares `PreImpactAnim.Moves`: the projectile keeps moving. */
    private preImpactMoves: boolean = false;
    /** Game tick the projectile spawned; used for wave expansion rendering. */
    public spawnTick?: number;
    /** Simulation-age clock for deterministic Ares projectile presentation. */
    public ageTicks = 0;
    private collisionType: CollisionType;
    private direction: number;
    private zone: ZoneType;
    private isShrapnel: boolean;
    private isNuke: boolean;
    private baseDamageMultiplier: number;
    public baseDamageBonus: number;
    public prismBeamThicknessOffset: number;
    private veteranDamageMult: number;
    private snapToTarget: boolean;
    private targetLockLost: boolean;
    private limboTravelTicks: number;
    private homingTravelDistance: number;
    /** Total physical travel distance used by Ares Ranged=yes fuel limits. */
    private travelDistance: number;
    private homingTravelTicks: number;
    private velocity: Vector3;
    private ambientDamageVisitedObjects: Set<any>;
    private waveImpactCell?: { rx: number; ry: number };
    /** The native Ares wave lifecycle state, when this projectile is a wave. */
    private waveState?: AresWaveState;
    private collisionHelper: CollisionHelper;
    private initialSelfPosition?: Vector3;
    private target: any;
    private fromWeapon: any;
    private fromPlayer: any;
    private maxSpeed?: number;
    private initialTileDistToTarget?: number;
    private homingMoveDir?: Vector3;
    private aimPoint?: Vector3;
    private overshootTiles?: number;
    private lastTargetLockPosition?: Vector3;
    private speed?: number;
    private impactAnim?: string;
    get fromObject() {
        return this._fromObject;
    }
    set fromObject(value: any) {
        this._fromObject = value;
        if (value && value.veteranTrait && !value.isDestroyed) {
            this.veteranDamageMult = value.veteranTrait.getVeteranDamageMultiplier();
        }
    }
    get rot(): number {
        return this.fromWeapon.rules.isSonic
            ? ObjectRules.iniRotToDegsPerTick(this.iniRot)
            : this.rules.rot;
    }
    get iniRot(): number {
        return this.fromWeapon.rules.isSonic ? 10 : this.rules.iniRot;
    }
    static factory(name: string, rules: any, art: any, tileOccupation: TileOccupation): Projectile {
        return new this(name, rules, art, tileOccupation);
    }
    constructor(name: string, rules: any, art: any, tileOccupation: TileOccupation) {
        super(ObjectType.Projectile, name, rules, art);
        this.tileOccupation = tileOccupation;
        this.state = ProjectileState.Travel;
        this.detonationTimer = 0;
        this.collisionType = CollisionType.None;
        this.direction = 0;
        this.zone = ZoneType.Air;
        this.isShrapnel = false;
        this.isNuke = false;
        this.baseDamageMultiplier = 1;
        this.baseDamageBonus = 0;
        this.prismBeamThicknessOffset = 0;
        this.veteranDamageMult = 1;
        this.snapToTarget = false;
        this.targetLockLost = false;
        this.limboTravelTicks = 0;
        this.homingTravelDistance = 0;
        this.travelDistance = 0;
        this.homingTravelTicks = 0;
        this.velocity = new Vector3();
        this.ambientDamageVisitedObjects = new Set();
        this.collisionHelper = new CollisionHelper(tileOccupation);
    }
    onSpawn(game: any): void {
        super.onSpawn(game);
        this.ambientDamageVisitedObjects.clear();
        this.waveImpactCell = undefined;
        this.initialSelfPosition = this.position.worldPosition.clone();
        if (!this.target.obj ||
            this.fromWeapon.type === WeaponType.DeathWeapon ||
            this.fromWeapon.rules.limboLaunch ||
            (!this.isHoming() && this.fromWeapon.speed === Number.POSITIVE_INFINITY) ||
            this.rules.inaccurate ||
            this.rules.arcing ||
            this.rules.flakScatter ||
            this.isPrismSupportBeam(game)) {
        }
        else {
            let damage = this.computeBaseDamage(game);
            if (damage > 0) {
                damage = this.fromWeapon.warhead.computeDamage(damage, this.target.obj, game);
                this.target.obj.healthTrait?.projectDamage(damage);
            }
        }
        game.afterTick(() => {
            const rangeHelper = new RangeHelper(this.tileOccupation);
            const tileDistance = rangeHelper.distance2(this.target.getWorldCoords(), this as any) / Coords.LEPTONS_PER_TILE;
            this.initialTileDistToTarget = tileDistance;
            this.maxSpeed = this.computeMaxSpeed(this.fromWeapon.speed, tileDistance, game.rules.audioVisual.gravity);
        });
        if (this.isHoming()) {
            if (this.iniRot === 1) {
                this.homingMoveDir = this.target
                    .getWorldCoords()
                    .clone()
                    .sub(this.position.worldPosition);
            }
            if (this.fromObject?.isAircraft() &&
                this.rules.isAntiGround &&
                !this.rules.isAntiAir) {
                const targetObj = this.target.obj;
                if (targetObj?.isVehicle() &&
                    !targetObj.isDestroyed &&
                    targetObj.veteranLevel === VeteranLevel.Elite &&
                    !targetObj.unitOrderTrait.hasTasks()) {
                    targetObj.unitOrderTrait.addTask(new ScatterTask(game as any, undefined as any, undefined as any));
                }
            }
        }
        else if (this.rules.vertical) {
            const pos = this.position.clone();
            pos.tileElevation = this.fromWeapon.warhead.rules.nukeMaker
                ? Coords.worldToTileHeight(this.fromWeapon.projectileRules.detonationAltitude)
                : 0;
            this.aimPoint = pos.worldPosition.clone();
        }
        else {
            const initialTargetPos = this.target.getWorldCoords().clone();
            game.afterTick(() => {
                const targetMovement = this.target.getWorldCoords().clone().sub(initialTargetPos);
                const targetMoved = targetMovement.length() > Coords.LEPTONS_PER_TILE;
                let aimPoint = targetMoved
                    ? initialTargetPos
                    : this.target.obj?.isUnit() &&
                        this.target.obj.moveTrait.velocity.length() &&
                        isFinite(this.maxSpeed!)
                        ? this.computeAimPointVersusMovingTarget(this.target.obj, this.maxSpeed!, this.position.worldPosition, game.map)
                        : this.target.getWorldCoords().clone();
                this.aimPoint = aimPoint;
                this.snapToTarget = !targetMoved &&
                    isFinite(this.maxSpeed!) &&
                    !this.fromWeapon.warhead.rules.sonic;
                const hasFlakInvisoScatter = this.rules.flakScatter &&
                    this.rules.inviso &&
                    (!this.rules.ranged || this.rules.inaccurate);
                if (this.rules.inaccurate || hasFlakInvisoScatter) {
                    this.adjustAimForBallisticScatter(game, aimPoint);
                    if (this.rules.inaccurate || !this.rules.ranged) {
                        this.snapToTarget = false;
                    }
                }
                if (!targetMoved && this.rules.arcing) {
                    if (this.rules.inaccurate) {
                        this.overshootTiles = this.calculateInaccurateBallisticOvershoot(game);
                        this.snapToTarget = false;
                    }
                    else if (this.target.obj?.isVehicle() &&
                        this.target.obj.moveTrait.isMoving()) {
                        this.overshootTiles = this.calculateBallisticOvershootVsMoving(game, this.target.obj);
                        if (this.overshootTiles) {
                            this.snapToTarget = false;
                        }
                    }
                }
                const toTarget = aimPoint.clone().sub(this.position.worldPosition);
                if (toTarget.length() < this.fromWeapon.speed) {
                    this.update(game);
                }
            });
        }
    }
    private adjustAimForBallisticScatter(game: any, aimPoint: Vector3): void {
        // NPatch Extended #169 F11: a positive projectile ScatterRadius
        // replaces the general BallisticScatter for an authored inaccurate
        // flak projectile. Use the identical existing scatter/RNG path;
        // other editions and independently authored Ares min/max keys keep
        // their existing behavior.
        const local = this.rules.npatchScatterRadius;
        const ballisticScatter = game.rules.npatchEdition === "extended-169" &&
            this.rules.inaccurate && this.rules.flakScatter && Number.isFinite(local) && local > 0
            ? local : Number(game.rules.combatDamage.ballisticScatter) || 0;
        const targetPoint = aimPoint.clone();
        if (this.rules.inaccurate && !this.rules.arcing) {
            this.applyBallisticScatter(game, aimPoint, targetPoint, 0, ballisticScatter, false);
        }
        else if (this.rules.inaccurate && this.rules.arcing) {
            const defaultMin = !this.rules.flakScatter || this.rules.inviso
                ? ballisticScatter / 2
                : 0;
            this.applyBallisticScatter(
                game,
                aimPoint,
                targetPoint,
                this.rules.ballisticScatterMin ?? defaultMin,
                this.rules.ballisticScatterMax ?? ballisticScatter,
                this.rules.flakScatter && !this.rules.inviso,
            );
        }
        if (this.rules.flakScatter && this.rules.inviso) {
            this.applyBallisticScatter(game, aimPoint, targetPoint, 0, ballisticScatter * 2, true);
        }
    }
    private applyBallisticScatter(
        game: any,
        aimPoint: Vector3,
        targetPoint: Vector3,
        minimum: number,
        maximum: number,
        scaleByRange: boolean,
    ): void {
        const min = Number.isFinite(minimum) ? minimum : 0;
        const max = Number.isFinite(maximum) ? maximum : min;
        const lower = Math.min(min, max);
        const upper = Math.max(min, max);
        const random = Math.max(0, Math.min(1, game.generateRandom()));
        let scatterDistance = (lower + (upper - lower) * random) * Coords.LEPTONS_PER_TILE;
        if (scaleByRange) {
            const weaponRange = this.fromWeapon?.range;
            if (weaponRange === 0 || weaponRange === Number.POSITIVE_INFINITY) {
                scatterDistance = 0;
            }
            else if (Number.isFinite(weaponRange) && weaponRange > 0) {
                const distanceToTarget = targetPoint.clone().sub(this.initialSelfPosition!).length();
                scatterDistance *= distanceToTarget / (weaponRange * Coords.LEPTONS_PER_TILE);
            }
        }
        const scatterVec = geometry.rotateVec2(
            new Vector2(Math.max(0, scatterDistance), 0),
            game.generateRandomInt(0, 360),
        );
        const scatterTile = Coords.vecWorldToGround(targetPoint)
            .add(scatterVec)
            .multiplyScalar(1 / Coords.LEPTONS_PER_TILE)
            .floor();
        if (game.map.tiles.getByMapCoords(scatterTile.x, scatterTile.y)) {
            aimPoint.add(new Vector3(scatterVec.x, 0, scatterVec.y));
        }
    }
    private calculateBallisticOvershootVsMoving(game: any, target: any): number {
        const toTarget = this.target
            .getWorldCoords()
            .clone()
            .sub(this.initialSelfPosition!);
        const toTargetGround = Coords.vecWorldToGround(toTarget);
        const velocityGround = Coords.vecWorldToGround(target.moveTrait.velocity);
        const angle = geometry.angleDegBetweenVec2(toTargetGround, velocityGround);
        const angleFactor = (angle > 90 ? 180 - angle : angle) / 90;
        const distance = toTarget.length() / Coords.LEPTONS_PER_TILE;
        const overshootChance = (angleFactor * distance) / 5;
        return game.generateRandom() <= overshootChance ? 2 * Math.min(1, distance / 5) : 0;
    }
    private calculateInaccurateBallisticOvershoot(game: any): number {
        return game.generateRandom() <= 0.5 ? 2 : 0;
    }
    /**
     * Advance the wave's own lifecycle.
     *
     * A wave is not a projectile in the retail engine: it is its own object
     * with an energy counter. A laser wave loses six points a frame and is
     * finished below 32; every other wave loses one point a frame and is
     * finished when it runs out. Returns true when the wave is done.
     */
    /**
     * The wave's state, for the save and the lockstep fingerprint.
     *
     * The wave's remaining energy and its age are part of the projectile's
     * state, so a save taken mid-wave restores the wave where it was and
     * the fingerprint records the difference.
     */
    /**
     * The projectile's contribution to the lockstep fingerprint.
     *
     * The Ares wave's remaining energy and its age decide how the wave
     * behaves, so they are part of the canonical state: two peers that
     * disagree about them are not in the same game.
     */
    getHash(): number {
        const objectHash = super.getHash();
        const attribution = this.npatchGarrisonFiring;
        const base = attribution ? fnv32aStrings([objectHash, "npatch-garrison-shot", attribution.occupant.id,
            attribution.owner.playerListIndex]) : objectHash;
        if (!this.waveState) {
            return base;
        }
        return fnv32aStrings([
            base,
            this.waveState.kind,
            this.waveState.energy,
            this.waveState.ageFrames,
            this.waveState.travelling ? 1 : 0,
            this.waveState.finished ? 1 : 0,
        ]);
    }

    captureAresWaveState(): AresWaveState | undefined {
        return this.waveState ? { ...this.waveState } : undefined;
    }

    /**
     * Restore the wave's state from a save.
     *
     * A wave that had not begun keeps its default, so a projectile that
     * never fired one is left alone.
     */
    restoreAresWaveState(state: unknown): boolean {
        if (!state || typeof state !== "object") {
            return false;
        }
        const value = state as Partial<AresWaveState>;
        if (typeof value.kind !== "string" ||
            !Number.isFinite(value.energy) ||
            !Number.isSafeInteger(value.ageFrames) ||
            typeof value.travelling !== "boolean" ||
            typeof value.finished !== "boolean") {
            return false;
        }
        this.waveState = {
            kind: value.kind as AresWaveKind,
            energy: value.energy as number,
            ageFrames: value.ageFrames as number,
            travelling: value.travelling,
            finished: value.finished,
        };
        return true;
    }

    private advanceWaveLifecycle(): boolean {
        if (!this.isWaveWeapon()) {
            return false;
        }
        if (!this.waveState) {
            this.waveState = createAresWaveState(resolveAresWaveKind(this.fromWeapon.rules));
        }
        this.waveState = advanceAresWave(this.waveState);
        return this.waveState.finished;
    }
    update(game: any): void {
        if (this.maxSpeed === undefined)
            return;
        super.update(game);
        this.ageTicks++;
        // A wave runs on its own energy counter and finishes when that
        // counter runs out, rather than when it reaches its target.
        if (this.advanceWaveLifecycle()) {
            game.unspawnObject(this);
            return;
        }
        this.waveImpactCell = undefined;
        if (this.state === ProjectileState.Impact) {
            if (this.detonationTimer > 0) {
                this.detonationTimer--;
            }
            // Antares `PreImpactAnim.Moves`: the projectile keeps travelling
            // towards its target while the pre-impact animation plays.
            if (this.detonationTimer > 0 && this.preImpactMoves) {
                this.moveTowardsTargetDuringPreImpact(game);
            }
            if (this.detonationTimer <= 0) {
                if (this.preImpactPending) {
                    this.completeDetonation(game, this.preImpactCollisionType);
                }
                else {
                    this.completeDetonation(game, this.collisionType);
                }
            }
            return;
        }
        const oldVelocity = this.velocity.clone();
        const oldPosition = this.position.clone();
        this.velocity.set(0, 0, 0);
        if (this.fromWeapon.rules.limboLaunch) {
            if (!this.fromObject) {
                throw new Error("Limbo launch projectile must be fired from a unit");
            }
            if (this.fromObject.isDestroyed) {
                game.destroyObject(this);
                return;
            }
        }
        const currentSpeed = this.updateSpeed(this.maxSpeed);
        this.speed = currentSpeed;
        let targetPos = this.target.getWorldCoords();
        if (this.lastTargetLockPosition &&
            (this.targetLockLost ||
                targetPos.clone().sub(this.lastTargetLockPosition).length() >= Coords.LEPTONS_PER_TILE)) {
            targetPos = this.lastTargetLockPosition;
            this.targetLockLost = true;
        }
        else {
            this.lastTargetLockPosition = targetPos.clone();
        }
        if (this.isHoming()) {
            if (this.target.obj?.isUnit() &&
                (this.target.obj.isDestroyed ||
                    this.target.obj.isCrashing ||
                    !this.target.obj.isSpawned) &&
                (this.fromWeapon.rules.limboLaunch ||
                    this.homingTravelDistance >= 2 * Coords.LEPTONS_PER_TILE)) {
                this.detonate(game);
                return;
            }
            if (!this.homingMoveDir) {
                const facingCoords = FacingUtil.toMapCoords(this.direction);
                this.homingMoveDir = new Vector3(facingCoords.x, 0, facingCoords.y);
                if (this.fromObject?.isAircraft()) {
                    this.homingMoveDir.y = -9999999;
                    this.homingMoveDir.normalize();
                }
            }
            if (this.fromWeapon.rules.limboLaunch) {
                if (!this.targetLockLost) {
                    if (this.limboTravelTicks > 10) {
                        this.position.moveToLeptons(this.target.obj.position.getMapPosition());
                        this.position.tileElevation = this.target.obj.position.tileElevation;
                        this.detonate(game);
                        return;
                    }
                    this.limboTravelTicks++;
                }
            }
            else if (!this.isInHomingRange(targetPos, game)) {
                this.detonate(game);
                return;
            }
            const rangeHelper = new RangeHelper(this.tileOccupation);
            const tileDistance = Math.floor(rangeHelper.distance2(targetPos, this as any) / Coords.LEPTONS_PER_TILE);
            const shouldTurn = tileDistance > 2 && this.iniRot > 1;
            const toTarget = targetPos.clone().sub(this.position.worldPosition);
            let verticalAdjustment = 0;
            if (this.homingTravelTicks >= this.rules.courseLockDuration) {
                if (shouldTurn) {
                    geometry.rotateVec3Towards(this.homingMoveDir, new Vector3(toTarget.x, this.homingMoveDir.y, toTarget.z), this.rot);
                    if (!this.rules.level) {
                        const targetElevation = clamp(Math.floor(this.initialTileDistToTarget!) - 1, 0, 2) + clamp(tileDistance - 2, 0, 3);
                        const bridgeElevation = this.tileOccupation.getBridgeOnTile(this.tile)?.tileElevation ?? 0;
                        const elevationDiff = targetElevation - (this.position.tileElevation - bridgeElevation);
                        if (elevationDiff) {
                            const maxElevationChange = 0.25 + (6 / this.iniRot) * 0.1;
                            verticalAdjustment = Coords.tileHeightToWorld(Math.sign(elevationDiff) * Math.min(Math.abs(elevationDiff), maxElevationChange));
                        }
                    }
                }
                else {
                    geometry.rotateVec3Towards(this.homingMoveDir, toTarget, this.rot);
                }
            }
            this.direction = FacingUtil.fromMapCoords(new Vector2(this.homingMoveDir.x, this.homingMoveDir.z));
            const distanceToTarget = toTarget.length();
            const rangedTravel = this.resolveRangedTravel(Math.min(distanceToTarget, currentSpeed));
            const moveDistance = rangedTravel.distance;
            this.homingTravelDistance += moveDistance;
            this.homingTravelTicks++;
            let shouldDetonate = rangedTravel.exhausted;
            let collisionType = CollisionType.None;
            let collisionTarget: any;
            if (moveDistance >= 1) {
                const moveVector = this.homingMoveDir.clone().setLength(moveDistance);
                if (verticalAdjustment) {
                    moveVector.y += verticalAdjustment;
                }
                if (moveDistance === currentSpeed) {
                    this.velocity.copy(moveVector);
                }
                const newPos = moveVector.clone().add(this.position.worldPosition);
                if (game.map.mapBounds.isWithinHardBounds(newPos)) {
                    this.position.moveByLeptons3(moveVector);
                }
                else {
                    shouldDetonate = true;
                }
                const collision = this.checkObstacles(oldPosition, game);
                collisionType = collision.type;
                collisionTarget = collision.target;
                if (collisionType || moveDistance < currentSpeed) {
                    shouldDetonate = true;
                }
            }
            else {
                // A Ranged projectile can consume its final fraction of fuel
                // before reaching the target. Do not snap that final sub-lepton
                // step to the target; detonate at the exact exhausted position.
                const finalStep = rangedTravel.exhausted && moveDistance < distanceToTarget
                    ? this.homingMoveDir.clone().setLength(moveDistance)
                    : toTarget;
                if (moveDistance > 0) {
                    this.position.moveByLeptons3(finalStep);
                }
                shouldDetonate = true;
            }
            if (shouldDetonate) {
                if (collisionTarget && collisionType === CollisionType.Wall) {
                    const wallPos = collisionTarget.position.worldPosition;
                    this.position.moveByLeptons3(wallPos.clone().sub(this.position.worldPosition));
                }
                this.collisionType = collisionType;
                this.detonate(game, collisionType);
            }
        }
        else {
            const toAimPoint = this.aimPoint!
                .clone()
                .sub(this.position.worldPosition);
            if (!this.rules.vertical) {
                this.direction = FacingUtil.fromMapCoords(new Vector2(toAimPoint.x, toAimPoint.z));
            }
            if (this.rules.arcing) {
                toAimPoint.y = 0;
            }
            const rangedTravel = this.resolveRangedTravel(Math.min(toAimPoint.length(), currentSpeed));
            const moveDistance = rangedTravel.distance;
            toAimPoint.setLength(moveDistance);
            if (this.rules.arcing) {
                const currentOffset = Coords.vecWorldToGround(this.position.worldPosition
                    .clone()
                    .sub(this.initialSelfPosition!)
                    .add(toAimPoint));
                const totalOffset = this.aimPoint!
                    .clone()
                    .sub(this.initialSelfPosition!);
                const currentDistance = currentOffset.length();
                const totalDistance = Coords.vecWorldToGround(totalOffset).length();
                const targetHeight = totalOffset.y;
                const gravity = game.rules.audioVisual.gravity;
                toAimPoint.y =
                    (((targetHeight / totalDistance) * currentSpeed + ((gravity / 2) * totalDistance) / currentSpeed) * currentDistance) / currentSpeed -
                        (gravity * (currentDistance / currentSpeed) * (currentDistance / currentSpeed)) / 2 +
                        this.initialSelfPosition!.y -
                        this.position.worldPosition.y;
            }
            let shouldDetonate = rangedTravel.exhausted;
            const newPos = toAimPoint.clone().add(this.position.worldPosition);
            if (game.map.isWithinHardBounds(newPos)) {
                this.position.moveByLeptons3(toAimPoint);
            }
            else {
                shouldDetonate = true;
            }
            let collisionType = CollisionType.None;
            let collisionTarget: any;
            if (moveDistance >= 1) {
                if (moveDistance !== currentSpeed && !this.overshootTiles) {
                }
                else {
                    this.velocity.copy(toAimPoint);
                }
                const collision = this.checkObstacles(oldPosition, game);
                collisionType = collision.type;
                collisionTarget = collision.target;
                if (collisionType || moveDistance < currentSpeed) {
                    shouldDetonate = true;
                }
            }
            else {
                shouldDetonate = true;
            }
            if (shouldDetonate) {
                if (collisionType) {
                    if (collisionTarget && collisionType === CollisionType.Wall) {
                        const wallPos = collisionTarget.isBuilding()
                            ? Coords.tile3dToWorld(collisionTarget.tile.rx + 0.5, collisionTarget.tile.ry + 0.5, collisionTarget.tile.z)
                            : collisionTarget.position.worldPosition;
                        this.position.moveByLeptons3(wallPos.clone().sub(this.position.worldPosition));
                    }
                }
                else if (!rangedTravel.exhausted && this.overshootTiles) {
                    const overshootVec = Coords.vecWorldToGround(oldVelocity).setLength(this.overshootTiles * Coords.LEPTONS_PER_TILE);
                    geometry.rotateVec2(overshootVec, game.generateRandomInt(-45, 45));
                    const overshootPos = Coords.vecGroundToWorld(overshootVec).add(this.position.worldPosition);
                    if (!game.map.isWithinHardBounds(overshootPos)) {
                        game.unspawnObject(this);
                        return;
                    }
                    this.position.moveByLeptons(overshootVec.x, overshootVec.y);
                }
                else if (!rangedTravel.exhausted && this.snapToTarget && !this.targetLockLost) {
                    if (!game.map.isWithinHardBounds(targetPos)) {
                        game.unspawnObject(this);
                        return;
                    }
                    this.position.moveByLeptons3(targetPos.clone().sub(this.position.worldPosition));
                }
                this.collisionType = collisionType;
                this.detonate(game, collisionType);
            }
        }
        this.processWaveAmbientDamage(game, oldPosition.worldPosition, this.position.worldPosition);
    }
    /**
     * Apply the wave's ambient damage.
     *
     * The wave's damage is traced along the path the wave travelled and
     * applied once to every object it passes. The cells are ordered
     * deterministically, so two lockstep clients apply the same damage in
     * the same order.
     */
    private processWaveAmbientDamage(game: any, start: any, end: any): void {
        const weaponRules = this.fromWeapon?.rules;
        const ambientDamage = weaponRules?.ambientDamage;
        if (!this.isWaveWeapon() || typeof ambientDamage !== "number" || !Number.isFinite(ambientDamage) || ambientDamage === 0) {
            return;
        }
        const cells = traceAresWaveCells(start, end, Coords.LEPTONS_PER_TILE);
        this.ambientDamageVisitedObjects ??= new Set();
        const warhead = this.fromWeapon.warhead;
        const sourcePlayer = this.fromPlayer;
        for (const cell of cells) {
            if (this.waveImpactCell?.rx === cell.x && this.waveImpactCell.ry === cell.y) {
                continue;
            }
            const tile = game.map.tiles.getByMapCoords(cell.x, cell.y);
            if (!tile) {
                continue;
            }
            const tileZone = game.map.getTileZone(tile);
            const objects = (typeof game.map.getObjectsOnTile === "function"
                ? game.map.getObjectsOnTile(tile)
                : game.map.getGroundObjectsOnTile(tile)) ?? [];
            const orderedObjects = objects
                .map((object: any, index: number) => ({ object, index }))
                .sort((first: any, second: any) => {
                    const firstId = Number(first.object?.id);
                    const secondId = Number(second.object?.id);
                    const firstHasId = Number.isSafeInteger(firstId);
                    const secondHasId = Number.isSafeInteger(secondId);
                    if (firstHasId && secondHasId && firstId !== secondId) return firstId - secondId;
                    if (firstHasId !== secondHasId) return firstHasId ? -1 : 1;
                    const firstName = String(first.object?.name ?? "");
                    const secondName = String(second.object?.name ?? "");
                    return firstName.localeCompare(secondName) || first.index - second.index;
                })
                .map((entry: any) => entry.object);
            for (const object of orderedObjects) {
                if (this.ambientDamageVisitedObjects.has(object) || object === this.fromObject) {
                    continue;
                }
                if (!this.canApplyWaveAmbientDamage(object, tile, tileZone, warhead, game)) {
                    continue;
                }
                this.ambientDamageVisitedObjects.add(object);
                let damage = ambientDamage * this.veteranDamageMult * this.baseDamageMultiplier;
                damage = warhead.computeDamage(damage, object, game);
                if (!damage && !(warhead.rules?.allowZeroDamage ?? false)) {
                    continue;
                }
                warhead.inflictDamage(damage, object, {
                    player: sourcePlayer,
                    weapon: this.fromWeapon,
                    obj: this.fromObject,
                }, game, object !== this.target?.obj);
            }
        }
    }
    private canApplyWaveAmbientDamage(
        object: any,
        tile: any,
        tileZone: any,
        warhead: any,
        game: any,
    ): boolean {
        if (object?.isDestroyed === true || object?.isCrashing === true || object?.isDisposed === true || object?.isSpawned === false) {
            return false;
        }
        if (this.fromObject && object?.isTechno?.() && object.rules?.typeImmune &&
            object.owner === this.fromPlayer && object.name === this.fromObject.name) {
            return false;
        }
        if (object?.isAircraft?.() && object.rules?.spawned) {
            return false;
        }
        if (typeof warhead.canDamage !== "function" || !warhead.canDamage(object, tile, tileZone)) {
            return false;
        }
        const sourcePlayer = this.fromPlayer;
        if (sourcePlayer && typeof warhead.canAffectTarget === "function" &&
            !warhead.canAffectTarget(object, sourcePlayer, game)) {
            return false;
        }
        if (!sourcePlayer) {
            return true;
        }
        const rules = warhead.rules ?? {};
        const isOwner = object?.owner === sourcePlayer;
        const isFriendly = isOwner || game.alliances?.areAllied?.(object.owner, sourcePlayer) === true;
        if (isOwner) {
            return rules.affectsOwner ?? rules.affectsAllies ?? true;
        }
        if (isFriendly) {
            return rules.affectsAllies ?? true;
        }
        return rules.affectsEnemies ?? true;
    }
    private isWaveWeapon(): boolean {
        // A projectile can exist without the rules of the weapon that fired
        // it, for instance when it is spawned rather than fired, so the
        // absence of the rules is not a fault.
        const weaponRules = this.fromWeapon?.rules;
        if (!weaponRules) {
            return false;
        }
        return weaponRules.isSonic ||
            weaponRules.isMagBeam ||
            weaponRules.aresWeaponVisuals?.waveIsLaser ||
            weaponRules.aresWeaponVisuals?.waveIsBigLaser;
    }
    private isHoming(): boolean {
        return !!this.rot && !this.rules.arcing;
    }
    private isInHomingRange(targetPos: Vector3, game: any): boolean {
        let inRange = true;
        const targetObj = this.target.obj;
        if (targetObj?.isUnit() && this.fromObject) {
            const rangeHelper = new RangeHelper(this.tileOccupation);
            const weaponRange = rangeHelper.computeWeaponRangeVsTarget(this.fromObject, targetObj, this.fromWeapon, game.rules).range;
            if (this.fromWeapon.rules.limboLaunch) {
                inRange = rangeHelper.isInRange3(this.initialSelfPosition!, targetPos, 0, weaponRange + 0.5);
            }
            else {
                const targetSpeed = targetObj.moveTrait.velocity.length();
                if (targetSpeed) {
                    if (this.fromObject.rules.movementZone === MovementZone.Fly) {
                        if (this.speed! / targetSpeed > 5) {
                            inRange = rangeHelper.isInRange2(this.initialSelfPosition!, this.position.worldPosition, 0, weaponRange);
                        }
                    }
                    else if (isFinite(this.fromWeapon.speed) &&
                        this.fromWeapon.speed / targetObj.rules.speed > 3.5) {
                        inRange = rangeHelper.isInRange3(this.initialSelfPosition!, this.position.worldPosition, 0, weaponRange);
                    }
                }
            }
        }
        return inRange;
    }
    private resolveRangedTravel(requestedDistance: number) {
        const decision = resolveAresRangedTravel(
            requestedDistance,
            this.travelDistance,
            !!this.rules.ranged,
            (this.fromWeapon?.rules?.projectileRange ?? 390) * Coords.LEPTONS_PER_TILE,
        );
        this.travelDistance = decision.travelDistance;
        return decision;
    }
    private updateSpeed(maxSpeed: number): number {
        let speed: number;
        if (this.isHoming() || this.rules.vertical) {
            if (this.speed === undefined) {
                speed = Math.min(maxSpeed, this.rules.acceleration);
            }
            else {
                speed = Math.min(maxSpeed, this.speed + this.rules.acceleration);
            }
        }
        else {
            speed = maxSpeed;
        }
        return speed;
    }
    private computeMaxSpeed(weaponSpeed: number, tileDistance: number, gravity: number): number {
        let maxSpeed = weaponSpeed;
        if (this.rules.arcing) {
            maxSpeed *= (1 + gravity / 6) / 2;
            const floorDistance = Math.floor(tileDistance);
            maxSpeed *= floorDistance <= 8 ? 1 : 1 + (floorDistance / 8) * 0.5;
        }
        if (this.fromWeapon.warhead.rules.sonic) {
            maxSpeed = Math.ceil((tileDistance * Coords.LEPTONS_PER_TILE) / 21);
        }
        return maxSpeed;
    }
    private checkObstacles(oldPosition: any, game: any): {
        type: CollisionType;
        target?: any;
    } {
        if (this.fromWeapon.rules.limboLaunch) {
            return { type: CollisionType.None };
        }
        if (this.rules.subjectToBuildings) {
            const buildingCollision = this.collisionHelper.checkSolidBuildingCollisions(
                this.position,
                oldPosition,
                this.rules.solidLevel ?? 0,
            );
            if (buildingCollision.type) return buildingCollision;
        }
        return this.collisionHelper.checkCollisions(this.position, oldPosition, {
            cliffs: this.rules.subjectToCliffs,
            ground: this.isHoming(),
            shore: this.rules.level,
            walls: this.rules.subjectToWalls,
            firestorm: this.rules.subjectToFirestorm
                ? (object: any) => isAresActiveFirestormWall(object, this.fromPlayer)
                : undefined,
            units: !this.rules.inaccurate &&
                ((owner: any) => this.fromPlayer !== owner &&
                    !game.alliances.areAllied(this.fromPlayer, owner)),
        });
    }
    private isPrismSupportBeam(_game: any): boolean {
        return (this.fromWeapon as any)?.isPrismSupportBeam === true;
    }

    private computeBaseDamage(game: any): number {
        const weapon = this.fromWeapon;
        const warhead = weapon.warhead;
        let damage = weapon.rules.damage;
        if (weapon.type === WeaponType.DeathWeapon && warhead.rules.ivanBomb) {
            damage = this.resolveIvanBombRules(game).damage;
        }
        let totalDamage = composePrismProjectileDamage(
            damage,
            this.baseDamageBonus ?? 0,
            this.baseDamageMultiplier,
        );
        if (weapon.type === WeaponType.DeathWeapon && this.fromObject) {
            totalDamage *= this.fromObject.rules.deathWeaponDamageModifier;
        }
        totalDamage *= this.veteranDamageMult;
        return totalDamage;
    }
    private resolveIvanBombRules(game: any, targetObj: any = this.target?.obj): any {
        const source = this.fromObject;
        const alliedTarget = !!targetObj && (
            (source && typeof game.areFriendly === "function" && game.areFriendly(source, targetObj)) ||
            (!source && targetObj.owner === this.fromPlayer)
        );
        return resolveAresIvanBombRules(
            this.fromWeapon.rules.aresIvanBomb ?? {
                deathBomb: false,
                deathBombOnAllies: false,
                destroysBridges: true,
                detachable: true,
                detonateOnSell: true,
            },
            game.rules.combatDamage,
            alliedTarget,
        );
    }
    /**
     * Applies the optional generic Urban Combat building rule before ordinary
     * warhead damage. The optional data is deliberately read from the live
     * building rules so vanilla buildings and buildings without an Ares
     * definition retain the existing warhead path.
     */
    private applyAresUrbanCombatOccupantHit(
        game: any,
        targetObj: any,
        warhead: Warhead,
        weapon: any,
        damage: number,
    ): boolean {
        if (!targetObj?.isBuilding?.() || !targetObj.rules?.aresUrbanCombat) return false;
        const garrisonTrait = targetObj.garrisonTrait;
        const occupants = garrisonTrait?.units;
        if (!Array.isArray(occupants) || occupants.length === 0) return false;
        if (typeof game.generateRandom !== "function" || typeof game.generateRandomInt !== "function") return false;

        const urbanRules = targetObj.rules.aresUrbanCombat;
        // ProjectileRules predates this optional Ares field. Missing means the
        // documented SubjectToTrenches=yes default, while an explicit false
        // remains a generic projectile-side override.
        const projectileUrbanRules = {
            subjectToTrenches: (this.rules as any)?.subjectToTrenches !== false,
        };
        const passThroughRoll = game.generateRandom();
        const passThroughChance = getAresUrbanCombatPassThroughChance(
            urbanRules,
            projectileUrbanRules,
            true,
        );
        if (passThroughRoll >= passThroughChance) return false;

        const occupantIndex = game.generateRandomInt(0, occupants.length - 1);
        const occupant = occupants[Math.max(0, Math.min(occupants.length - 1, occupantIndex))];
        if (!occupant?.healthTrait) return false;

        const decision = resolveAresUrbanCombatHit(
            urbanRules,
            projectileUrbanRules,
            {
                hasOccupants: true,
                passThroughRoll,
                fatalRoll: game.generateRandom(),
                weaponDamage: damage,
            },
        );
        if (decision.kind === "building") return false;

        const weaponInfo = {
            minRange: weapon.minRange,
            range: weapon.range,
            speed: weapon.speed,
            type: weapon.type,
            rules: weapon.rules,
            projectileRules: weapon.projectileRules,
            warhead,
            // Kill/target-destroy hooks consume the concrete fired Weapon,
            // as on ordinary impacts; the separate rules field remains above.
            weapon,
            player: this.fromPlayer,
            obj: this.fromObject,
            ...(this.npatchGarrisonFiring ? {npatchGarrisonFiring:this.npatchGarrisonFiring} : {}),
        };
        if (decision.kind === "occupant-fatal") {
            warhead.inflictDamage(Number.POSITIVE_INFINITY, occupant, weaponInfo, game, true);
        }
        else {
            const occupantDamage = warhead.computeDamage(decision.damage, occupant, game);
            warhead.inflictDamage(occupantDamage, occupant, weaponInfo, game, true);
        }

        if (occupant.isDestroyed || occupant.healthTrait.health <= 0) {
            const index = occupants.indexOf(occupant);
            if (index >= 0) occupants.splice(index, 1);
        }
        return true;
    }
    private detonate(game: any, collisionType: CollisionType = CollisionType.None): void {
        const weapon = this.fromWeapon;
        const preImpactAnim = weapon?.warhead?.rules?.preImpactAnim;
        if (preImpactAnim) {
            this.preImpactPending = true;
            this.preImpactCollisionType = collisionType;
            this.preImpactAnimName = preImpactAnim;
            this.impactAnim = preImpactAnim;
            this.state = ProjectileState.Impact;
            // Antares `PreImpactAnim.Moves`: the projectile keeps travelling
            // towards its target while the pre-impact animation plays.
            this.preImpactMoves = weapon?.warhead?.rules?.aresExtension?.preImpactAnimMoves === true;
            const animation = game?.art?.getAnimation?.(preImpactAnim);
            this.detonationTimer = resolveAresPreImpactDurationTicks(animation);
            return;
        }
        this.completeDetonation(game, collisionType);
    }

    /**
     * Antares `PreImpactAnim.Moves`.
     *
     * While the pre-impact animation plays, the projectile keeps moving
     * towards its target. Ares simply places the projectile at the target's
     * coordinates, so the same effect is reproduced by moving the projectile
     * onto the target's cell.
     */
    private moveTowardsTargetDuringPreImpact(game: any): void {
        const targetObj = this.target?.obj;
        if (!targetObj) return;
        if (targetObj.isDestroyed || targetObj.isDisposed || !targetObj.isSpawned) return;
        const targetTile = targetObj.tile;
        if (!targetTile) return;
        const currentTile = this.tile;
        if (!currentTile || (currentTile.rx === targetTile.rx && currentTile.ry === targetTile.ry)) {
            return;
        }
        this.position.moveToLeptons(targetObj.position.getMapPosition());
        this.position.tileElevation = targetObj.position.tileElevation;
        this.position.subCell = targetObj.position.subCell;
        this.onBridge = targetObj.onBridge;
    }

    private completeDetonation(game: any, collisionType: CollisionType = CollisionType.None): void {
        const weapon = this.fromWeapon;
        let warhead = weapon.warhead;
        const targetObj = this.target.obj;
        const detonationZone = this.zone = this.collisionHelper.computeDetonationZone(this.tile, this.tileElevation, collisionType);
        const detonationTile = this.tile;
        if (weapon.type === WeaponType.DeathWeapon && warhead.rules.ivanBomb) {
            warhead = new Warhead(game.rules.getWarhead(this.resolveIvanBombRules(game).warhead));
        }
        const damage = this.computeBaseDamage(game);
        this.preImpactPending = false;
        this.preImpactAnimName = undefined;
        this.state = ProjectileState.Detonation;
        game.destroyObject(this);

        // Antares replaces ordinary detonation for Airburst/Splits bullets:
        // the configured AirburstWeapon projectiles carry the actual warhead.
        // Keep this before the vanilla warhead path so the outer projectile
        // cannot apply its placeholder damage as well.
        if (hasAresProjectileSplitBehavior(this.rules)) {
            this.spawnAresProjectileChildren(game, detonationTile);
            return;
        }

        // Once per completed bullet, not per object in its damage radius. A live
        // firer can change sides during flight; an absent one uses launch house.
        const firer = this.fromObject;
        const impactHouse = firer && !firer.isDisposed && !firer.isDestroyed ? firer.owner ?? this.fromPlayer : this.fromPlayer;
        // Untagged stock and Ares warheads do not enter a Phobos vision dispatch.
        if (warhead.rules.phobosImpactSpySat || warhead.rules.phobosImpactBigGap) {
            warhead.applyImpactVision(game,impactHouse);
        }
        if(warhead.rules.impactMoney) warhead.settleCredits(game,impactHouse,firer,detonationTile,this.tileElevation,this.position.worldPosition);

        let parasiteSuccess = false;
        // Flag for a parasite warhead instantly killing infantry (distinct from vehicle parasitism; after an infantry kill the attacking unit must return to the map)
        let parasiteInfantryKill = false;
        if (warhead.rules.parasite &&
            targetObj?.isUnit() &&
            detonationTile === targetObj.tile &&
            warhead.canDamage(targetObj, detonationTile, detonationZone)) {
            if (targetObj.isInfantry()) {
                // Attack dog and Terror Drone parasite warheads deal infinite damage to infantry for an instant kill
                const infiniteDamage = Number.POSITIVE_INFINITY;
                warhead.inflictDamage(infiniteDamage, targetObj, {
                    player: this.fromPlayer,
                    weapon: weapon,
                    obj: this.fromObject,
                }, game, true);
                // Do not set parasiteSuccess, so the attacking unit can return to the map from limbo
                parasiteInfantryKill = true;
            }
            else if (targetObj.parasiteableTrait && this.fromObject?.isUnit()) {
                if (!(this.fromWeapon instanceof Weapon)) {
                    throw new Error("Projectile with parasite warhead must have a weapon reference");
                }
                targetObj.parasiteableTrait.infest(this.fromObject, this.fromWeapon);
                parasiteSuccess = true;
            }
        }
        let shouldDetonate = true;
        // Skip normal warhead detonation after a successful vehicle infestation or an infantry instant kill
        if (parasiteSuccess || parasiteInfantryKill) {
            shouldDetonate = false;
        }
        if (warhead.rules.sonic) {
            shouldDetonate = false;
        }
        if (warhead.rules.ivanBomb) {
            shouldDetonate = false;
            if (targetObj?.isTechno() &&
                targetObj.tntChargeTrait &&
                !targetObj.tntChargeTrait.hasCharge() &&
                !targetObj.isDestroyed &&
                !targetObj.warpedOutTrait.isInvulnerable()) {
                const bombRules = this.resolveIvanBombRules(game, targetObj);
                const planted = targetObj.tntChargeTrait.setCharge(bombRules.delay, game.currentTick, {
                    player: this.fromPlayer,
                    weapon,
                    obj: this.fromObject,
                }, bombRules);
                if (planted && bombRules.attachSound) {
                    game.events.dispatch(new AresIvanBombAttachEvent(
                        targetObj,
                        bombRules.attachSound,
                        this.fromPlayer,
                    ));
                }
            }
        }
        if (warhead.rules.bombDisarm) {
            shouldDetonate = false;
            if (targetObj?.isTechno() &&
                targetObj.tntChargeTrait?.hasCharge() &&
                !targetObj.isDestroyed &&
                targetObj.tntChargeTrait.canBeDisarmed?.() !== false) {
                targetObj.tntChargeTrait.removeCharge();
            }
        }
        if (warhead.rules.mindControl) {
            shouldDetonate = false;
            const permanent = warhead.rules.mindControlPermanent === true;
            const sourcePlayer = this.fromPlayer ?? this.fromObject?.owner;
            const targetTrait = targetObj?.mindControllableTrait;
            // #169 B68 presupposes temporary building control. Admit only a
            // building explicitly made psionically susceptible in this profile;
            // do not change defaults or the permanent-capture route.
            const ordinaryTarget = !!targetObj && (!targetObj.isBuilding() ||
                (game.rules.npatchEdition === "extended-169" && targetObj.rules.npatchMindControlBuilding === true));
            const eligible = !!targetObj &&
                !!sourcePlayer &&
                !!targetTrait &&
                (permanent ? true : ordinaryTarget) &&
                (permanent || !targetTrait.isPermanent()) &&
                !targetObj.invulnerableTrait?.isActive?.() &&
                warhead.canDamage(targetObj, detonationTile, detonationZone) &&
                canAffectAresWarheadTarget(targetObj, sourcePlayer, game, warhead.rules);
            if (eligible) {
                if (permanent) {
                    targetTrait.capturePermanent(sourcePlayer, game);
                }
                else if (this.fromObject && !this.fromObject.isDestroyed && this.fromObject.mindControllerTrait) {
                    this.fromObject.mindControllerTrait.control(targetObj, game);
                }
            }
        }
        if (warhead.rules.isLocomotor) {
            // Magnetron beam: no detonation — the vehicle is held suspended
            // for as long as the beam keeps refreshing it.
            shouldDetonate = false;
            if (targetObj?.isVehicle() &&
                !targetObj.isDestroyed &&
                targetObj.magnetizedTrait &&
                warhead.canDamage(targetObj, detonationTile, detonationZone) &&
                !targetObj.invulnerableTrait.isActive()) {
                targetObj.magnetizedTrait.refresh(targetObj, game, this.fromObject);
            }
        }
        if (warhead.rules.airstrike) {
            shouldDetonate = false;
            if (this.fromObject &&
                !this.fromObject.isDestroyed &&
                this.fromObject.airstrikeTrait &&
                targetObj?.isBuilding() &&
                !targetObj.isDestroyed &&
                !game.areFriendly(targetObj, this.fromObject)) {
                this.fromObject.airstrikeTrait.launchStrike(this.fromObject, targetObj, game);
            }
        }
        if (warhead.rules.psychedelic) {
            shouldDetonate = false;
            // Berserk gas: no health damage; instead all vehicles/infantry in the
            // spread go berserk. Vanilla YR derives the berserk duration (in ticks)
            // from the verses-adjusted warhead damage.
            const cellSpread = Math.max(warhead.rules.cellSpread, 0.5);
            const rangeHelper = new RangeHelper(game.map.tileOccupation);
            const affected = new Set<any>();
            const tileFinder = new RadialTileFinder(game.map.tiles, game.map.mapBounds, detonationTile, { width: 1, height: 1 }, 0, Math.ceil(cellSpread), () => true);
            let gasTile: any;
            while ((gasTile = tileFinder.getNextTile())) {
                for (const obj of game.map.getObjectsOnTile(gasTile)) {
                    if (affected.has(obj))
                        continue;
                    if (!obj.isVehicle() && !obj.isInfantry())
                        continue;
                    // The gas source is immune to its own cloud
                    if (obj === this.fromObject)
                        continue;
                    if (!obj.berserkTrait)
                        continue;
                    // Antares `ImmuneToBerserk`: the type cannot be berserked.
                    if (isAresImmuneToBerserk(obj.rules)) {
                        continue;
                    }
                    if (!warhead.canDamage(obj, gasTile, detonationZone))
                        continue;
                    const distance = rangeHelper.distance3(obj, this.position.worldPosition) / Coords.LEPTONS_PER_TILE;
                    if (distance > cellSpread)
                        continue;
                    affected.add(obj);
                    let duration = warhead.computeDamage(damage, obj, game);
                    if (duration > 0) {
                        duration = lerp(duration, warhead.rules.percentAtMax * duration, Math.min(1, distance / cellSpread));
                    }
                    if (duration > 0) {
                        obj.berserkTrait.refresh(duration, game);
                    }
                }
            }
            // Normal detonation is skipped, so play the gas anim manually
            if (warhead.rules.animList.length) {
                game.events.dispatch(new TriggerAnimEvent(
                    warhead.rules.animList[0],
                    detonationTile,
                    undefined,
                    this.fromPlayer,
                    this.fromObject,
                ));
            }
        }
        if (warhead.rules.temporal) {
            shouldDetonate = false;
            if (this.fromObject &&
                !this.fromObject.isDestroyed &&
                targetObj?.isTechno() &&
                warhead.canDamage(targetObj, detonationTile, detonationZone) &&
                !targetObj.invulnerableTrait.isActive()) {
                warhead.inflictDamage(0, targetObj, {
                    player: this.fromPlayer,
                    weapon: weapon,
                    obj: this.fromObject,
                }, game);
                this.fromObject.temporalTrait.updateTarget(targetObj, weapon, game);
            }
        }
        if (warhead.rules.makesDisguise) {
            shouldDetonate = false;
            if (this.fromObject &&
                !this.fromObject.isDestroyed &&
                (this.fromObject.isInfantry() || this.fromObject.isVehicle()) &&
                targetObj?.isUnit() &&
                targetObj.type === this.fromObject.type) {
                this.fromObject.disguiseTrait?.disguiseAs(targetObj, this.fromObject, game);
            }
        }
        if (warhead.rules.electricAssault) {
            if (this.fromObject?.isUnit() &&
                !this.fromObject.isDestroyed &&
                targetObj?.isBuilding() &&
                !targetObj.isDestroyed &&
                targetObj.overpoweredTrait &&
                targetObj.owner === this.fromPlayer) {
                targetObj.overpoweredTrait.chargeFrom(this.fromObject);
            }
            shouldDetonate = false;
        }
        if (this.isPrismSupportBeam(game)) {
            shouldDetonate = false;
        }
        if (shouldDetonate) {
            this.waveImpactCell = { rx: detonationTile.rx, ry: detonationTile.ry };
            const occupantHit = this.applyAresUrbanCombatOccupantHit(
                game,
                targetObj,
                warhead,
                weapon,
                damage,
            );
            if (!occupantHit) {
                // B48 is per actual ordinary ShrapnelWeapon child and per
                // affected infantry at impact. Do not reuse Warhead's generic
                // friendly flag or change direct/area or target selection.
                const protectDescendingInfantry=this.isShrapnel &&
                    game.rules.npatchEdition==="extended-169" && game.rules.phobosEdition==="none" &&
                    qualifiesNpatchOrdinaryShrapnelImpact(weapon.rules,this.rules,
                        warhead.rules as unknown as ParsedWarheadRules,damage);
                warhead.detonate(game, damage, detonationTile, this.tileElevation, this.position.worldPosition, detonationZone, collisionType, this.target, {
                    ordinaryProjectileImpact: true,
                    // Keep launch-time damage modifiers and special child/area
                    // delivery outside the separately qualified YR body slice.
                    ...(game.rules.yrOrdinaryAreaArmorPolicy === YR_ORDINARY_AREA_ARMOR_POLICY &&
                        !this.isShrapnel && !this.isNuke && !this.npatchGarrisonFiring &&
                        (weapon.type === WeaponType.Primary || weapon.type === WeaponType.Secondary) &&
                        (weapon === this.fromObject?.primaryWeapon || weapon === this.fromObject?.secondaryWeapon) &&
                        this.baseDamageMultiplier === 1 && this.baseDamageBonus === 0 && this.veteranDamageMult === 1 &&
                        damage === weapon.rules.damage &&
                        isYrOrdinaryAreaArmorProjectile(weapon.rules, this.rules, warhead.rules as unknown as ParsedWarheadRules)
                        ? {yrOrdinaryUnmodifiedProjectile: true} : {}),
                    player: this.fromPlayer,
                    weapon: weapon,
                    obj: this.fromObject,
                    projectileImpactMoneySettled: true,
                    ...(this.npatchGarrisonFiring ? {npatchGarrisonFiring:this.npatchGarrisonFiring} : {}),
                }, this.isShrapnel, this.impactAnim, undefined, false, (object: any) => {
                    // Warhead's own house mask and shrapnel-friendly
                    // infantry gate can turn a positive computed body hit
                    // into a flash-only impact. Preserve those exact routes.
                    const sourcePlayer=this.fromPlayer;
                    if (protectDescendingInfantry && isNpatchDescendingInfantry(object) &&
                        sourcePlayer && object.owner && object.owner!==sourcePlayer &&
                        game.alliances?.areAllied?.(object.owner,sourcePlayer)===false &&
                        game.alliances?.areAllied?.(sourcePlayer,object.owner)===false &&
                        game.areAllied?.(object.owner,sourcePlayer)!==true &&
                        game.areAllied?.(sourcePlayer,object.owner)!==true &&
                        warhead.canAffectTarget(object,sourcePlayer,game)) {
                        // The existing damage calculation is read-only. A
                        // live armor/effect modifier may still make positive
                        // authored Damage heal, nullify or become nonfinite.
                        const bodyDamage=warhead.computeDamage(damage,object,game);
                        if (isPositiveNpatchShrapnelBodyDamage(bodyDamage,warhead.rules.percentAtMax)) return false;
                    }
                    if (!isAresActiveFirestormWall(object, this.fromPlayer)) return true;
                    const coefficient = game.rules.general.damageToFirestormDamageCoefficient ?? 1;
                    applyAresFirestormWallDamage(
                        object,
                        warhead.computeDamage(damage, object, game),
                        coefficient,
                    );
                    return false;
                });
                // #169's ordinary impact delivers its own warhead first;
                // the independent AirburstWeapon can then emit child shots.
                // The legacy Airburst=yes/Splits trajectory remains above.
                if (!warhead.rules.nukeMaker && !this.isShrapnel) {
                    this.spawnNpatchImpactAirburst(game, detonationTile);
                }
            }
        }
        if (warhead.rules.nukeMaker) {
            const payloadName = (weapon as any)?.nukePayloadName ?? Weapon.NUKE_PAYLOAD_NAME;
            try {
                let nukeProjectile: Projectile | undefined;
                let nukeWeapon: any;
                if (this.fromObject) {
                    nukeWeapon = Weapon.factory(payloadName, WeaponType.Primary, this.fromObject, game.rules);
                    nukeProjectile = game.createProjectile(nukeWeapon.projectileRules.name, this.fromObject, nukeWeapon, this.target, false);
                }
                else {
                    nukeProjectile = game.createLooseProjectile(payloadName, this.fromPlayer, this.target);
                    nukeWeapon = nukeProjectile?.fromWeapon;
                }
                if (!nukeProjectile) throw new Error("Missing nuke projectile");
                const overrideDamage = (weapon as any)?.nukeDamage;
                const overrideWarhead = (weapon as any)?.nukeWarheadName;
                if (nukeWeapon && overrideDamage !== undefined) {
                    nukeWeapon.rules = { ...(nukeWeapon.rules ?? {}), damage: overrideDamage };
                }
                if (nukeWeapon && overrideWarhead) {
                    nukeWeapon.rules = { ...(nukeWeapon.rules ?? {}), warhead: overrideWarhead };
                    nukeWeapon.warhead = new Warhead(game.rules.getWarhead(overrideWarhead));
                }
                nukeProjectile.isNuke = true;
                nukeProjectile.impactAnim = "NUKEBALL";
                const nukeTile = this.target.tile;
                nukeProjectile.position.moveToTileCoords(nukeTile.rx + 0.5, nukeTile.ry + 0.5);
                nukeProjectile.position.tileElevation = this.position.tileElevation;
                game.spawnObject(nukeProjectile, nukeTile);
            }
            catch (error) {
                console.warn(`Nuke payload "${payloadName}" could not be spawned.`, error);
            }
        }
        if (this.rules.shrapnelCount &&
            this.rules.shrapnelWeapon &&
            ((this.target.obj
                ? !this.target.obj.isBuilding()
                : game.map
                    .getGroundObjectsOnTile(this.target.tile)
                    .some((obj: any) => obj.isTerrain()) &&
                    !weapon.projectileRules.isAntiAir) ||
                this.isShrapnel)) {
            const shrapnelWeapon = game.rules.getWeapon(this.rules.shrapnelWeapon);
            const shrapnelProjectile = game.rules.getProjectile(shrapnelWeapon.projectile);
            let shrapnelCount = this.rules.shrapnelCount;
            const rangeHelper = new RangeHelper(game.map.tileOccupation);
            const tileFinder = new RadialTileFinder(game.map.tiles, game.map.mapBounds, detonationTile, { width: 1, height: 1 }, 1, shrapnelWeapon.range, (tile: any) => rangeHelper.isInTileRange(detonationTile, tile, shrapnelWeapon.minimumRange, shrapnelWeapon.range));
            const shrapnelTargets = new Set<any>();
            while (Math.floor(shrapnelCount) > 0) {
                const tile = tileFinder.getNextTile();
                if (!tile)
                    break;
                const objects = game.map.tileOccupation
                    .getObjectsOnTileByLayer(tile, shrapnelProjectile.isAntiAir ? LayerType.Air : LayerType.Ground)
                    .filter((obj: any) => game.isValidTarget(obj) &&
                    (obj.isTerrain() ||
                        (obj.isTechno() &&
                            obj.owner !== this.fromPlayer &&
                            !game.alliances.areAllied(obj.owner, this.fromPlayer) &&
                            !(obj.isInfantry() && obj.stance === StanceType.Paradrop))));
                for (const obj of objects) {
                    if (!shrapnelTargets.has(obj)) {
                        shrapnelTargets.add(obj);
                        shrapnelCount = Math.max(0, shrapnelCount - 1 - (obj.isTechno() ? 0.5 : 0));
                        if (Math.floor(shrapnelCount) <= 0)
                            break;
                    }
                }
            }
            for (const target of shrapnelTargets) {
                const shrapnelTarget = game.createTarget(target.isTerrain() ? undefined : target, target.tile);
                this.createShrapnel(game, shrapnelTarget, shrapnelWeapon.name);
            }
            shrapnelCount = Math.floor(shrapnelCount);
            const randomTileFinder = new RandomTileFinder(game.map.tiles, game.map.mapBounds, detonationTile, shrapnelWeapon.range, game, (tile: any) => rangeHelper.isInTileRange(detonationTile, tile, shrapnelWeapon.minimumRange, shrapnelWeapon.range));
            for (let i = 0; i < shrapnelCount; i++) {
                const tile = randomTileFinder.getNextTile();
                if (!tile)
                    break;
                const target = game.createTarget(undefined, tile);
                this.createShrapnel(game, target, shrapnelWeapon.name);
            }
        }
        if (weapon.rules.limboLaunch && !parasiteSuccess && this.fromObject?.isUnit()) {
            const unit = this.fromObject;
            if (warhead.rules.parasite &&
                (this.target.obj.isVehicle() || this.target.obj?.isAircraft()) &&
                this.target.obj.parasiteableTrait) {
                this.target.obj.parasiteableTrait.beingBoarded = false;
            }
            let returnTile: any;
            let onBridge: boolean;
            const isAircraft = unit.rules.movementZone === MovementZone.Fly;
            if (isAircraft) {
                returnTile = detonationTile;
                onBridge = false;
            }
            else {
                const targetBridge = this.target.obj.isUnit() &&
                    this.target.obj.tile.onBridgeLandType &&
                    !this.target.obj.onBridge
                    ? undefined
                    : game.map.tileOccupation.getBridgeOnTile(detonationTile);
                const moveHelper = new MovePositionHelper(game.map);
                const returnTileFinder = new RadialTileFinder(game.map.tiles, game.map.mapBounds, detonationTile, { width: 1, height: 1 }, 0, 1, (tile: any) => {
                    const tileBridge = game.map.tileOccupation.getBridgeOnTile(tile);
                    return (game.map.terrain.getPassableSpeed(tile, unit.rules.speedType, unit.isInfantry(), !!tileBridge) > 0 &&
                        moveHelper.isEligibleTile(tile, tileBridge, targetBridge, detonationTile) &&
                        (tile === detonationTile ||
                            !game.map.terrain.findObstacles({ tile: tile, onBridge: targetBridge }, unit).length));
                });
                returnTile = returnTileFinder.getNextTile();
                onBridge = !!returnTile?.onBridgeLandType;
            }
            if (returnTile) {
                if (!isAircraft && this.target.obj.isUnit()) {
                    unit.onBridge = onBridge;
                    unit.position.tileElevation = onBridge
                        ? (game.map.tileOccupation.getBridgeOnTile(returnTile)?.tileElevation ?? 0)
                        : 0;
                }
                game.unlimboObject(unit, returnTile);
                if (unit.isInfantry()) {
                    unit.position.subCell = this.target.obj.position.subCell;
                }
                unit.direction = this.direction;
            }
            else {
                unit.owner.removeOwnedObject(unit);
            }
        }
    }
    private createShrapnel(game: any, target: any, weaponName: string): void {
        const shrapnel = game.createLooseProjectile(weaponName, this.fromPlayer, target);
        shrapnel.isShrapnel = true;
        shrapnel.veteranDamageMult = this.veteranDamageMult;
        shrapnel.position.moveToLeptons(this.position.getMapPosition());
        shrapnel.position.tileElevation = this.position.tileElevation;
        game.spawnObject(shrapnel, shrapnel.position.tile);
    }

    private spawnNpatchImpactAirburst(game: any, detonationTile: any): void {
        const plan = planNpatchImpactAirburst(game.rules.npatchEdition, this.fromWeapon.rules, this.rules, game.rules);
        if (!plan) return;
        if ("error" in plan) {
            console.warn("NPatch #169 impact child refused [" + this.fromWeapon.rules.name + "]: " + plan.error);
            return;
        }
        const cells = npatchImpactAirburstCells(detonationTile, plan.count, (rx, ry) => {
            const cell = game.map.tiles.getByMapCoords(rx, ry);
            return cell && game.map.mapBounds.isWithinBounds(cell) ? cell : undefined;
        }, max => game.generateRandomInt(0, max));
        for (const tile of cells) {
            // Retain a live direct target in the actual impact cell, never
            // retarget a moving object which has left that cell.
            const obj = this.target.obj;
            const direct = tile === detonationTile && obj?.isSpawned && !obj.isDestroyed &&
                !obj.isDisposed && !obj.isCrashing && this.target.tile === detonationTile &&
                (obj.isBuilding() ? obj.centerTile === tile : obj.tile === tile) ? obj : undefined;
            this.createAresProjectileChild(game, plan.weaponName, game.createTarget(direct, tile), true);
        }
    }

    private spawnAresProjectileChildren(game: any, detonationTile: any): void {
        const rules = this.rules;
        const airburstWeaponName = rules.airburstWeapon;
        if (!airburstWeaponName) return;

        const airburstWeaponRules = game.rules.getWeapon(airburstWeaponName);
        const airburstProjectileRules = game.rules.getProjectile(airburstWeaponRules.projectile);
        const aroundTarget = rules.aroundTarget ?? rules.splits;
        const anchorTile = aroundTarget ? (this.target?.tile ?? detonationTile) : detonationTile;
        if (!anchorTile) return;

        if (!rules.splits) {
            for (const offset of getAresAirburstCellOffsets(rules.airburstSpread)) {
                const tile = game.map.tiles.getByMapCoords(anchorTile.rx + offset.x, anchorTile.ry + offset.y);
                if (tile) {
                    this.createAresProjectileChild(game, airburstWeaponName, game.createTarget(undefined, tile));
                }
            }
            return;
        }

        const targetPool = this.collectAresSplitTargets(
            game,
            airburstProjectileRules,
            airburstWeaponRules.warhead,
            aroundTarget && this.target
                ? this.target.getWorldCoords()
                : this.position.worldPosition,
            anchorTile,
        );
        const cluster = Math.max(0, rules.cluster);
        const targetRadius = 3;
        let randomFillAttempts = 0;
        while (targetPool.length < cluster && randomFillAttempts++ < cluster * 16 + 16) {
            const tile = game.map.tiles.getByMapCoords(
                anchorTile.rx + game.generateRandomInt(-targetRadius, targetRadius),
                anchorTile.ry + game.generateRandomInt(-targetRadius, targetRadius),
            );
            if (tile) targetPool.push(game.createTarget(undefined, tile));
        }
        while (targetPool.length < cluster) {
            targetPool.push(game.createTarget(undefined, anchorTile));
        }

        for (let i = 0; i < cluster; i++) {
            let target = this.target;
            if (shouldRetargetAresSplit(!!target, rules.retargetAccuracy, game.generateRandom())) {
                const index = chooseAresSplitTargetIndex(targetPool.length, game.generateRandom());
                if (index >= 0) {
                    target = targetPool.splice(index, 1)[0];
                    // Antares gives a self-selected target one deterministic
                    // re-roll opportunity instead of making RetargetSelf a
                    // hard exclusion from the random cell pool.
                    if (target?.obj === this.fromObject && game.generateRandom() > 0.5 && targetPool.length) {
                        const retryIndex = chooseAresSplitTargetIndex(targetPool.length, game.generateRandom());
                        target = targetPool.splice(retryIndex, 1)[0];
                    }
                }
            }
            if (target) {
                this.createAresProjectileChild(game, airburstWeaponName, target);
            }
        }
    }

    private collectAresSplitTargets(
        game: any,
        airburstProjectileRules: any,
        airburstWarheadName: string,
        anchor: any,
        anchorTile: any,
    ): any[] {
        const warhead = new Warhead(game.rules.getWarhead(airburstWarheadName));
        const range = 5;
        const candidates = sortAresSplitCandidates<any>(game.map.technosByTile?.queryRange?.(
            new Box2(
                new Vector2(anchorTile.rx - range, anchorTile.ry - range),
                new Vector2(anchorTile.rx + range + 1, anchorTile.ry + range + 1),
            ),
        ) ?? []);
        const rangeHelper = new RangeHelper(this.tileOccupation);
        const sourceOwner = this.fromPlayer;
        const source = this.fromObject ?? { owner: sourceOwner };
        const targets: any[] = [];

        for (const object of candidates) {
            if (!object?.isSpawned || object.isDestroyed || object.isCrashing || object.healthTrait?.health <= 0) continue;
            if (!this.rules.retargetSelf && object === this.fromObject) continue;
            if (!airburstProjectileRules.isAntiAir && object.isUnit?.() && object.zone === ZoneType.Air) continue;

            const objectZone = object.zone ?? game.map.getTileZone(object.tile);
            if (!warhead.canDamage(object, object.tile, objectZone)) continue;
            if (sourceOwner && object.owner) {
                const friendly = object.owner === sourceOwner || game.alliances.areAllied(object.owner, sourceOwner);
                if ((friendly && warhead.rules.affectsAllies === false) ||
                    (!friendly && warhead.rules.affectsEnemies === false)) continue;
            }
            if (rangeHelper.distance3(anchor, object) / Coords.LEPTONS_PER_TILE >= range) continue;
            targets.push(game.createTarget(object, object.tile));
        }
        return targets;
    }

    private createAresProjectileChild(game: any, weaponName: string, target: any, preserveFiringPlayer = false): void {
        let child: any;
        if (this.fromObject && (!preserveFiringPlayer || (!this.fromObject.isDestroyed && !this.fromObject.isDisposed))) {
            const weapon = Weapon.factory(weaponName, WeaponType.Primary, this.fromObject, game.rules);
            child = game.createProjectile(weapon.projectileRules.name, this.fromObject, weapon, target, false);
        }
        else {
            child = game.createLooseProjectile(weaponName, this.fromPlayer, target);
        }
        if (preserveFiringPlayer) child.fromPlayer = this.fromPlayer;
        child.position.moveToLeptons(this.position.getMapPosition());
        child.position.tileElevation = this.position.tileElevation;
        child.direction = game.generateRandomInt(0, 359);
        game.spawnObject(child, child.position.tile);
    }
    private computeAimPointVersusMovingTarget(target: any, projectileSpeed: number, projectilePos: Vector3, map: any): Vector3 {
        const targetPos = target.position.worldPosition;
        const aimPoint = targetPos.clone();
        const targetSpeed = target.moveTrait.velocity.length();
        if (projectileSpeed < 3 * targetSpeed) {
            return targetPos.clone();
        }
        const interceptPoint = TargetUtil.computeInterceptPoint(projectilePos, projectileSpeed, targetPos, target.moveTrait.velocity);
        if (interceptPoint.length()) {
            const toIntercept = interceptPoint.clone().sub(targetPos);
            const distance = toIntercept.length();
            const travelTime = targetSpeed ? Math.ceil(distance / targetSpeed) : 0;
            const finalIntercept = targetPos.clone().add(toIntercept.setLength(travelTime * targetSpeed));
            if (map.isWithinHardBounds(finalIntercept)) {
                if (target.zone !== ZoneType.Air) {
                    finalIntercept.multiplyScalar(1 / Coords.LEPTONS_PER_TILE);
                    const pos = target.position.clone();
                    pos.moveToTileCoords(finalIntercept.x, finalIntercept.z);
                    return pos.worldPosition;
                }
                else {
                    return finalIntercept;
                }
            }
            else {
                return targetPos;
            }
        }
        return aimPoint.clone();
    }
}
