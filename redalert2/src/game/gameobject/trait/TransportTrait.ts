import { shouldDestroyYrOrdinaryNavalCargo } from "@/game/rules/YrOrdinaryNavalCargoDeathPolicy";
import { LocomotorType } from "@/game/type/LocomotorType";
import { DeathType } from "@/game/gameobject/common/DeathType";
import { fnv32aStrings } from '@/util/math';
import { NotifyDestroy } from './interface/NotifyDestroy';
import { NotifyCrash } from './interface/NotifyCrash';
import { ScatterTask } from '../task/ScatterTask';
import { ParadropTask } from '../task/ParadropTask';
import { LeaveTransportEvent } from '@/game/event/LeaveTransportEvent';
import { NotifyTick } from './interface/NotifyTick';
import { ZoneType } from '../unit/ZoneType';
import { GameObject } from '../GameObject';
import { Infantry } from '../Infantry';
import { StanceType } from '../infantry/StanceType';
import { World } from '@/game/World';
import {
    getAresPassengerCapacityCost,
    getAresPassengerRules,
    isAresPassengerTypeAllowed,
} from '@/extensions/ares/AresPassengers';
import {
    getAresSurvivorPassengerChance,
    shouldAresPassengerSurvive,
} from '@/extensions/ares/AresSurvivors';

export interface TransportTraitOptions {
    /** Whether ordinary player-issued boarding may target this hold. */
    manualEntry?: boolean;
    /** Whether ordinary player-issued evacuation/deploy may empty this hold. */
    manualUnload?: boolean;
}

export const TRANSPORT_STATE_VERSION = 1 as const;

export interface TransportTraitState {
    readonly version: typeof TRANSPORT_STATE_VERSION;
    readonly heldUnitIds: readonly number[];
    readonly loadQueueUnitIds: readonly number[];
    readonly crashPassengersResolved: boolean;
}

export interface TransportRestoreContext {
    resolveObjectById?(id: number): GameObject | undefined;
    strict?: boolean;
}

