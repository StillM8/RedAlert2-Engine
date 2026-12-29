import { LocomotorType } from "@/game/type/LocomotorType";
import { Coords } from "@/game/Coords";
import { NpatchParasiteFallTask } from "@/game/gameobject/task/NpatchParasiteFallTask";
import { TaskRunner } from "@/game/gameobject/task/system/TaskRunner";
import { fnv32aStrings } from "@/util/math";
import { DeathType } from '../common/DeathType';
import { ZoneType } from '../unit/ZoneType';
import { ROCKING_TICKS } from '../Vehicle';
import { NotifyAttack } from './interface/NotifyAttack';
import { NotifyDestroy } from './interface/NotifyDestroy';
import { NotifyHeal } from './interface/NotifyHeal';
import { NotifyDamage } from './interface/NotifyDamage';
import { NotifyTeleport } from './interface/NotifyTeleport';
import { NotifyTick } from './interface/NotifyTick';
import { WaitMinutesTask } from '../task/system/WaitMinutesTask';
import { GameSpeed } from '../../GameSpeed';
import { RadialTileFinder } from '../../map/tileFinder/RadialTileFinder';
import { AttackTask } from '../task/AttackTask';
const getRockingTicks = (): number => ROCKING_TICKS + 2;
export class ParasiteableTrait implements NotifyTick, NotifyHeal, NotifyDamage, NotifyAttack, NotifyDestroy, NotifyTeleport {
    readonly deterministicStateKey: string = "ParasiteableTrait";
    private gameObject: any;
    private beingBoarded: boolean = false;
    private parasite?: any;
    private parasiteWeapon?: any;
    private damageTickCooldown: number = 0;
    private lastExternalDamageInflicted?: number;
    private lastExternalDamageTick?: number;
    constructor(gameObject: any) {
        this.gameObject = gameObject;
    }
    infest(parasite: any, weapon: any): void {
        this.beingBoarded = false;
        this.parasite = parasite;
        this.parasiteWeapon = weapon;
        this.damageTickCooldown = parasite.rules.organic ? getRockingTicks() : 0;
        this.lastExternalDamageInflicted = undefined;
        this.lastExternalDamageTick = undefined;
        if (weapon.warhead.rules.paralyzes) {
            this.gameObject.moveTrait.setDisabled(true);
        }
    }
    /**
     * The trait's contribution to the lockstep fingerprint.
     *
     * The board state and the damage cooldown decide who the unit is
     * fighting and how often it takes the parasite's damage, so two clients
     * that disagree about them fight differently.
     */
    getHash(): number {
        return fnv32aStrings([
            "ParasiteableTrait",
            this.beingBoarded ? 1 : 0,
            this.parasite?.id ?? -1,
            this.damageTickCooldown,
            this.lastExternalDamageTick ?? -1,
        ]);
    }
    captureState(): Record<string, unknown> {
        return {
            version: 1,
            beingBoarded: this.beingBoarded,
            parasiteId: this.parasite?.id ?? null,
            weaponName: this.parasiteWeapon?.rules?.name ?? null,
            weaponType: this.parasiteWeapon?.type ?? null,
            damageTickCooldown: this.damageTickCooldown,
            lastExternalDamageInflicted: this.lastExternalDamageInflicted ?? null,
            lastExternalDamageTick: this.lastExternalDamageTick ?? null,
        };
    }
    restoreState(state: any, context: { resolveObjectById?: (id: number) => any; strict?: boolean } = {}): void {
        if (!state || state.version !== 1 || typeof state.beingBoarded !== "boolean" ||
            !Number.isSafeInteger(state.damageTickCooldown) || state.damageTickCooldown < 0) {
            throw new Error("Invalid parasiteable state");
        }
        const parasite = state.parasiteId === null ? undefined : context.resolveObjectById?.(state.parasiteId);
        if (state.parasiteId !== null && !parasite && context.strict) {
            throw new Error("Cannot restore parasite: unresolved");
        }
        const weapon = parasite && state.weaponName
            ? [parasite.primaryWeapon, parasite.secondaryWeapon, parasite.deathWeapon]
                .find((candidate: any) => candidate?.rules?.name === state.weaponName)
            : undefined;
        if (state.weaponName && !weapon && context.strict) {
            throw new Error("Cannot restore parasite weapon: unresolved");
        }
        this.uninfest();
        this.beingBoarded = state.beingBoarded;
        this.parasite = parasite;
        this.parasiteWeapon = weapon;
        this.damageTickCooldown = state.damageTickCooldown;
        this.lastExternalDamageInflicted = state.lastExternalDamageInflicted ?? undefined;
        this.lastExternalDamageTick = state.lastExternalDamageTick ?? undefined;
        if (weapon?.warhead.rules.paralyzes) this.gameObject.moveTrait.setDisabled(true);
    }
    isInfested(): boolean {
        return (!(!this.parasite || this.parasite.isDestroyed)) || this.beingBoarded;
    }
    isParalyzed(): boolean {
        return !!this.parasiteWeapon?.warhead.rules.paralyzes;
    }
    uninfest(): void {
        if (this.parasite) {
            if (this.parasiteWeapon.warhead.rules.paralyzes &&
                !this.gameObject.robotControlTrait?.isOffline() &&
                !this.gameObject.operatorTrait?.isOffline()) {
                this.gameObject.moveTrait.setDisabled(false);
            }
            this.parasite = undefined;
            this.parasiteWeapon = undefined;
        }
    }
    getParasite(): any {
        return this.parasite;
    }
    [NotifyTick.onTick](target: any, gameState: any): void {
        if (!this.parasite)
            return;
        if (this.parasite.isDestroyed) {
            this.uninfest();
            return;
        }
        if (this.damageTickCooldown > 0) {
            this.damageTickCooldown--;
            return;
        }
        const weapon = this.parasiteWeapon;
        this.damageTickCooldown = this.parasite.rules.organic
            ? getRockingTicks()
            : weapon.getCooldownTicks();
        let damage = weapon.rules.damage;
        if (this.parasite.veteranTrait) {
            damage *= this.parasite.veteranTrait.getVeteranDamageMultiplier();
        }
        let computedDamage = weapon.warhead.computeDamage(damage, target, gameState);
        if (this.canBeCulled(target, this.parasite, weapon, gameState)) {
            computedDamage = target.healthTrait.getHitPoints();
        }
        weapon.warhead.inflictDamage(computedDamage, target, {
            player: this.parasite.owner,
            obj: this.parasite,
            weapon: weapon,
        }, gameState);
        if (target.isCrashing) {
            this.parasiteWeapon.expireCooldown();
            if (!this.ejectNpatchFallingParasite(target, gameState))
                this.evictOrDestroyParasite(target, gameState);
        }
        else if (!target.isDestroyed &&
            target.isVehicle() &&
            target.zone !== ZoneType.Air &&
            weapon.warhead.rules.rocker) {
            target.applyRocking(90 * (gameState.generateRandom() >= 0.5 ? 1 : -1), 1);
        }
    }
    private canBeCulled(target: any, parasite: any, weapon: any, gameState: any): boolean {
        if (!weapon.warhead.rules.culling)
            return false;
        const audioVisual = gameState.rules.audioVisual;
        const threshold = parasite.veteranTrait?.isElite()
            ? audioVisual.conditionYellow
            : audioVisual.conditionRed;
        return target.healthTrait.health <= 100 * threshold;
    }
    [NotifyHeal.onHeal](target: any, gameState: any, amount: number, healer: any, options?:{skipParasiteRemoval?:boolean}): void {
        if (options?.skipParasiteRemoval || !this.parasite ||
            this.parasite.isDestroyed ||
            healer === target ||
            (target.isAircraft() && healer?.rules.unitReload)) {
            return;
        }
        this.removeByWarhead(target,gameState,healer);
    }
    /** Reuse existing infestation cleanup, independently of any HP repair.
     * This is also the ordinary heal behavior when no Phobos override exists. */
    removeByWarhead(target:any,gameState:any,healer?:any):void{
        if(!this.parasite || this.parasite.isDestroyed)return;
        if (this.parasite.rules.organic) {
            const parasite = this.parasite;
            this.evictOrDestroyParasite(target, gameState);
            this.stunParasite(parasite, gameState);
        }
        else {
            this.destroyParasite(healer ? { player: healer.owner, obj: healer } : undefined,gameState);
        }
    }
    [NotifyDamage.onDamage](target: any, gameState: any, damage: number, attacker: any): void {
        if (attacker?.obj !== this.parasite) {
            this.lastExternalDamageInflicted = damage;
            this.lastExternalDamageTick = gameState.currentTick;
        }
    }
    [NotifyAttack.onAttack](target: any, attacker: any, gameState: any): void {
        if (!this.parasite ||
            this.parasite.isDestroyed ||
            !attacker?.weapon?.warhead.rules.sonic) {
            return;
        }
        const parasite = this.parasite;
        this.evictOrDestroyParasite(target, gameState);
        this.stunParasite(parasite, gameState);
        const warhead = attacker.weapon.warhead;
        if (warhead.canDamage(parasite, parasite.tile, parasite.zone)) {
            const damage = warhead.computeDamage(attacker.weapon.rules.damage, parasite, gameState);
            warhead.inflictDamage(damage, parasite, attacker, gameState);
        }
        const currentTask = attacker.obj?.unitOrderTrait.getCurrentTask();
        if (currentTask instanceof AttackTask &&
            currentTask.getWeapon().warhead.rules.sonic) {
            currentTask.cancel();
        }
    }
    [NotifyDestroy.onDestroy](target: any, gameState: any, destroyer: any, forced: boolean): void {
        if (!this.parasite || this.parasite.isDestroyed)
            return;
        if (forced ||
            (!this.parasite.invulnerableTrait.isActive() &&
                this.shouldSupressParasite(gameState, this.parasite, destroyer))) {
            this.parasite.deathType = DeathType.None;
            gameState.destroyObject(this.parasite, destroyer, forced);
            this.uninfest();
        }
        else {
            this.parasiteWeapon.expireCooldown();
            this.evictOrDestroyParasite(target, gameState);
        }
    }
    private shouldSupressParasite(gameState: any, parasite: any, destroyer: any): boolean {
        return destroyer?.obj !== parasite ||
            (this.lastExternalDamageInflicted &&
                this.lastExternalDamageInflicted > parasite.rules.suppressionThreshold &&
                gameState.currentTick - this.lastExternalDamageTick! <
                    2 * this.lastExternalDamageInflicted);
    }
    [NotifyTeleport.onBeforeTeleport](target: any, gameState: any, fromTile: any, toTile: any): void {
        if (!fromTile || !toTile || !this.parasite || this.parasite.isDestroyed)
            return;
        this.parasiteWeapon.expireCooldown();
        const parasite = this.parasite;
        this.evictOrDestroyParasite(target, gameState, true);
        if (!parasite.isDestroyed) {
            this.stunParasite(parasite, gameState);
        }
    }
    private stunParasite(parasite: any, gameState: any): void {
        parasite.unitOrderTrait.addTaskToFront(new WaitMinutesTask(10 / 60).setCancellable(false));
        if (parasite.isVehicle() && parasite.submergibleTrait) {
            parasite.submergibleTrait.emerge(parasite, gameState);
            parasite.cloakableTrait?.uncloak(gameState);
            parasite.submergibleTrait.setCooldown(10 * GameSpeed.BASE_TICKS_PER_SECOND);
        }
    }
    private ejectNpatchFallingParasite(host: any, gameState: any): boolean {
        const parasite = this.parasite;
        const rate = Math.abs(gameState.rules?.general?.noParachuteMaxFallRate);
        const fallRules = parasite?.rules?.aresUnit?.fallRate;
        // Only the actual fatal parasite tick on an airborne, crashing
        // helicopter carrying a mechanical vehicle parasite. Other ejection
        // causes retain the existing suppression/teleport/repair paths. Limit
        // this initial candidate to ordinary flat ground without bridges.
        if (gameState.rules?.npatchEdition !== "extended-169" ||
            host.isAircraft?.() !== true || !host.isCrashing || host.zone !== ZoneType.Air ||
            !host.rules.landable || host.rules.airportBound || host.rules.spawned || host.rules.missileSpawn ||
            host.rules.locomotor !== LocomotorType.Aircraft ||
            !host.tile || host.tile.rampType !== 0 || host.tile.onBridgeLandType ||
            gameState.map.getTileZone(host.tile, true) !== ZoneType.Ground ||
            parasite?.isVehicle?.() !== true || parasite.rules.organic ||
            parasite.rules.locomotor !== LocomotorType.Vehicle ||
            (fallRules && (fallRules.noParachute !== 1 || fallRules.noParachuteMax !== undefined)) ||
            parasite.isDestroyed || parasite.isDisposed || parasite.isSpawned || !parasite.limboData ||
            !Number.isFinite(rate) || rate <= 0) return false;
        const height = host.position.worldPosition.y;
        if (!Number.isFinite(height) || height <= Coords.tileHeightToWorld(host.tile.z)) return false;
        parasite.onBridge = false;
        parasite.zone = ZoneType.Air;
        parasite.position.subCell = 0;
        parasite.position.setAbsoluteElevationWorld(height);
        parasite.unitOrderTrait.clearOrders();
        parasite.unitOrderTrait.cancelAllTasks();
        const fall = new NpatchParasiteFallTask(gameState, rate);
        // Initialize before making the falling parasite selectable. A regular
        // next-turn replacement order removes all not-started tasks, even an
        // uncancellable one; the real running fall must not be discarded.
        new TaskRunner().startTask(fall, parasite);
        parasite.unitOrderTrait.addTaskToFront(fall);
        gameState.unlimboObject(parasite, host.tile, true);
        this.uninfest();
        return true;
    }

