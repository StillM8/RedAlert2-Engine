import { Order } from "@/game/order/Order";
import { OrderType } from "@/game/order/OrderType";
import { PointerType } from "@/engine/type/PointerType";
import { AttackTask } from "@/game/gameobject/task/AttackTask";
import { RangeHelper } from "@/game/gameobject/unit/RangeHelper";
import { OrderFeedbackType } from "@/game/order/OrderFeedbackType";
import { LosHelper } from "@/game/gameobject/unit/LosHelper";
import { ArmorType } from "@/game/type/ArmorType";
import { PlantC4Task } from "@/game/gameobject/task/PlantC4Task";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
import { MovementZone } from "@/game/type/MovementZone";
import { LocomotorType } from "@/game/type/LocomotorType";
import { SpeedType } from "@/game/type/SpeedType";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
interface AttackOrderOptions {
    forceAttack?: boolean;
    noIvanBomb?: boolean;
}
export class AttackOrder extends Order {
    protected game: any;
    protected isC4: boolean = false;
    protected forceAttack: boolean;
    protected ivanBombAllowed: boolean;
    public targetOptional: boolean = false;
    public feedbackType: OrderFeedbackType = OrderFeedbackType.None;
    protected rangeHelper: RangeHelper;
    protected losHelper: LosHelper;
    public terminal: boolean = false;
    constructor(game: any, options: AttackOrderOptions = {}) {
        const { forceAttack = false, noIvanBomb = false } = options;
        super(forceAttack ? OrderType.ForceAttack : OrderType.Attack);
        this.game = game;
        this.forceAttack = forceAttack;
        this.ivanBombAllowed = !noIvanBomb || forceAttack;
        this.rangeHelper = new RangeHelper(this.game.map.tileOccupation);
        this.losHelper = new LosHelper(this.game.map.tiles, game.map.tileOccupation);
    }
    captureState(): Record<string, unknown> {
        return {
            forceAttack: this.forceAttack,
            ivanBombAllowed: this.ivanBombAllowed,
        };
    }
    restoreState(state: unknown): void {
        if (!state || typeof state !== "object") {
            throw new Error("Invalid attack order state");
        }
        const candidate = state as Record<string, unknown>;
        if (typeof candidate.forceAttack !== "boolean" ||
            typeof candidate.ivanBombAllowed !== "boolean") {
            throw new Error("Invalid attack order state");
        }
        this.forceAttack = candidate.forceAttack;
        this.ivanBombAllowed = candidate.ivanBombAllowed;
    }
    /** Only the actual plain selected Attack route opts in. PlaceBomb uses
     * the same order class with Ivan allowed; ForceAttack and the derived
     * AttackMoveOrder keep the old selector in validity, pointer and process. */
    protected selectWeaponForOrder(unit: any, onPhobosOrdinaryFallbackHeld?: () => void): any {
        const ordinarySelected=this.constructor===AttackOrder && this.orderType===OrderType.Attack &&
            !this.forceAttack && !this.ivanBombAllowed;
        return unit.attackTrait?.selectWeaponVersus(unit,this.target,this.game,this.forceAttack,false,false,ordinarySelected,
            ordinarySelected?onPhobosOrdinaryFallbackHeld:undefined);
    }
    /** #169 B41: an ordinary human direct body attack cannot newly target
     * a ground vehicle under actual Iron Curtain protection. Leave AI/passive
     * targeting, already issued tasks and authored special effects alone. */
    private isNpatchIronCurtainTarget(weapon: any): boolean {
        const source = this.sourceObject, target = this.target?.obj;
        const warhead = weapon?.warhead.rules;
        return this.game.rules?.npatchEdition === "extended-169" &&
            source?.isVehicle() && source.zone === ZoneType.Ground &&
            source.owner?.isAi === false && source.owner.isCombatant?.() === true &&
            target?.isVehicle() && target.zone === ZoneType.Ground && !target.rules.organic &&
            target.invulnerableTrait?.isIronCurtained() === true &&
            weapon?.rules.damage > 0 && !weapon.rules.limboLaunch && !weapon.rules.spawner &&
            !!warhead && !warhead.temporal && !warhead.mindControl && !warhead.parasite &&
            !warhead.ivanBomb && !warhead.bombDisarm && !warhead.electricAssault &&
            !warhead.radiation && !warhead.airstrike && !warhead.nukeMaker &&
            !warhead.aresAttachEffect && !warhead.phobosRemoveDisguise && !warhead.phobosRemoveMindControl &&
            !warhead.phobosImpactSpySat && !warhead.phobosImpactBigGap &&
            !warhead.impactMoney && !warhead.phobosPenetratesIronCurtain;
    }
    rejectsNpatchIronCurtain(): boolean {
        if (this.game.rules?.npatchEdition !== "extended-169" || !this.target?.obj || !this.sourceObject?.attackTrait) return false;
        const weapon = this.selectWeaponForOrder(this.sourceObject);
        return this.isNpatchIronCurtainTarget(weapon);
    }
    /** NPatch Extended #169 B92, restricted to ordinary new human
     * direct attacks whose primary would otherwise legitimately target the
     * hostile infantry. The existing radiation damage veto is unchanged;
     * reject this admission before any alternate weapon or fallback order.
     * No new ForceAttack, AI, passive or already-active task policy. */
    rejectsNpatchRadiationImmunity(): boolean {
        const source = this.sourceObject, target = this.target?.obj;
        const a = source?.rules, b = target?.rules, primary = source?.primaryWeapon;
        const w = primary?.rules, p = primary?.projectileRules, h = primary?.warhead?.rules;
        return this.constructor === AttackOrder && this.orderType === OrderType.Attack &&
            !this.forceAttack && !this.ivanBombAllowed &&
            this.game.rules?.npatchEdition === "extended-169" && this.game.rules.phobosEdition === "none" &&
            this.game.campaignMode === false &&
            source?.isVehicle?.() === true && source.owner?.isAi === false && source.owner.isCombatant?.() === true &&
            source.isSpawned === true && !source.isDestroyed && !source.isDisposed && !source.limboData &&
            !source.warpedOutTrait?.isActive?.() && source.unitOrderTrait?.hasTasks?.() === false &&
            source.zone === ZoneType.Ground && !source.onBridge &&
            a.locomotor === LocomotorType.Vehicle && a.movementZone === MovementZone.Normal && a.speedType === SpeedType.Track &&
            !a.naval && !a.organic && !a.consideredAircraft && !a.balloonHover && !a.teleporter && !a.spawned &&
            !a.deployer && !a.deployFire && !a.isDesolator && !a.isGattling && !a.weaponCount &&
            !a.gunner && !a.openTopped && !source.transportTrait && !source.gunnerTrait &&
            !source.ammoTrait && !a.cloakable && !source.cloakableTrait && !source.c4 &&
            !source.attackTrait?.isDisabled?.() && !(a.aresUnit?.reload?.noAmmoWeapon >= 0) &&
            target?.isInfantry?.() === true && target.owner?.isCombatant?.() === true &&
            !this.game.areFriendly(source,target) && target.isSpawned === true && !target.isDestroyed &&
            !target.isDisposed && !target.limboData && !target.onBridge && target.zone === ZoneType.Ground &&
            b.locomotor === LocomotorType.Infantry && b.movementZone === MovementZone.Infantry && b.speedType === SpeedType.Foot &&
            target.stance !== StanceType.Paradrop && target.stance !== StanceType.Deployed && target.stance !== StanceType.Cheer &&
            !b.naval && !b.consideredAircraft && !b.balloonHover && !b.teleporter && !b.deployer &&
            !b.engineer && !b.agent && !b.infiltrate && !b.occupier && !b.c4 && !b.harvester &&
            b.immuneToRadiation === true && !target.disguiseTrait && this.game.isValidTarget(target) &&
            Number.isFinite(w?.damage) && w.damage > 0 && w.burst === 1 && !w.neverUse &&
            !w.areaFire && !w.limboLaunch && !w.spawner && !w.suicide && !w.isSonic && !w.isLaser &&
            !w.isMagBeam && !w.isRadBeam && !w.isElectricBolt && !w.ambientDamage && !w.radLevel &&
            !w.aresChronoPrison && w.aresApplyDamage !== false && !w.useFireParticles && !w.useSparkParticles &&
            p?.inviso === true && p.isAntiGround === true && !p.isAntiAir && !p.arcing &&
            !p.airburst && !p.splits && !p.shrapnelCount &&
            h?.radiation === true && h.cellSpread === 0 && !h.temporal && !h.mindControl && !h.ivanBomb &&
            !h.bombDisarm && !h.airstrike && !h.psychedelic && !h.electricAssault && !h.nukeMaker &&
            !h.parasite && !h.isLocomotor && !h.makesDisguise && !h.aresAttachEffect && !h.emEffect &&
            !h.empDuration && !h.ironCurtainDuration && !h.paralyzes && !h.causesDelayKill &&
            !h.relativeDamage && !h.relativeDamageInfantry && !h.preImpactAnim &&
            primary.targeting.canTarget(target,this.target.tile,this.game,false,false) === true &&
            source.attackTrait?.canTargetArmor(h,target,{forceFire:false,passiveAcquire:false,retaliate:false}) === true;
    }
    getPointerType(isMini: boolean, units: any[]): PointerType {
        if (!this.isAllowed() || this.rejectsNpatchRadiationImmunity()) {
            return isMini ? PointerType.NoActionMini : PointerType.NoAction;
        }
        if (this.isC4) {
            return PointerType.C4;
        }
        const weapon = this.selectWeaponForOrder(this.sourceObject);
        if (this.isNpatchIronCurtainTarget(weapon)) {
            return isMini ? PointerType.NoActionMini : PointerType.NoAction;
        }
        if (weapon?.rules.sabotageCursor) {
            return PointerType.C4;
        }
        if (this.ivanBombAllowed &&
            (this.sourceObject.rules.ivan || weapon?.warhead.rules.ivanBomb) &&
            weapon?.warhead.rules.ivanBomb) {
            return PointerType.Dynamite;
        }
        if (weapon?.warhead.rules.bombDisarm) {
            return PointerType.DefuseBomb;
        }
        if (weapon && weapon.rules.damage < 0) {
            return PointerType.RepairMove;
        }
        const allUnitsInRange = units.every((unit) => {
            if (!unit.attackTrait)
                return true;
            const unitWeapon = this.selectWeaponForOrder(unit);
            if (!unitWeapon)
                return true;
            return (this.rangeHelper.isInWeaponRange(unit, this.target.obj || this.target.tile, unitWeapon, this.game.rules) &&
                this.losHelper.hasLineOfSight(unit, this.target.obj || this.target.tile, unitWeapon));
        });
        if (isMini) {
            return PointerType.AttackMini;
        }
        return allUnitsInRange ? PointerType.AttackRange : PointerType.AttackNoRange;
    }
    isValid(onPhobosOrdinaryFallbackHeld?: () => void): boolean {
        if (!this.sourceObject.attackTrait || this.rejectsNpatchRadiationImmunity())
            return false;
        if (this.forceAttack &&
            this.game.mapShroudTrait
                .getPlayerShroud(this.sourceObject.owner)
                ?.isShrouded(this.target.tile, this.target.obj?.tileElevation) &&
            !this.sourceObject.isBuilding()) {
            return false;
        }
        const targetObj = this.target.obj;
        const terrainObj = this.game.map
            .getGroundObjectsOnTile(this.target.tile)
            .find((obj: any) => obj.isTerrain());
        this.terminal = !targetObj && !terrainObj;
        if (this.sourceObject.c4 &&
            targetObj?.isBuilding() &&
            targetObj.c4ChargeTrait &&
            (this.forceAttack ||
                !this.game.areFriendly(targetObj, this.sourceObject) ||
                targetObj.cabHutTrait)) {
            this.isC4 = true;
            this.feedbackType = OrderFeedbackType.SpecialAttack;
            return true;
        }
        this.isC4 = false;
        this.feedbackType = OrderFeedbackType.Attack;
        if (!this.game.isValidTarget(targetObj))
            return false;
        if (!targetObj && terrainObj?.rules.immune)
            return false;
        if (!targetObj &&
            this.target.tile === this.sourceObject.tile &&
            !(this.sourceObject.isUnit() && this.sourceObject.zone === ZoneType.Air)) {
            return false;
        }
        if (targetObj === this.sourceObject)
            return false;
        const weapon = this.selectWeaponForOrder(this.sourceObject,onPhobosOrdinaryFallbackHeld);
        if (!weapon || this.isNpatchIronCurtainTarget(weapon))
            return false;
        if (!this.ivanBombAllowed && weapon.warhead.rules.ivanBomb)
            return false;
        if (targetObj?.isBuilding() &&
            targetObj.cabHutTrait &&
            !weapon.warhead.rules.ivanBomb &&
            !weapon.warhead.rules.bombDisarm) {
            return false;
        }
        if (!this.forceAttack &&
            targetObj?.isOverlay?.() &&
            targetObj.isBridge?.() &&
            !weapon.warhead.rules.wall) {
            return false;
        }
        const canMoveOrInRange = (this.sourceObject.isUnit() &&
            this.sourceObject.moveTrait &&
            !this.sourceObject.moveTrait.isDisabled()) ||
            this.rangeHelper.isInWeaponRange(this.sourceObject, targetObj || this.target.tile, weapon, this.game.rules);
        if (!canMoveOrInRange)
            return false;
        if (this.sourceObject.airSpawnTrait &&
            weapon.rules.spawner &&
            !this.game.map.isWithinBounds(this.target.tile)) {
            return false;
        }
        if (this.forceAttack)
            return true;
        if (targetObj?.isBuilding() && targetObj.hospitalTrait)
            return false;
        if (!targetObj || !targetObj.healthTrait)
            return false;
        if (targetObj.isDestroyed || targetObj.isCrashing)
            return false;
        if (targetObj.isOverlay() &&
            !targetObj.isBridge?.() &&
            (weapon.warhead.rules.wall ||
                (weapon.warhead.rules.wood && targetObj.rules.armor === ArmorType.Wood)) &&
            !targetObj.isTechno()) {
            return false;
        }
        return true;
    }
    isAllowed(): boolean {
        return !this.sourceObject.attackTrait.isDisabled();
    }
    process(): any[] {
        if (this.isC4) {
            return [new PlantC4Task(this.game, this.target.obj, this.forceAttack)];
        }
        const weapon = this.selectWeaponForOrder(this.sourceObject);
        return [
            new AttackTask(this.game, this.target, weapon, {
                force: this.forceAttack,
            }),
        ];
    }
    onAdd(tasks: any[], isQueued: boolean): boolean {
        const unit = this.sourceObject;
        if (!isQueued && unit.isUnit() && this.isValid() && this.isAllowed()) {
            if (unit.rules.movementZone === MovementZone.Fly) {
                const existingTask = tasks.find((task) => (task.constructor === MoveTask || task.constructor === AttackTask) &&
                    !task.isCancelling());
                if (existingTask &&
                    (unit.moveTrait.currentWaypoint?.tile === this.target.tile ||
                        unit.isAircraft() ||
                        existingTask.constructor === AttackTask) &&
                    existingTask.forceCancel(unit)) {
                    const taskIndex = tasks.indexOf(existingTask);
                    tasks.splice(taskIndex, 1);
                }
            }
            else {
                if (tasks.length &&
                    unit.isUnit() &&
                    (unit.rules.locomotor === LocomotorType.Vehicle ||
                        unit.rules.locomotor === LocomotorType.Ship)) {
                    unit.moveTrait.speedPenalty = 0.5;
                }
                const existingAttackTask = tasks.find((task) => task.constructor === AttackTask && !task.isCancelling());
                if (existingAttackTask?.getWeapon().warhead.rules.temporal) {
                    existingAttackTask.setForceAttack(this.forceAttack);
                    existingAttackTask.requestTargetUpdate(this.target);
                    return false;
                }
            }
        }
        return true;
    }
}
