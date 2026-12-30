import { fnv32aStrings } from "@/util/math";
import { ObjectCloakChangeEvent } from "@/game/event/ObjectCloakChangeEvent";
import { GameSpeed } from "@/game/GameSpeed";
import { NotifyDamage, type DamageNotificationPolicy } from "@/game/gameobject/trait/interface/NotifyDamage";
import { NotifySpawn } from "@/game/gameobject/trait/interface/NotifySpawn";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import type { AresCloakRules } from "@/extensions/ares/AresTechnoUnitRules";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";
import { VeteranAbility } from "@/game/gameobject/unit/VeteranAbility";
export class CloakableTrait {
    readonly deterministicStateKey: string = "CloakableTrait";
    private gameObject: any;
    private cloakDelayMinutes: number;
    private readonly initiallyCloakable: boolean;
    private aresAttachEffectSource = false;
    private isActive: boolean;
    private cooldownTicks: number;
    /**
     * Ares keeps a separate CloakSkipTimer for effects such as SonarPulse.
     * Keep that timer separate from the ordinary cloak cooldown so repeated
     * detection effects cannot accidentally shorten an existing suppression.
     */
    private cloakSkipTicks: number;
    /**
     * Antares `Cloakable.*` rules. Absent when the type authors none of
     * them, in which case the retail behaviour applies unchanged.
     */
    private aresRules?: AresCloakRules;
    /**
     * Number of cloak stages this unit uses. Antares `Cloakable.Stages`
     * overrides the global `CloakingStages` value.
     */
    private aresStages?: number;
    constructor(
        gameObject: any,
        cloakDelayMinutes: number,
        initiallyCloakable = true,
        aresRules?: AresCloakRules,
        aresStages?: number,
    ) {
        this.gameObject = gameObject;
        this.cloakDelayMinutes = cloakDelayMinutes;
        this.initiallyCloakable = initiallyCloakable;
        this.aresRules = aresRules;
        this.aresStages = aresStages;
        this.isActive = false;
        this.cloakSkipTicks = 0;
        this.resetCloakCooldown();
    }
    isCloaked(): boolean {
        return this.isActive;
    }
    /** Whether the object currently has any source that grants cloaking. */
    isCloakable(): boolean {
        // Antares `Cloakable.Allowed=no` removes the type's own ability to
        // cloak entirely, but it does not remove a temporary cloaking source
        // such as an AttachEffect.
        if (this.aresRules && !this.aresRules.allowed && !this.aresAttachEffectSource) {
            return false;
        }
        return this.initiallyCloakable || this.aresAttachEffectSource;
    }
    /**
     * Antares `Cloakable.Stages` overrides the number of discrete stages the
     * cloaking animation uses. Undefined means the global value applies.
     */
    getCloakStages(fallback: number): number {
        if (this.aresStages !== undefined && Number.isFinite(this.aresStages) && this.aresStages > 0) {
            return Math.trunc(this.aresStages);
        }
        return fallback;
    }
    /** Antares `CloakSound`: the sound played when the unit cloaks. */
    getCloakSound(): string | undefined {
        return this.aresRules?.cloakSound;
    }
    /** Antares `DecloakSound`: the sound played when the unit decloaks. */
    getDecloakSound(): string | undefined {
        return this.aresRules?.decloakSound;
    }
    /**
     * Antares `CanSelfCloakNow` (src/Ext/Techno/Body.cpp):
     *
     *  - a building with `Cloakable.Powered=yes` may only cloak while it
     *    has power,
     *  - an infantry unit with `Cloakable.Deployed=yes` may only cloak while
     *    it is deployed.
     */
    canSelfCloakNow(): boolean {
        const rules = this.aresRules;
        if (!rules) {
            return true;
        }
        const target = this.gameObject;
        if (rules.powered && target.isBuilding?.() === true) {
            if (target.poweredTrait && !target.poweredTrait.isPoweredOn()) {
                return false;
            }
        }
        if (rules.deployed && target.isInfantry?.() === true) {
            if (!target.deployerTrait?.isDeployed?.()) {
                return false;
            }
        }
        return true;
    }
    /**
     * Ares AttachEffect.Cloakable is a temporary capability, not a second
     * permanent Cloakable=yes flag.  Keep it as an independent source so an
     * effect can expire without removing a unit's original or veteran cloak.
     */
    setAresAttachEffectSource(enabled: boolean, context?: any): void {
        const next = enabled === true;
        if (next === this.aresAttachEffectSource) return;
        const wasCloaked = this.isActive;
        this.aresAttachEffectSource = next;
        if (next) {
            this.resetCloakCooldown();
        }
        else if (wasCloaked && !this.isCloakable()) {
            this.uncloak(context);
        }
    }
    uncloak(context: any): void {
        const wasActive = this.isActive;
        this.resetCloakCooldown();
        if (wasActive) {
            this.isActive = false;
            context?.events?.dispatch?.(new ObjectCloakChangeEvent(this.gameObject));
        }
    }
    /**
     * Force detection and prevent recloaking for at least `durationTicks`.
     *
     * This is intentionally generic rather than SonarPulse-specific.  The
     * Antares runtime starts CloakSkipTimer with the maximum of the existing
     * timer and the effect delay, so this method preserves the longest active
     * suppression while retaining the normal cloak cooldown as a second gate.
     */
    forceUncloak(context: any, durationTicks: number): void {
        const duration = Math.max(0, Math.floor(Number.isFinite(durationTicks) ? durationTicks : 0));
        this.cloakSkipTicks = Math.max(this.cloakSkipTicks, duration);
        this.resetCloakCooldown();
        const wasActive = this.isActive;
        if (wasActive) {
            this.isActive = false;
            context.events.dispatch(new ObjectCloakChangeEvent(this.gameObject));
        }
    }
    /**
     * The trait's contribution to the lockstep fingerprint.
     *
     * Whether a unit is cloaked decides what the enemy can see and shoot at,
     * and the cooldown decides when it may cloak again, so two clients that
     * disagree about them see different worlds.
     */
    getHash(): number {
        return fnv32aStrings([
            "CloakableTrait",
            this.isActive ? 1 : 0,
            this.cooldownTicks,
            this.cloakSkipTicks,
            this.aresAttachEffectSource ? 1 : 0,
        ]);
    }
    captureState(): Record<string, unknown> {
        return {
            version: 1,
            active: this.isActive,
            cooldownTicks: this.cooldownTicks,
            cloakSkipTicks: this.cloakSkipTicks,
            aresAttachEffectSource: this.aresAttachEffectSource,
        };
    }
    restoreState(state: unknown): void {
        if (!state || typeof state !== "object" || (state as any).version !== 1 ||
            typeof (state as any).active !== "boolean" || !Number.isSafeInteger((state as any).cooldownTicks) ||
            !Number.isSafeInteger((state as any).cloakSkipTicks) || typeof (state as any).aresAttachEffectSource !== "boolean") {
            throw new Error("Invalid cloak state");
        }
        this.isActive = (state as any).active;
        this.cooldownTicks = (state as any).cooldownTicks;
        this.cloakSkipTicks = (state as any).cloakSkipTicks;
        this.aresAttachEffectSource = (state as any).aresAttachEffectSource;
    }
    getCloakSkipTimeLeft(): number {
        return this.cloakSkipTicks;
    }
    resetCloakCooldown(): void {
        this.cooldownTicks = Math.floor(60 * this.cloakDelayMinutes * GameSpeed.BASE_TICKS_PER_SECOND);
    }
    [NotifySpawn.onSpawn](target: any, context: any): void {
        this.cloakSkipTicks = 0;
        this.resetCloakCooldown();
    }
    [NotifyTick.onTick](target: any, context: any): void {
        if (this.cooldownTicks > 0) {
            this.cooldownTicks--;
        }
        if (this.cloakSkipTicks > 0) {
            this.cloakSkipTicks--;
        }
        // Ares self-cloak state gates also invalidate an already active
        // cloak. Keep the existing acquire gate and temporary AttachEffect
        // source behavior, and do not change selected alternate extensions.
        const ordinaryProfile = context?.rules?.npatchEdition === "none" &&
            context.rules.phobosEdition === "none";
        if (ordinaryProfile && this.isActive && this.initiallyCloakable &&
            !this.aresAttachEffectSource && target.rules?.cloakable === true &&
            !target.veteranTrait?.hasVeteranAbility?.(VeteranAbility.CLOAK) &&
            ((this.aresRules?.powered === true && target.isBuilding?.() === true &&
                target.rules.powered === true && !target.rules.needsEngineer &&
                target.poweredTrait && !target.empTrait?.isUnderEMP?.() &&
                !target.poweredTrait.isPoweredOn()) ||
            (this.aresRules?.deployed === true && target.isInfantry?.() === true &&
                target.rules.deployer === true && target.deployerTrait &&
                !target.deployerTrait.isDeployed()))) {
            this.uncloak(context);
        }
        // Restored CloakStop is limited to the type's own ordinary ground
        // Drive cloak. Veteran CLOAK, temporary effects and special movement
        // are distinct sources/routes and retain the previous behavior.
        const r = target.rules;
        const convert = r?.aresAntaresType?.convert;
        const cloakStopBlocked = ordinaryProfile && this.initiallyCloakable &&
            !this.aresAttachEffectSource && r?.aresCloakStop === true && r.cloakable === true &&
            target.isVehicle?.() === true && target.zone === ZoneType.Ground && !target.onBridge &&
            r.locomotor === LocomotorType.Vehicle && r.movementZone === MovementZone.Normal &&
            [SpeedType.Track, SpeedType.Wheel].includes(r.speedType) &&
            !r.naval && !r.consideredAircraft && !r.balloonHover && !r.deployer && !r.deploysInto &&
            !convert?.deploy && !convert?.water && !convert?.land && !convert?.script && !target.transportTrait &&
            !target.veteranTrait?.hasVeteranAbility?.(VeteranAbility.CLOAK) &&
            target.moveTrait?.isMoving?.() === true;
        if (this.isActive && cloakStopBlocked) this.uncloak(context);
        if (this.cooldownTicks <= 0 &&
            this.cloakSkipTicks <= 0 &&
            !cloakStopBlocked &&
            this.isCloakable() &&
            this.canSelfCloakNow() &&
            !this.isActive &&
            !(target.isVehicle() &&
                target.submergibleTrait &&
                !target.submergibleTrait.isSubmerged()) &&
            !target.temporalTrait.getTarget() &&
            !(target.operatorTrait?.isOffline?.() === true)) {
            this.isActive = true;
            context.events.dispatch(new ObjectCloakChangeEvent(this.gameObject));
        }
    }
    [NotifyDamage.onDamage](target: any, context: any, _damage?: number, _source?: any, policy?:DamageNotificationPolicy): void {
        // Phobos DecloakDamagedTargets=no skips only this receive-damage
        // Uncloak call, including its ordinary cooldown reset.
        if (!policy?.skipDecloak) this.uncloak(context);
    }
    dispose(): void {
        this.gameObject = undefined;
    }
}