    private evictOrDestroyParasite(host: any, gameState: any, teleporting: boolean = false): void {
        if (!this.parasite || this.parasite.isDestroyed)
            return;
        const canEvict = gameState.map.terrain.getPassableSpeed(host.tile, this.parasite.rules.speedType, this.parasite.isInfantry(), host.onBridge) || gameState.map.getObjectsOnTile(host.tile).find((obj: any) => obj.isBuilding());
        if (canEvict) {
            let targetTile = host.tile;
            let onBridge = host.onBridge;
            if ((!teleporting && !host.isDestroyed) || this.parasite.rules.organic) {
                const tileFinder = new RadialTileFinder(gameState.map.tiles, gameState.map.mapBounds, targetTile, { width: 1, height: 1 }, 1, 1, (tile: any) => gameState.map.terrain.getPassableSpeed(tile, this.parasite.rules.speedType, this.parasite.isInfantry(), onBridge) > 0 &&
                    !gameState.map.terrain.findObstacles({ tile, onBridge }, this.parasite).length);
                const foundTile = tileFinder.getNextTile();
                if (!foundTile) {
                    this.parasite.deathType = DeathType.None;
                    gameState.destroyObject(this.parasite, {
                        player: host.owner,
                        obj: host,
                    });
                    this.uninfest();
                    return;
                }
                targetTile = foundTile;
            }
            this.parasite.onBridge = onBridge;
            this.parasite.position.subCell = this.parasite.isInfantry()
                ? host.position.subCell
                : 0;
            this.parasite.zone = gameState.map.getTileZone(targetTile, !onBridge);
            this.parasite.position.tileElevation = onBridge
                ? gameState.map.tileOccupation.getBridgeOnTile(targetTile).tileElevation
                : 0;
            this.parasite.resetGuardModeToIdle();
            gameState.unlimboObject(this.parasite, targetTile, true);
        }
        else {
            this.parasite.deathType = DeathType.None;
            gameState.destroyObject(this.parasite, {
                player: host.owner,
                obj: host,
            });
        }
        this.uninfest();
    }
    destroyParasite(destroyer: any, gameState: any): void {
        if (this.parasite) {
            this.parasite.deathType = DeathType.None;
            gameState.destroyObject(this.parasite, destroyer);
            this.uninfest();
        }
    }
    dispose(): void {
        this.gameObject = undefined;
    }
}