export class TransportTrait implements NotifyDestroy, NotifyCrash {
    readonly deterministicStateKey: string = "TransportTrait";
    private obj: GameObject;
    public units: GameObject[] = [];
    private loadQueue: GameObject[] = [];
    private readonly manualEntryEnabled: boolean;
    private readonly manualUnloadEnabled: boolean;
    /** Explicit Ares airborne survivor handling runs at crash start so surviving
     * passengers can actually paradrop. Final destruction must not process the
     * same cargo a second time. */
    private crashPassengersResolved: boolean = false;
    constructor(obj: GameObject, options: TransportTraitOptions = {}) {
        this.obj = obj;
        this.manualEntryEnabled = options.manualEntry ?? true;
        this.manualUnloadEnabled = options.manualUnload ?? true;
    }
    unitFitsInside(unit: GameObject): boolean {
        const rules = getAresPassengerRules(this.obj.rules);
        const passengerTypeId = String(unit.rules?.name ?? unit.name ?? '');
        // Specific Passengers restrict entry independently of the hold's
        // physical limits.
        return isAresPassengerTypeAllowed(rules, passengerTypeId) && this.unitFitsHoldCapacity(unit);
    }
    /** The authored initial payload is created directly inside the hold
     * (Antares TechnoExt::CreateInitialPayload), not admitted by an entry
     * order. Skip only the entry type lists; retain SizeLimit and capacity. */
    unitFitsHoldCapacity(unit: GameObject): boolean {
        // SizeLimit remains authoritative even with Passengers.BySize=no.
        if (unit.rules.size > this.obj.rules.sizeLimit) return false;
        return this.getPassengerCapacityCost(unit) <= this.getAvailableCapacity();
    }
    /** NoManualEnter only suppresses player-issued entry. Script/AI/Abductor
     * code may still manipulate the hold directly. Hidden Ares passenger holds
     * on non-transport Technos also opt out here. */
    allowsManualEntry(): boolean {
        return this.manualEntryEnabled && getAresPassengerRules(this.obj.rules)?.noManualEnter !== true;
    }
    /** NoManualUnload suppresses the player's deploy/evacuate order. Forced
     * evacuation on destruction and script-owned lifecycle paths remain valid. */
    allowsManualUnload(): boolean {
        return this.manualUnloadEnabled && getAresPassengerRules(this.obj.rules)?.noManualUnload !== true;
    }
    private getPassengerCapacityCost(unit: GameObject): number {
        return getAresPassengerCapacityCost(
            getAresPassengerRules(this.obj.rules),
            Number(unit.rules?.size ?? 0),
        );
    }
    getOccupiedCapacity(): number {
        return this.units.reduce((sum, unit) => sum + this.getPassengerCapacityCost(unit), 0);
    }
    getMaxCapacity(): number {
        return this.obj.rules.passengers;
    }
    getAvailableCapacity(): number {
        return this.getMaxCapacity() - this.getOccupiedCapacity();
    }
    hasQueuedEntry(): boolean {
        return this.loadQueue.length !== 0;
    }
    addToLoadQueue(unit: GameObject): number {
        this.loadQueue.push(unit);
        return this.loadQueue.length - 1;
    }
    unitIsFirstInLoadQueue(unit: GameObject): boolean {
        return this.loadQueue[0] === unit;
    }
    removeFromLoadQueue(unit: GameObject): void {
        const index = this.loadQueue.indexOf(unit);
        if (index !== -1) {
            this.loadQueue.splice(index, 1);
        }
    }
    dropPassengersForWeaponFire(transport: any, world: any): void {
        if (transport?.isAircraft?.() !== true || !this.units.length) return;
        const passengers = [...this.units];
        const occupiedSubCells = new Set<number>();
        for (const object of world.map?.getGroundObjectsOnTile?.(transport.tile) ?? []) {
            if (object?.isInfantry?.() === true && Number.isFinite(object.position?.subCell)) {
                occupiedSubCells.add(object.position.subCell);
            }
        }
        let dropped = 0;
        for (const passenger of passengers) {
            const index = this.units.indexOf(passenger);
            if (index === -1 || passenger.isDestroyed || passenger.isDisposed) continue;
            this.units.splice(index, 1);
            this.removeFromLoadQueue(passenger);
            const isInfantry = passenger.isInfantry?.() === true;
            passenger.position.tile = transport.tile;
            passenger.position.tileElevation = transport.position?.tileElevation ?? transport.tileElevation;
            passenger.onBridge = false;
            passenger.zone = ZoneType.Air;
            if (isInfantry) {
                const subCell = Infantry.SUB_CELLS.find(candidate => !occupiedSubCells.has(candidate)) ??
                    Infantry.SUB_CELLS[dropped % Infantry.SUB_CELLS.length];
                passenger.position.subCell = subCell;
                occupiedSubCells.add(subCell);
                passenger.stance = StanceType.Paradrop;
            }
            else {
                passenger.position.subCell = 0;
            }
            passenger.unitOrderTrait?.cancelAllTasks?.();
            if (passenger.limboData && world.unlimboObject) {
                world.unlimboObject(passenger, transport.tile);
            }
            else if (!passenger.isSpawned && world.spawnObject) {
                world.spawnObject(passenger, transport.tile);
            }
            passenger.unitOrderTrait?.addTask?.(new ParadropTask(world).setCancellable(false));
            dropped++;
        }
        if (dropped) {
            world.events?.dispatch?.(new LeaveTransportEvent(transport));
        }
    }
    [NotifyTick.onTick](gameObject: GameObject, world: World): void {
        this.loadQueue = this.loadQueue.filter((unit) => !unit.isDestroyed && !unit.isCrashing);
    }
    [NotifyCrash.onCrash](gameObject: GameObject, world: World, context?: any): void {
        // Ares explicitly allows an authored passenger chance to let cargo
        // survive an airborne transport. Resolve it while the carrier is still
        // airborne so survivors use the ordinary ParadropTask. The special -1
        // value intentionally keeps the original YR transport-class behavior
        // and is left for final destruction.
        if (this.crashPassengersResolved || !this.units.length ||
            getAresSurvivorPassengerChance(gameObject) < 0) {
            return;
        }
        this.resolvePassengerDestruction(gameObject, world, context, true);
        this.crashPassengersResolved = true;
    }
    [NotifyDestroy.onDestroy](gameObject: GameObject, world: World, context?: any, forceDestroy?: boolean): void {
        // Approaching units are not held passengers. A removed carrier will
        // not tick its queue again; its existing approach tasks terminate
        // through their ordinary target/lifecycle checks.
        this.loadQueue = [];
        if (this.crashPassengersResolved) {
            this.units = [];
            return;
        }
        const hasDeathWeapon = !!gameObject.armedTrait?.deathWeapon;
        const isParasite = context?.weapon?.warhead?.rules?.parasite;
        const explicitAresChance = getAresSurvivorPassengerChance(gameObject) >= 0;
        // Extended #169 manual (2010-12-30), section 3 bug fix 29:
        // a non-exploding transport helicopter on land can release cargo.
        // Keep the ordinary ground ejection/spawn resolver and the actual
        // carrier's independent destruction effect. Explicit Ares survivor
        // chance, airborne, forced/parasite cleanup and other aerial types
        // continue through their existing paths.
        const npatchGroundEscape = world.rules?.npatchEdition === "extended-169" &&
            !explicitAresChance && !forceDestroy && !isParasite &&
            gameObject.isVehicle() && gameObject.rules.consideredAircraft === true &&
            gameObject.rules.locomotor === LocomotorType.Jumpjet && gameObject.rules.landable === true &&
            gameObject.zone === ZoneType.Ground && gameObject.tileElevation === 0 && !gameObject.onBridge &&
            gameObject.rules.explodes !== true && gameObject.explodes !== true &&
            gameObject.deathType === DeathType.Normal && !gameObject.rules.balloonHover &&
            gameObject.tile?.rampType === 0 && !gameObject.tile.onBridgeLandType &&
            world.map.getTileZone(gameObject.tile,true) === ZoneType.Ground &&
            !!context?.weapon?.warhead?.rules && !context.weapon.warhead.rules.temporal &&
            this.units.every(unit=>unit.isInfantry());
        const ordinaryOwnCellCargoDeath = !explicitAresChance && !hasDeathWeapon && !isParasite &&
            shouldDestroyYrOrdinaryNavalCargo(world, gameObject, this, context, forceDestroy);
        // Silent/forced destruction remains a hard cleanup path. Without an
        // authored Ares chance, retain the legacy death-weapon/air/parasite
        // behavior; explicit survivor settings are the modder's override.
        const hardKill = ordinaryOwnCellCargoDeath || !!forceDestroy || (!explicitAresChance && !npatchGroundEscape &&
            (hasDeathWeapon || gameObject.zone === ZoneType.Air || isParasite));
        if (hardKill) {
            for (const unit of this.units) {
                this.destroyPassenger(unit, gameObject, world, context, hasDeathWeapon);
            }
        }
        else {
            this.resolvePassengerDestruction(gameObject, world, context, false, npatchGroundEscape);
        }
        this.units = [];
    }
    private resolvePassengerDestruction(
        transport: GameObject,
        world: World,
        context: any,
        airborne: boolean,
        npatchGroundEscape: boolean = false,
    ): void {
        const passengers = [...this.units];
        let survivors = 0;
        for (const unit of passengers) {
            if (!npatchGroundEscape && !shouldAresPassengerSurvive(transport, world)) {
                this.destroyPassenger(unit, transport, world, context, false);
                continue;
            }
            const spawn = this.findSurvivorSpawn(unit, transport, world);
            if (!spawn) {
                // Ares counts a passenger that won its chance roll but could not
                // find clear ground as killed by the transport's killer.
                this.destroyPassenger(unit, transport, world, context, false);
                continue;
            }
            unit.owner.addOwnedObject(unit);
            unit.position.tileElevation = airborne
                ? transport.position.tileElevation
                : spawn.onBridge?.tileElevation ?? 0;
            unit.onBridge = !airborne && !!spawn.onBridge;
            unit.zone = airborne
                ? ZoneType.Air
                : world.map.getTileZone(spawn.tile, !spawn.onBridge);
            world.unlimboObject(unit, spawn.tile);
            if (airborne) {
                unit.unitOrderTrait.addTask(new ParadropTask(world));
            }
            else {
                unit.unitOrderTrait.addTask(new ScatterTask(world));
            }
            survivors++;
        }
        if (survivors > 0) {
            world.events.dispatch(new LeaveTransportEvent(transport));
        }
        this.units = [];
    }
    private findSurvivorSpawn(unit: GameObject, transport: GameObject, world: World): { tile: any; onBridge?: any } | undefined {
        const map = world.map;
        // Stable ring order keeps lockstep peers identical without consuming
        // extra PRNG values beyond Ares' documented per-passenger chance roll.
        const offsets = [
            [0, -1], [1, -1], [1, 0], [1, 1],
            [0, 1], [-1, 1], [-1, 0], [-1, -1],
            [0, 0],
        ];
        for (const [dx, dy] of offsets) {
            const tile = map.tiles.getByMapCoords(transport.tile.rx + dx, transport.tile.ry + dy);
            if (!tile || !map.mapBounds.isWithinBounds(tile)) continue;
            const bridge = map.tileOccupation.getBridgeOnTile(tile);
            const layers = bridge ? [bridge, undefined] : [undefined];
            for (const onBridge of layers) {
                if (map.terrain.getPassableSpeed(tile, unit.rules.speedType, unit.isInfantry(), !!onBridge) <= 0) {
                    continue;
                }
                if (map.terrain.findObstacles?.({ tile, onBridge }, unit)?.length) {
                    continue;
                }
                return { tile, onBridge };
            }
        }
        return undefined;
    }
    private destroyPassenger(
        unit: GameObject,
        transport: GameObject,
        world: World,
        context: any,
        suppressDeathWeapon: boolean,
    ): void {
        if (suppressDeathWeapon && unit.armedTrait) {
            unit.armedTrait.deathWeapon = undefined;
        }
        unit.position.tileElevation = transport.position.tileElevation;
        unit.zone = transport.zone;
        unit.onBridge = transport.onBridge;
        unit.position.tile = transport.tile;
        world.destroyObject(unit, context, true);
    }
    getHash(): number {
        const state = this.captureState();
        return fnv32aStrings([
            "transport-state",
            "held",
            state.heldUnitIds.length,
            ...state.heldUnitIds,
            "load-queue",
            state.loadQueueUnitIds.length,
            ...state.loadQueueUnitIds,
            "crash-passengers-resolved",
            state.crashPassengersResolved ? 1 : 0,
        ]);
    }

