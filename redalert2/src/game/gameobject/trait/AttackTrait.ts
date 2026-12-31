import { holdPhobosOrdinarySecondaryFallback } from "@/extensions/phobos/OrdinarySecondaryFallback";
import { weaponHasAmmo } from "@/extensions/ares/AresWeaponAmmo";
import { isNotNullOrUndefined } from "@/util/typeGuard";
import { effectiveShieldArmor, type ShieldWarheadFilter } from "@/extensions/phobos/ShieldRules";
import { ArmorType } from "@/game/type/ArmorType";
import { VeteranAbility } from "@/game/gameobject/unit/VeteranAbility";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import {readTarget,targetRef} from "@/game/gameobject/task/AttackTaskRefs";
import {restoreRegisteredTask,type TaskStateContext} from "@/game/gameobject/task/TaskStateRegistry";
import { AttackTask } from "@/game/gameobject/task/AttackTask";
import { SideType } from "@/game/SideType";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { RangeHelper } from "@/game/gameobject/unit/RangeHelper";
import { NotifyDamage } from "@/game/gameobject/trait/interface/NotifyDamage";
import { TaskRunner } from "@/game/gameobject/task/system/TaskRunner";
import { Target } from "@/game/Target";
import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
import { CallbackTask } from "@/game/gameobject/task/system/CallbackTask";
import { MoveResult } from "@/game/gameobject/trait/MoveTrait";
import { MovementZone } from "@/game/type/MovementZone";
import { LocomotorType } from "@/game/type/LocomotorType";
import { SpeedType } from "@/game/type/SpeedType";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { Coords } from "@/game/Coords";
import { NotifyTeleport } from "@/game/gameobject/trait/interface/NotifyTeleport";
import { VhpScan } from "@/game/type/VhpScan";
import { LosHelper } from "@/game/gameobject/unit/LosHelper";
import { Vector2 } from "@/game/math/Vector2";
import { Box2 } from "@/game/math/Box2";
import { isAresCivilianEnemy } from "@/extensions/ares/AresTechnoUnitRules";
import { canUseArmorVersus } from "@/extensions/ares/AresArmor";
import { canPrismAttack } from "@/extensions/ares/AresPrismForwarding";
import { fnv32aStrings } from "@/util/math";
export enum AttackState {
    Idle = 0,
    CheckRange = 1,
    PrepareToFire = 2,
    FireUp = 3,
    Firing = 4,
    JustFired = 5
}
export class AttackTrait implements NotifyTick, NotifyDamage, NotifyTeleport {
    readonly deterministicStateKey: string = "AttackTrait";
    private disabled: boolean = false;
    private attackState: AttackState = AttackState.Idle;
    private passiveScanCooldownTicks: number = 0;
    private taskRunner: TaskRunner = new TaskRunner();
    private distributedFireHistory: Map<any, number> = new Map();
    private rangeHelper: RangeHelper;
    private losHelper: LosHelper;
    private opportunityFireTask?: any;
    private retaliateTarget?: any;
    private currentTarget?: any;
    constructor(e: any, t: any) {
        this.rangeHelper = new RangeHelper(t);
        this.losHelper = new LosHelper(e, t);
    }
    isIdle(): boolean {
        return this.attackState === AttackState.Idle;
    }
    /** Narrow service admission; no target, intent, or active firing task. */
    isSettledWithoutTargets(): boolean {
        return this.attackState===AttackState.Idle&&!this.currentTarget&&!this.retaliateTarget&&!this.opportunityFireTask;
    }
    isFiring(): boolean {
        return this.attackState === AttackState.Firing ||
            this.attackState === AttackState.FireUp ||
            this.attackState === AttackState.JustFired;
    }
    isDisabled(): boolean {
        return this.disabled;
    }
    setDisabled(e: boolean): void {
        this.disabled = e;
    }
    isOnCooldown(e: any): boolean {
        let t = [e.primaryWeapon, e.secondaryWeapon];
        const i = e.armedTrait?.getDeployFireWeapon();
        if (i?.rules.areaFire && !i.rules.fireOnce) {
            t = t.filter((e) => e !== i);
        }
        return t.some((e) => (e?.getCooldownTicks() ?? 0) > 0);
    }
    expirePassiveScanCooldown(): void {
        this.passiveScanCooldownTicks = 0;
    }
    increasePassiveScanCooldown(e: number): void {
        this.passiveScanCooldownTicks += e;
    }
    cancelOpportunityFire(): void {
        this.opportunityFireTask?.cancel();
    }
    selectDefaultWeapon(e: any): any {
        let i;
        if ((e.isInfantry() || e.isVehicle()) && (e.rules.deployFire || e.rules.isDesolator)) {
            const t = e.armedTrait?.getDeployFireWeapon();
            i = e.deployerTrait?.isDeployed()
                ? t && !t.rules.areaFire
                    ? t
                    : undefined
                : [e.primaryWeapon, e.secondaryWeapon].find((e) => e !== t);
        }
        else if (this.hasAresNoAmmoOverride(e)) {
            i = this.resolveAresNoAmmoWeapon(e);
        }
        else {
            i =
                e.isBuilding() && e.garrisonTrait
                    ? e.garrisonTrait.isOccupied()
                        ? e.owner.country.side === SideType.GDI
                            ? e.primaryWeapon
                            : (e.secondaryWeapon ?? e.primaryWeapon)
                        : undefined
                    : e.isBuilding() && e.overpoweredTrait
                        ? e.overpoweredTrait.getWeapon()
                        : e.primaryWeapon;
        }
        return i;
    }
    /**
     * Antares `NoAmmoWeapon` / `NoAmmoAmount`: the weapon a type falls back
     * to when it has no ammo left. The weapon index is the retail weapon
     * slot (0 = primary, 1 = secondary). A negative index means no
     * fallback.
     */
    private hasAresNoAmmoOverride(e: any): boolean {
        const rules = e.rules?.aresUnit?.reload;
        return !!rules && (rules.noAmmoWeapon === 0 || rules.noAmmoWeapon === 1) &&
            !!e.ammoTrait && e.ammoTrait.ammo <= rules.noAmmoAmount;
    }
    private resolveAresNoAmmoWeapon(e: any): any {
        return e.rules.aresUnit.reload.noAmmoWeapon === 0 ? e.primaryWeapon : e.secondaryWeapon;
    }
    selectWeaponVersus(e: any, t: any, i: any, r: boolean = false, s: boolean = false, retaliate: boolean = false, ordinarySelected: boolean = false, onPhobosOrdinaryFallbackHeld?: () => void): any {
        const a = t.tile;
        const n = t instanceof Target ? t.obj : t;
        const o = this.getAvailableWeapons(e, s, n?.isOverlay() || (r && !n));
        return this.selectWeaponFromList(e, n, a, o, i, r, s, false, retaliate, ordinarySelected, onPhobosOrdinaryFallbackHeld);
    }
    selectWeaponFromList(e: any, t: any, i: any, r: any[], s: any, a: boolean, n: boolean, o: boolean, retaliate: boolean = false, ordinarySelected: boolean = false, onPhobosOrdinaryFallbackHeld?: () => void): any {
        if ((!t?.isInfantry() && !t?.isVehicle()) ||
            !t.disguiseTrait ||
            this.canAttackThroughDisguise(e, t, t.disguiseTrait, s, a, n, o)) {
            if (t?.isBuilding() &&
                t.overpoweredTrait &&
                t.owner === e.owner &&
                r.find((e: any) => e.warhead.rules.electricAssault)) {
                r = r.filter((e: any) => e.warhead.rules.electricAssault);
            }
            if (t?.isBuilding() &&
                e.rules.airstrikeTeamType &&
                !s.areFriendly(t, e) &&
                r.find((e: any) => e.warhead.rules.airstrike)) {
                r = r.filter((e: any) => e.warhead.rules.airstrike);
            }
            // Phobos v0.4.0.2 ForceWeapon.Disguised chooses the ordinary
            // weapon index from the target's logical disguise, even if the
            // observer has detected it. Selection does not waive the usual
            // targeting/armor checks or fall back if that forced weapon fails.
            const forcedSlot=e.rules.phobosForceWeaponDisguised;
            if (s.rules?.phobosEdition === "0.4.0.2" && (forcedSlot===0||forcedSlot===1) &&
                t?.disguiseTrait?.isDisguised() && (t.isInfantry()||t.isVehicle()) && t.zone===ZoneType.Ground &&
                !t.rules.naval && (e.isInfantry()||e.isVehicle()) && e.zone===ZoneType.Ground &&
                !e.rules.naval && !e.rules.weaponCount && !e.rules.isGattling && !e.rules.gunner &&
                !e.rules.deployFire && !e.rules.isDesolator && !e.rules.openTopped && !this.hasAresNoAmmoOverride(e)) {
                const forced=forcedSlot===0?e.primaryWeapon:e.secondaryWeapon;
                r=r.filter(w=>w===forced);
            }
            if (!(n &&
                t?.isAircraft() &&
                t.missileSpawnTrait &&
                t.zone !== ZoneType.Air)) {
                let primaryRejectedArmor = false;
                for (const c of r) {
                    const targetingAllowed = c.targeting.canTarget(t, i, s, a, n);
                    if (targetingAllowed && this.canTargetArmor(c.warhead.rules, t, {
                        forceFire: a,
                        passiveAcquire: n,
                        retaliate,
                    })) {
                        // Only ordinary explicit AttackOrder admission opts in.
                        // Raw selection and all already-active task reselection,
                        // including targeted attack-move, retain their old route.
                        if (ordinarySelected && c === e.secondaryWeapon && primaryRejectedArmor && !a && !n && !o && !retaliate &&
                            holdPhobosOrdinarySecondaryFallback(e,t,r,s)) {
                            onPhobosOrdinaryFallbackHeld?.();
                            return undefined;
                        }
                        return c;
                    }
                    if (c === e.primaryWeapon && targetingAllowed) primaryRejectedArmor = true;
                }
            }
        }
    }
    getAvailableWeapons(e: any, t: boolean, i: boolean): any[] {
        let r;
        let s;
        if ((e.isInfantry() || e.isVehicle()) &&
            (e.rules.deployFire || e.rules.isDesolator) &&
            e.armedTrait) {
            s = e.armedTrait.getDeployFireWeapon();
            r = [
                e.deployerTrait?.isDeployed()
                    ? s.rules.areaFire
                        ? undefined
                        : s
                    : s === e.secondaryWeapon
                        ? e.primaryWeapon
                        : e.secondaryWeapon,
            ];
        }
        else if (this.hasAresNoAmmoOverride(e)) {
            r = [this.resolveAresNoAmmoWeapon(e)];
        }
        else if (e.isBuilding() && e.garrisonTrait) {
            r = e.garrisonTrait.isOccupied()
                ? [
                    e.owner.country.side === SideType.GDI
                        ? e.primaryWeapon
                        : (e.secondaryWeapon ?? e.primaryWeapon),
                ]
                : [];
        }
        else if (e.isBuilding() && e.overpoweredTrait) {
            r = [e.overpoweredTrait.getWeapon()];
        }
        else if (e.isBuilding() && canPrismAttack(e.rules?.prismForwarding)) {
            r = [e.primaryWeapon];
        }
        else if (i || t) {
            r = [
                e.primaryWeapon,
                !i && t && e.secondaryWeapon
                    ? e.secondaryWeapon
                    : undefined,
            ];
        }
        else {
            r = [e.primaryWeapon, e.secondaryWeapon];
        }
        return r.filter((e) => e && !e.rules.neverUse);
    }
    canAttackThroughDisguise(e: any, t: any, i: any, r: any, s: boolean, a: boolean, n: boolean): boolean {
        if (!s &&
            i.hasTerrainDisguise() &&
            !r.areFriendly(e, t) &&
            !e.owner.sharedDetectDisguiseTrait?.has(t)) {
            return false;
        }
        if (a) {
            if (n &&
                t.moveTrait.isIdle() &&
                !e.rules.detectDisguise &&
                !e.owner.sharedDetectDisguiseTrait?.has(t) &&
                !r.areFriendly(t, e)) {
                return false;
            }
            const o = i.getDisguise();
            if (o?.owner &&
                !e.rules.detectDisguise &&
                !e.owner.sharedDetectDisguiseTrait?.has(t) &&
                (o.owner === e.owner ||
                    r.alliances.areAllied(e.owner, o.owner))) {
                return false;
            }
        }
        return true;
    }
    private effectiveArmor(warhead: ShieldWarheadFilter, target: any): ArmorType {
        const shield = target.phobosShieldTrait;
        return effectiveShieldArmor(target.rules.armor,shield?.isActive() ? shield.definition : undefined,warhead);
    }
    canTargetArmor(warhead: any, target: any, mode: { forceFire?: boolean; passiveAcquire?: boolean; retaliate?: boolean }): boolean {
        return !target?.isTechno() || this.checkArmor(warhead, this.effectiveArmor(warhead, target), mode);
    }
    checkArmor(e: any, t: ArmorType, mode: { forceFire?: boolean; passiveAcquire?: boolean; retaliate?: boolean } = {}): boolean {
        if (e.ivanBomb || e.bombDisarm || e.nukeMaker) {
            return true;
        }
        if (e.verses.get(t) === undefined) {
            console.warn(`Unhandled ArmorType ${t} in warhead ${e.name} verses`);
            return false;
        }
        return canUseArmorVersus(e.verses, e.armorVersusBehavior ?? new Map(), t, mode);
    }
    createAttackTask(e: any, t: any, i: any, r: any, s: any): AttackTask {
        return new AttackTask(e, e.createTarget(t, i), r, s);
    }
    captureState(): Record<string, unknown> {
        return {
            version: 1,
            disabled: this.disabled,
            attackState: this.attackState,
            passiveScanCooldownTicks: this.passiveScanCooldownTicks,
            currentTargetId: this.currentTarget?.obj?.id ?? this.currentTarget?.id ?? null,
            ...(this.currentTarget?.getBridgeMode ? { preciseTarget:targetRef(this.currentTarget,this.attackState===AttackState.JustFired) } : {}),
            opportunity:this.opportunityFireTask?.getDeterministicState?.()??null,
            retaliateTargetId: this.retaliateTarget?.id ?? null,
            distributedFireHistory: [...this.distributedFireHistory.entries()]
                .map(([object, tick]) => [object?.id, tick])
                .filter(([id]) => Number.isSafeInteger(id))
                .sort((a, b) => a[0] - b[0]),
        };
    }
    restoreState(state: unknown, context: { resolveObjectById?: (id: number) => any; strict?: boolean } = {}): void {
        if (!state || typeof state !== "object" || (state as any).version !== 1 ||
            typeof (state as any).disabled !== "boolean" || !Number.isSafeInteger((state as any).attackState) ||
            (state as any).attackState < AttackState.Idle || (state as any).attackState > AttackState.JustFired ||
            !Number.isSafeInteger((state as any).passiveScanCooldownTicks) || (state as any).passiveScanCooldownTicks < 0 ||
            !Array.isArray((state as any).distributedFireHistory)) {
            throw new Error("Invalid attack state");
        }
        const payload=state as any;
        const ctx=context as TaskStateContext;
        const precise=payload.preciseTarget===undefined?undefined:readTarget(payload.preciseTarget,ctx,"attack trait target",payload.attackState===AttackState.JustFired);
        if(precise && (precise.obj?.id??null)!==payload.currentTargetId) throw new Error("Invalid attack target identity");
        let opportunity=this.opportunityFireTask; // old snapshots could only rely on replay catch-up for this task
        if(payload.opportunity!==undefined) {
            if(payload.opportunity!==null && payload.opportunity.type!=="attack") throw new Error("Unsupported opportunity fire task");
            opportunity=payload.opportunity===null?undefined:restoreRegisteredTask(payload.opportunity,ctx);
        }
        this.opportunityFireTask=opportunity;
        this.disabled = (state as any).disabled;
        this.attackState = (state as any).attackState;
        this.passiveScanCooldownTicks = (state as any).passiveScanCooldownTicks;
        const currentTargetObject = (state as any).currentTargetId === null ? undefined : context.resolveObjectById?.((state as any).currentTargetId);
        this.currentTarget = precise ?? (currentTargetObject && (context as any).createTarget
            ? (context as any).createTarget(currentTargetObject, currentTargetObject.tile)
            : currentTargetObject);
        this.retaliateTarget = (state as any).retaliateTargetId === null ? undefined : context.resolveObjectById?.((state as any).retaliateTargetId);
        if ((state as any).currentTargetId !== null && !this.currentTarget && context.strict) {
            throw new Error("Cannot restore attack target: unresolved");
        }
        this.distributedFireHistory.clear();
        for (const entry of (state as any).distributedFireHistory as any[]) {
            const object = context.resolveObjectById?.(entry[0]);
            if (!object && context.strict) throw new Error(`Cannot restore attack history ${entry[0]}: unresolved`);
            if (object && Number.isSafeInteger(entry[1])) this.distributedFireHistory.set(object, entry[1]);
        }
    }
    getHash(): number {
        return fnv32aStrings([
            "AttackTrait",
            this.disabled ? 1 : 0,
            this.attackState,
            this.passiveScanCooldownTicks,
            this.currentTarget?.obj?.id ?? this.currentTarget?.id ?? -1,
            this.retaliateTarget?.id ?? -1,
            ...(this.currentTarget?.getBridgeMode ? [JSON.stringify(targetRef(this.currentTarget,this.attackState===AttackState.JustFired))] : []),
            ...(this.opportunityFireTask ? [JSON.stringify(this.opportunityFireTask.getDeterministicState())] : []),
            ...[...this.distributedFireHistory.entries()].map(([object, tick]) => [object?.id ?? -1, tick]).sort((a, b) => a[0] - b[0]).flat(),
        ]);
    }
    [NotifyTick.onTick](a: any, n: any): void {
        if (!this.isDisabled()) {
            if (this.opportunityFireTask &&
                (!a.unitOrderTrait.hasTasks() ||
                    (a.isUnit() &&
                        !a.unitOrderTrait.getTasks()[0]
                            .preventOpportunityFire) ||
                    (a.unitOrderTrait.getTasks()[0] instanceof AttackTask
                        ? (this.opportunityFireTask = undefined)
                        : this.opportunityFireTask.cancel()),
                    this.opportunityFireTask)) {
                const h = [this.opportunityFireTask];
                this.taskRunner.tick(h, a);
                if (!h.length) {
                    this.opportunityFireTask = undefined;
                }
            }
            if (!this.opportunityFireTask && this.retaliateTarget) {
                const o = this.retaliateTarget;
                this.retaliateTarget = undefined;
                let e;
                if (!a.unitOrderTrait.hasTasks() && n.isValidTarget(o)) {
                    // Keep the same retaliation eligibility used when the
                    // incoming hit reserved this target. Ordinary selection
                    // could silently switch to a prohibited primary weapon.
                    e = this.selectWeaponVersus(a, o, n, false, false, true);
                    if (e) {
                        a.unitOrderTrait.addTask(this.createAttackTask(n, o, o.tile, e, {
                            holdGround: a.rules.movementZone === MovementZone.Fly,
                        }));
                    }
                }
            }
            if (!this.opportunityFireTask &&
                this.shouldPassiveAcquire(a) &&
                // Antares `CanPassiveAquire.Guard` / `CanPassiveAquire.Cloak`
                // suppress the passive acquisition of a human-controlled unit
                // on Guard.
                this.canAresPassivelyAcquire(a)) {
                if (this.passiveScanCooldownTicks > 0) {
                    this.passiveScanCooldownTicks--;
                }
                else {
                    this.passiveScanCooldownTicks = a.guardMode
                        ? n.rules.general.guardAreaTargetingDelay
                        : n.rules.general.normalTargetingDelay;
                    let e = this.selectDefaultWeapon(a);
                    const h = a.unitOrderTrait.hasTasks();
                    let t = undefined;
                    let i;
                    let r;
                    if (!h && a.guardMode && e && a.owner.isCombatant()) {
                        t = a.armedTrait?.computeGuardScanRange(e);
                        i = a.guardArea?.tile;
                        r = 50;
                    }
                    let s = false;
                    if (e) {
                        const o = this.scanForTarget(a, e, n, t, i);
                        if (o.target) {
                            const { target: l, weapon: c } = o;
                            const task = this.createAttackTask(n, l, l.tile, c, {
                                holdGround: h || !a.guardMode,
                                disallowTurning: h,
                                leashTiles: r,
                                passive: true,
                            });
                            if (h) {
                                this.opportunityFireTask = task;
                            }
                            else {
                                a.unitOrderTrait.addTask(task);
                            }
                            s = true;
                            if (!h && a.guardMode && !a.guardArea) {
                                a.guardArea = {
                                    tile: a.tile,
                                    onBridge: !!a.isUnit() && a.onBridge,
                                };
                            }
                            if (s && !h) {
                                a.unitOrderTrait[NotifyTick.onTick](a, n);
                            }
                        }
                    }
                    if (!s && !h && a.secondaryWeapon?.warhead.rules.electricAssault) {
                        e = a.secondaryWeapon;
                        const c = this.scanForTarget(a, e, n, undefined, undefined, true);
                        if (c.target) {
                            const { target: l, weapon: c2 } = c;
                            const task = this.createAttackTask(n, l, l.tile, c2, {
                                passive: true,
                            });
                            a.unitOrderTrait.addTask(task);
                            s = true;
                        }
                    }
                    if (!s && !h && a.guardArea && a.isUnit() && a.moveTrait && !a.moveTrait.isDisabled() && a.guardArea.tile !== a.tile) {
                        a.unitOrderTrait.addTasks(new MoveTask(n, a.guardArea.tile, a.guardArea.onBridge), new CallbackTask(() => {
                            if (![
                                MoveResult.Success,
                                MoveResult.CloseEnough,
                            ].includes(a.moveTrait.lastMoveResult)) {
                                a.resetGuardModeToIdle();
                            }
                            a.guardArea = undefined;
                        }));
                    }
                }
            }
        }
    }
    [NotifyDamage.onDamage](e: any, t: any, i: number, r: any): void {
        if (!this.isDisabled() && !this.retaliateTarget && !this.opportunityFireTask && r && r.obj && r.weapon) {
            if (this.shouldRetaliate(e, t, i, r.obj, r.weapon.warhead)) {
                this.retaliateTarget = r.obj;
            }
        }
    }
    [NotifyTeleport.onBeforeTeleport](e: any, t: any, i: any, r: boolean): void {
        if (!r) {
            this.attackState = AttackState.Idle;
            this.currentTarget = undefined;
            this.retaliateTarget = undefined;
            this.opportunityFireTask = undefined;
        }
    }
    shouldPassiveAcquire(e: any): boolean {
        if ((!e.owner.isCombatant() && e.rules.needsEngineer) ||
            !e.rules.canPassiveAquire ||
            !e.primaryWeapon ||
            (e.ammoTrait && !e.ammoTrait.ammo && e.rules.manualReload &&
                !this.getAvailableWeapons(e, true, false).some(w => weaponHasAmmo(e, w)))) {
            return false;
        }
        if (e.mindControllerTrait?.isAtCapacity()) {
            return false;
        }
        const t = e.rules.opportunityFire ||
            e.openToppedTrait?.hasArmedPassengers() ||
            (e.rules.balloonHover &&
                e.unitOrderTrait.getCurrentTask()?.isAttackMove);
        if (e.isUnit() && t) {
            if (e.unitOrderTrait.hasTasks() &&
                e.unitOrderTrait.getTasks()[0].preventOpportunityFire) {
                return false;
            }
        }
        else if (e.unitOrderTrait.hasTasks()) {
            return false;
        }
        return true;
    }
    shouldRetaliate(e: any, t: any, i: number, r: any, s: any): boolean {
        if (i < 1 ||
            t.areFriendly(e, r) ||
            !e.rules.canRetaliate ||
            !e.primaryWeapon ||
            (e.ammoTrait && !e.ammoTrait.ammo && e.rules.manualReload &&
                !this.getAvailableWeapons(e, true, false).some(w => weaponHasAmmo(e, w))) ||
            s.rules.temporal ||
            s.rules.phobosNonprovocative ||
            r.rules.missileSpawn ||
            e.unitOrderTrait.hasTasks() ||
            !t.isValidTarget(r) ||
            ((r.isInfantry() || r.isVehicle()) &&
                r.disguiseTrait &&
                !e.rules.detectDisguise) ||
            e.mindControllerTrait?.isAtCapacity()) {
            return false;
        }
        const a = this.selectWeaponVersus(e, r, t, false, false, true);
        if (!a) {
            return false;
        }
        const distance = e.isBuilding() || r.isBuilding()
            ? this.rangeHelper.tileDistance(e, r)
            : this.rangeHelper.distance2(e, r) / Coords.LEPTONS_PER_TILE;
        return !(distance > Math.max(a.range, e.sight));
    }
    scanForTarget(e: any, t: any, i: any, r?: number, s?: any, a: boolean = false): {
        target?: any;
        weapon?: any;
    } {
        let n: {
            target?: any;
            weapon?: any;
        } = {};
        let o = Number.NEGATIVE_INFINITY;
        const l = this.getAvailableWeapons(e, true, false);
        const c = r ??
            (e.rules.guardRange || t.range) +
                1 +
                3 +
                i.rules.elevationModel.bonusCap +
                (t.projectileRules.isAntiAir ? e.rules.airRangeBonus : 0);
        for (const d of this.scanTechnosAround(e, c, i)) {
            const u = this.selectWeaponFromList(e, d, d.tile, l, i, false, true, true);
            if (u &&
                this.canPassiveAcquire(d, i, e, u) &&
                i.isValidTarget(d) &&
                (r
                    ? this.rangeHelper.isInRange(e, d, u.minRange, r, u.rules.cellRangefinding) &&
                        (!s || this.rangeHelper.isInRange2(s, d, 0, r))
                    : this.rangeHelper.isInWeaponRange(e, d, u, i.rules)) &&
                (a || this.losHelper.hasLineOfSight(e, d, u))) {
                let h = this.rangeHelper.distance3(e, d) /
                    Coords.LEPTONS_PER_TILE;
                h = this.computeThreat(d, e, u, h, i.rules.general.threat);
                if (h > o) {
                    n = { target: d, weapon: u } as any;
                    o = h;
                }
            }
        }
        if (n.target && e.rules.distributedFire) {
            this.updateDistributedFireHistory(n as any);
        }
        return n;
    }
    scanTechnosAround(e: any, t: number, i: any): any[] {
        const r = e.getFoundation();
        const s = new Vector2(e.tile.rx, e.tile.ry);
        const a = new Vector2(e.tile.rx + r.width - 1, e.tile.ry + r.height - 1);
        s.addScalar(-t);
        a.addScalar(t);
        const box = new Box2(s, a);
        return i.map.technosByTile.queryRange(box);
    }
    private allowsOrdinaryCivilianEnemyAcquisition(target: any, game: any, source: any, weapon: any): boolean {
        // Ares 0.7 CivilianEnemy changes multiplayer passive-house neutrality
        // for auto-acquisition only, not the house, diplomacy or damage policy.
        // Qualify a plain human idle ground guard and a plain neutral infantry
        // target; retain other profiles, campaign, AI and special routes.
        const r = target?.rules, s = source?.rules, w = weapon?.rules;
        const p = weapon?.projectileRules, h = weapon?.warhead?.rules;
        return game?.campaignMode === false && game.rules?.npatchEdition === "none" &&
            game.rules.phobosEdition === "none" &&
            target.owner?.isNeutral === true && target.owner.country?.isMultiplayerPassive === true &&
            isAresCivilianEnemy(r) && typeof r.ini?.get("CivilianEnemy") === "string" &&
            target.isInfantry?.() === true && target.isSpawned === true && !target.isDestroyed && !target.isDisposed &&
            !target.limboData && !target.onBridge && target.zone === ZoneType.Ground &&
            r.locomotor === LocomotorType.Infantry && r.movementZone === MovementZone.Infantry && r.speedType === SpeedType.Foot &&
            target.stance !== StanceType.Paradrop && target.stance !== StanceType.Deployed && target.stance !== StanceType.Cheer &&
            !r.naval && !r.consideredAircraft && !r.balloonHover && !r.teleporter && !r.deployer &&
            !r.engineer && !r.agent && !r.infiltrate && !r.occupier && !r.c4 && !r.harvester &&
            source?.isVehicle?.() === true && source.owner?.isAi === false && source.owner.isCombatant?.() === true &&
            source.isSpawned === true && !source.isDestroyed && !source.isDisposed && !source.limboData &&
            source.zone === ZoneType.Ground && !source.onBridge && !source.guardMode &&
            source.unitOrderTrait?.hasTasks?.() === false &&
            s.locomotor === LocomotorType.Vehicle && s.movementZone === MovementZone.Normal && s.speedType === SpeedType.Track &&
            !s.naval && !s.organic && !s.consideredAircraft && !s.balloonHover && !s.teleporter &&
            !s.deployer && !s.deployFire && !s.isDesolator && !s.isGattling && !s.weaponCount &&
            !s.gunner && !s.openTopped && !source.transportTrait && !source.gunnerTrait &&
            weapon === source.primaryWeapon && !source.secondaryWeapon && !source.ammoTrait &&
            Number.isFinite(w?.damage) && w.damage > 0 && w.burst === 1 &&
            !w.areaFire && !w.limboLaunch && !w.spawner && !w.suicide && !w.isSonic && !w.isLaser &&
            !w.isMagBeam && !w.isRadBeam && !w.isElectricBolt && !w.ambientDamage && !w.radLevel && !w.aresChronoPrison &&
            w.aresApplyDamage !== false && !w.useFireParticles && !w.useSparkParticles &&
            !s.cloakable && !source.cloakableTrait &&
            p?.inviso === true && p.isAntiGround === true && !p.isAntiAir && !p.arcing &&
            !p.airburst && !p.splits && !p.shrapnelCount &&
            !!h && h.cellSpread === 0 && !h.temporal && !h.mindControl && !h.ivanBomb && !h.bombDisarm &&
            !h.airstrike && !h.psychedelic && !h.electricAssault && !h.nukeMaker && !h.parasite &&
            !h.isLocomotor && !h.makesDisguise && !h.aresAttachEffect && !h.radiation && !h.emEffect &&
            !h.empDuration && !h.ironCurtainDuration && !h.paralyzes && !h.causesDelayKill &&
            !h.relativeDamage && !h.relativeDamageInfantry && !h.preImpactAnim;
    }
    canPassiveAcquire(e: any, t: any, source?: any, weapon?: any): boolean {
        // Preserve non-neutral CivilianEnemy behavior. Only the narrow
        // documented multiplayer passive-house override may bypass neutrality.
        const civilian = e.rules.civilian && !isAresCivilianEnemy(e.rules);
        const neutral = e.owner.isNeutral && !this.allowsOrdinaryCivilianEnemyAcquisition(e, t, source, weapon);
        return (!neutral &&
            !civilian &&
            !e.rules.insignificant &&
            (e.rules.threatPosed > 1 ||
                (e.rules.specialThreatValue > 0 && !e.isBuilding()) ||
                e.rules.harvester ||
                e.name === t.rules.general.paradrop.paradropPlane));
    }
    /**
     * Antares `CanPassiveAquire.Guard` and `CanPassiveAquire.Cloak`
     * (src/Ext/Techno/Hooks.cpp, FootClass_SelectAutoTarget_Cloaked):
     *
     *  - with `CanPassiveAquire.Guard=no` a human-controlled unit on Guard
     *    does not acquire a target at all,
     *  - with `CanPassiveAquire.Cloak=no` it does not acquire a target while
     *    it is able to cloak.
     *
     * The gate only applies to human-controlled units on Guard; the AI and
     * units on other missions are unaffected.
     */
    canAresPassivelyAcquire(e: any): boolean {
        const rules = e.rules?.aresUnit?.passiveAcquire;
        if (!rules) {
            return true;
        }
        // Player represents remote human commanders as well as the local
        // one. IsControlledByHuman is a native API, not an engine method.
        if (!e.isUnit() || e.owner.isAi || !e.owner.isCombatant()) return true;
        // guardMode=true is *area guard* here. While an explicit task is
        // running (including opportunity fire on the move) this is not
        // the ordinary idle Guard mission targeted by the Ares hook.
        if (e.guardMode || e.unitOrderTrait.hasTasks()) return true;
        if (!rules.guard) return false;
        if (!rules.cloak && (e.cloakableTrait?.isCloakable() ||
            e.veteranTrait?.hasVeteranAbility(VeteranAbility.CLOAK))) return false;
        return true;
    }
    computeThreat(e: any, t: any, i: any, r: number, s: any): number {
        let n = [e.primaryWeapon, e.secondaryWeapon]
            .filter(isNotNullOrUndefined)
            .map((e) => e.warhead.rules.verses.get(this.effectiveArmor(e.warhead.rules, t)) ?? 0)
            .reduce((e, t) => Math.max(e, t), 0) *
            s.targetEffectivenessCoefficientDefault;
        if (e.attackTrait?.currentTarget?.obj === t) {
            n *= -1;
        }
        n +=
            e.rules.specialThreatValue *
                s.targetSpecialThreatCoefficientDefault;
        n +=
            (i.warhead.rules.verses.get(this.effectiveArmor(i.warhead.rules, e)) ?? 0) *
                s.myEffectivenessCoefficientDefault;
        n +=
            (e.healthTrait.health / 100) *
                s.targetStrengthCoefficientDefault;
        n += r * s.targetDistanceCoefficientDefault;
        n += 1e5;
        if (t.rules.vhpScan !== VhpScan.None) {
            const a = e.healthTrait.getProjectedHitPoints();
            if (t.rules.vhpScan === VhpScan.Strong) {
                if (a <= 0) {
                    n = Number.NEGATIVE_INFINITY;
                }
            }
            else if (t.rules.vhpScan === VhpScan.Normal) {
                if (a <= 0) {
                    n /= 2;
                }
                else if (a <= e.healthTrait.maxHitPoints / 2) {
                    n *= 2;
                }
            }
        }
        if (t.rules.distributedFire) {
            n -= 1e6 * (this.distributedFireHistory.get(e) ?? 0);
        }
        return n;
    }
    updateDistributedFireHistory(e: {
        target: any;
        weapon: any;
    }): void {
        if (this.distributedFireHistory.get(e.target) !== 50) {
            for (const [t, i] of this.distributedFireHistory) {
                const newValue = i - 1;
                if (newValue <= 0) {
                    this.distributedFireHistory.delete(t);
                }
                else {
                    this.distributedFireHistory.set(t, newValue);
                }
            }
            this.distributedFireHistory.set(e.target, 50);
        }
    }
    dispose(): void {
        this.distributedFireHistory.clear();
    }
}