    captureState(): TransportTraitState {
        const heldUnitIds = this.units.map(unit => requiredObjectId(unit));
        const loadQueueUnitIds = this.loadQueue.map(unit => requiredObjectId(unit));
        const allIds = [...heldUnitIds, ...loadQueueUnitIds];
        if (new Set(allIds).size !== allIds.length) {
            throw new Error("Cannot serialize transport with duplicate cargo reference");
        }
        return {
            version: TRANSPORT_STATE_VERSION,
            heldUnitIds,
            loadQueueUnitIds,
            crashPassengersResolved: this.crashPassengersResolved,
        };
    }

    /** Transactionally rebinds ordered cargo references and crash lifecycle. */
    restoreState(state: unknown, context: TransportRestoreContext = {}): void {
        if (typeof state !== "object" || state === null) {
            throw new Error("Invalid transport state: expected an object");
        }
        const candidate = state as Record<string, unknown>;
        if (candidate.version !== TRANSPORT_STATE_VERSION) {
            throw new Error(`Unsupported transport state version: ${String(candidate.version)}`);
        }
        if (!Array.isArray(candidate.heldUnitIds) || !Array.isArray(candidate.loadQueueUnitIds)) {
            throw new Error("Invalid transport state: cargo lists must be arrays");
        }
        if (typeof candidate.crashPassengersResolved !== "boolean") {
            throw new Error("Invalid transport state: crashPassengersResolved");
        }
        const ids = [...candidate.heldUnitIds, ...candidate.loadQueueUnitIds];
        const seen = new Set<number>();
        for (const id of ids) {
            if (!Number.isSafeInteger(id) || (id as number) < 0) {
                throw new Error("Invalid transport state: object id");
            }
            if (seen.has(id as number)) {
                throw new Error(`Invalid transport state: duplicate object id ${id}`);
            }
            seen.add(id as number);
        }
        const resolve = (id: number): GameObject | undefined => {
            const object = context.resolveObjectById?.(id);
            if (context.strict && !object) {
                throw new Error(`Cannot restore transport object ${id}: unresolved`);
            }
            if (object && object.id !== id) {
                throw new Error(`Cannot restore transport object ${id}: resolver returned ${String(object.id)}`);
            }
            return object;
        };
        const held = (candidate.heldUnitIds as number[]).map(resolve).filter((unit): unit is GameObject => !!unit);
        const loadQueue = (candidate.loadQueueUnitIds as number[]).map(resolve).filter((unit): unit is GameObject => !!unit);
        this.units = held;
        this.loadQueue = loadQueue;
        this.crashPassengersResolved = candidate.crashPassengersResolved;
    }
    debugGetState(): any[] {
        return this.units.map((unit) => unit.debugGetState());
    }
    dispose(): void {
        this.obj = undefined;
    }
}

function requiredObjectId(object: GameObject): number {
    if (!Number.isSafeInteger(object?.id) || object.id < 0) {
        throw new Error("Cannot serialize transport reference without a valid object id");
    }
    return object.id;
}
