import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";
import { fnv32aStrings } from "@/util/math";
import { NotifyDestroy } from './interface/NotifyDestroy';
import { NotifyOwnerChange } from './interface/NotifyOwnerChange';
import { NotifySell } from './interface/NotifySell';
import { DockableTrait } from './DockableTrait';
import { HarvesterStatus } from './HarvesterTrait';
import { Coords } from '@/game/Coords';
import { NotifyTick } from './interface/NotifyTick';
import { NotifySpawn } from './interface/NotifySpawn';
import { isNotNullOrUndefined } from '@/util/typeGuard';
import { MoveToDockTask } from '../task/MoveToDockTask';
import { MoveTask } from '../task/move/MoveTask';
import { CallbackTask } from '../task/system/CallbackTask';
import { TaskGroup } from '../task/system/TaskGroup';
import { NotifyUnspawn } from './interface/NotifyUnspawn';
import {
    ARES_DEFAULT_DOCK_UNLOAD_FACING,
    convertAresDockUnloadFacingToDegrees,
} from '@/extensions/ares/AresBuildingExtensions';
interface Building {
    name: string;
    position: {
        getMapPosition(): {
            x: number;
            y: number;
        };
    };
    owner: {
        buildings: Set<Building>;
    };
    rules: {
        unitRepair?: boolean;
        unitReload?: boolean;
        refinery?: boolean;
        naval: boolean;
    };
    helipadTrait?: any;
    unitReloadTrait?: { forgetAircraft(id: number): void };
    unitOrderTrait?: any;
    unitRepairTrait?: any;
    warpedOutTrait: {
        isActive(): boolean;
    };
    traits: {
        find<T>(trait: new (...args: any[]) => T): T | undefined;
    };
}
interface Unit {
    id: number;
    name: string;
    tile: Tile;
    isDestroyed: boolean;
    isDisposed: boolean;
    owner: any;
    rules: {
        consideredAircraft?: boolean;
        organic?: boolean;
        locomotor?: LocomotorType;
        movementZone?: MovementZone;
        speedType?: SpeedType;
        landable?: boolean;
        dock: string[];
        naval: boolean;
    };
    traits: {
        find<T>(trait: new (...args: any[]) => T): T | undefined;
        get<T>(trait: new (...args: any[]) => T): T;
    };
    unitOrderTrait: {
        addTask(task: any): void;
    };
    crashableTrait?: {
        crash(context: {
            player: any;
        }): void;
    };
    isVehicle(): boolean;
    isAircraft(): boolean;
    harvesterTrait?: unknown;
}
interface Tile {
}
interface Tiles {
    getByMapCoords(x: number, y: number): Tile | undefined;
}
interface DockOffset {
    x: number;
    z: number;
}
interface GameContext {
    destroyObject(obj: Unit, attacker?: any, weapon?: any): void;
    sellTrait: {
        sell(unit: Unit): void;
    };
    changeObjectOwner(obj: Unit, newOwner: any): void;
}
export class DockTrait implements NotifyDestroy, NotifyOwnerChange, NotifySell, NotifyTick, NotifySpawn, NotifyUnspawn {
    readonly deterministicStateKey: string = "DockTrait";
    private building: Building;
    private tiles: Tiles;
    private numberOfDocks: number;
    private dockingOffsets: DockOffset[];
    private ticksWhenWarpedOut: boolean = true;
    private unitsByDockNumber: (Unit | undefined)[];
    private reservedDocks: (Unit | undefined)[];
    private dockTiles: Tile[] = [];
    constructor(building: Building, tiles: Tiles, numberOfDocks: number, dockingOffsets: DockOffset[], private readonly npatchOrganicNavalRepair = false) {
        this.building = building;
        this.tiles = tiles;
        this.numberOfDocks = numberOfDocks;
        this.dockingOffsets = dockingOffsets;
        this.unitsByDockNumber = new Array(numberOfDocks).fill(undefined);
        this.reservedDocks = new Array(numberOfDocks).fill(undefined);
    }
    [NotifySpawn.onSpawn](): void {
        this.dockTiles = [];
        for (let i = 0; i < this.numberOfDocks; i++) {
            const tile = this.findDockTile(i);
            if (!tile) {
                throw new Error(`Docking tile ${i} not found for object "${this.building.name}"`);
            }
            this.dockTiles[i] = tile;
        }
    }
    [NotifyUnspawn.onUnspawn](): void {
        for (let i = 0; i < this.numberOfDocks; i++) {
            this.unreserveDockAt(i);
        }
    }
    [NotifyTick.onTick](): void {
        for (let i = 0; i < this.numberOfDocks; i++) {
            const unit = this.unitsByDockNumber[i];
            if (unit && unit.tile !== this.getOccupiedTileForUnit(unit, i)) {
                this.undockUnit(unit);
            }
        }
    }
    [NotifyDestroy.onDestroy](target: Building, context: GameContext, attacker?: any, weapon?: any): void {
        const shouldRepairUnits = (target.rules.unitRepair || target.helipadTrait) &&
            !target.rules.naval &&
            !attacker?.weapon?.warhead.rules.temporal;
        if (shouldRepairUnits) {
            for (const unit of this.unitsByDockNumber) {
                if (unit && !unit.isDestroyed) {
                    if (shouldRepairUnits) {
                        context.destroyObject(unit, attacker, weapon);
                    }
                    else {
                        this.undockUnit(unit);
                    }
                }
            }
        }
    }
    [NotifySell.onSell](building: Building, context: GameContext): void {
        if (building.helipadTrait && this.hasDockedUnits()) {
            const availableHelipads: Building[] = [];
            let unitsToRelocate = 0;
            for (const otherBuilding of [...building.owner.buildings].filter(b => b.helipadTrait &&
                ((b as any).dockTrait?.getAvailableDockCount() ?? false) &&
                b !== building)) {
                let availableDocks = (otherBuilding as any).dockTrait?.getAvailableDockCount() ?? 0;
                while (availableDocks > 0 && unitsToRelocate < this.unitsByDockNumber.length) {
                    availableHelipads.push(otherBuilding);
                    availableDocks--;
                    unitsToRelocate++;
                }
                if (unitsToRelocate === this.unitsByDockNumber.length)
                    break;
            }
            let helipadIndex = 0;
            for (const unit of this.unitsByDockNumber) {
                if (unit) {
                    const targetHelipad = availableHelipads[helipadIndex];
                    if (targetHelipad) {
                        unit.unitOrderTrait.addTask(new MoveToDockTask(context as any, targetHelipad));
                    }
                    else {
                        unit.unitOrderTrait.addTask(new TaskGroup(new MoveTask(context as any, unit.tile as any, false), new CallbackTask((unit: Unit) => {
                            if (unit.crashableTrait) {
                                unit.crashableTrait.crash({ player: building.owner });
                            }
                            else {
                                context.destroyObject(unit, { player: building.owner });
                            }
                        })).setCancellable(false));
                    }
                    helipadIndex++;
                }
            }
        }
        else {
            const shouldSellUnits = building.rules.unitRepair && !building.rules.naval;
            for (const unit of this.unitsByDockNumber) {
                if (unit) {
                    if (shouldSellUnits) {
                        context.sellTrait.sell(unit);
                    }
                    else {
                        this.undockUnit(unit);
                    }
                }
            }
        }
    }
    [NotifyOwnerChange.onChange](building: Building, oldOwner: any, context: GameContext): void {
        for (const unit of this.unitsByDockNumber) {
            if (unit) {
                context.changeObjectOwner(unit, building.owner);
            }
        }
    }
    /**
     * The trait's contribution to the lockstep fingerprint.
     *
     * The dock reservations decide which aircraft may land where, so two
     * clients that disagree about them send different aircraft to different
     * docks.
     */
    getHash(): number {
        return fnv32aStrings([
            "DockTrait",
            this.numberOfDocks,
            ...this.unitsByDockNumber.map((unit) => unit?.id ?? "-"),
            ...this.reservedDocks.map((unit) => unit?.id ?? "-"),
        ]);
    }
    captureState() {
        const ids = (units: (Unit | undefined)[]) => units.map(unit => {
            if (!unit) return null;
            if (!Number.isSafeInteger(unit.id) || unit.id < 0) throw new Error("Invalid dock object ID");
            return unit.id;
        });
        return { version: 1, docked: ids(this.unitsByDockNumber), reserved: ids(this.reservedDocks) };
    }
    restoreState(state: unknown, context: { strict?: boolean; resolveObjectById?(id: number): Unit | undefined } = {}): void {
        const s = state as ReturnType<DockTrait["captureState"]>;
        if (s?.version !== 1) throw new Error("Unsupported dock state version");
        const resolve = (ids: (number | null)[]) => {
            if (!Array.isArray(ids) || ids.length !== this.numberOfDocks) throw new Error("Invalid dock slot count");
            const seen = new Set<number>();
            return ids.map(id => {
                if (id === null) return undefined;
                if (!Number.isSafeInteger(id) || id < 0 || seen.has(id)) throw new Error("Invalid docked unit ID");
                seen.add(id);
                const unit = context.resolveObjectById?.(id);
                if (unit ? (unit.id !== id || !unit.traits.find(DockableTrait)) : context.strict)
                    throw new Error("Cannot resolve docked unit " + id);
                return unit;
            });
        };
        // Validate both arrays before replacing either side of the relationship.
        const docked = resolve(s.docked), reserved = resolve(s.reserved);
        for (const unit of this.unitsByDockNumber) {
            const link = unit?.traits.find(DockableTrait);
            if (link?.dock === this.building) link.dock = undefined;
        }
        for (const unit of this.reservedDocks) {
            const link = unit?.traits.find(DockableTrait);
            if (link?.reservedDock === this.building) link.reservedDock = undefined;
        }
        this.unitsByDockNumber = docked;
        this.reservedDocks = reserved;
        for (const unit of docked) if (unit) unit.traits.get(DockableTrait).dock = this.building;
        for (const unit of reserved) if (unit) unit.traits.get(DockableTrait).reservedDock = this.building;
    }
    getFirstAvailableDockNumber(): number | undefined {
        if (!this.building?.warpedOutTrait.isActive()) {
            const index = this.unitsByDockNumber.findIndex((unit, i) => !unit && !this.reservedDocks[i]);
            return index !== -1 ? index : undefined;
        }
        return undefined;
    }
    getAvailableDockCount(): number {
        if (this.building?.warpedOutTrait.isActive()) {
            return 0;
        }
        return this.unitsByDockNumber.filter((unit, i) => !unit && !this.reservedDocks[i]).length;
    }
    getFirstEmptyDockNumber(): number | undefined {
        if (!this.building?.warpedOutTrait.isActive()) {
            const index = this.unitsByDockNumber.findIndex(unit => !unit);
            return index !== -1 ? index : undefined;
        }
        return undefined;
    }
    getDockOffset(dockIndex: number): DockOffset {
        if (dockIndex > this.numberOfDocks - 1) {
            throw new RangeError(`Index ${dockIndex} exceeds available docks (${this.numberOfDocks})`);
        }
        return this.dockingOffsets[dockIndex];
    }
    getDockTile(dockIndex: number): Tile {
        if (dockIndex > this.numberOfDocks - 1) {
            throw new RangeError(`Index ${dockIndex} exceeds available docks (${this.numberOfDocks})`);
        }
        return this.dockTiles[dockIndex];
    }
    getDockNumberByTile(tile: Tile): number | undefined {
        const index = this.dockTiles.indexOf(tile);
        return index !== -1 ? index : undefined;
    }
    getAllDockTiles(): Tile[] {
        return [...this.dockTiles];
    }
    /**
     * Antares `DockUnloadCell`: the foundation-local cell a unit is placed in
     * when a harvester unloads. The offset is relative to the building's
     * anchor cell, matching Antares' `pCell->X + offset.X` arithmetic.
     * Undefined when the building does not author the key.
     */
    getDockUnloadCell(): { x: number; y: number } | undefined {
        const building = this.building as any;
        return building?.art?.dockUnloadCell ?? building?.rules?.aresBuilding?.dockUnloadCell;
    }
    /**
     * Antares `DockUnloadFacing`: the facing a harvester turns to while
     * docking at a refinery, expressed in the engine's degree-based direction.
     */
    getDockUnloadFacing(): number {
        const building = this.building as any;
        const authored = building?.art?.dockUnloadFacing ?? building?.rules?.aresBuilding?.dockUnloadFacing;
        return convertAresDockUnloadFacingToDegrees(
            authored ?? ARES_DEFAULT_DOCK_UNLOAD_FACING,
        );
    }
    /**
     * The map cell a unit occupies when it unloads from this dock.
     *
     * The authored cell is resolved against the building's anchor cell. When
     * the cell lies outside the map the dock tile is used instead, so a
     * mis-authored offset can never strand a unit off-map.
     */
    getDockUnloadTile(): Tile | undefined {
        const offset = this.getDockUnloadCell();
        if (!offset) {
            return undefined;
        }
        const anchor = (this.building as any)?.tile;
        if (!anchor || !Number.isInteger(anchor.rx) || !Number.isInteger(anchor.ry)) {
            return undefined;
        }
        const tile = this.tiles.getByMapCoords(anchor.rx + offset.x, anchor.ry + offset.y);
        return tile ?? this.dockTiles[0];
    }
    private findDockTile(dockIndex: number): Tile | undefined {
        if (dockIndex > this.numberOfDocks - 1) {
            throw new RangeError(`Index ${dockIndex} exceeds available docks (${this.numberOfDocks})`);
        }
        const mapPos = this.building.position.getMapPosition();
        const offset = this.getDockOffset(dockIndex);
        return this.tiles.getByMapCoords(Math.floor((mapPos.x + offset.x) / Coords.LEPTONS_PER_TILE), Math.floor((mapPos.y + offset.z) / Coords.LEPTONS_PER_TILE));
    }
    /** #169 B31: living water-going ships (dolphin/squid classes) do
     * not qualify for repair at a dedicated naval repair service. A named
     * Dock= entry must not re-admit them. Other docking modes stay intact. */
    rejectsNpatchOrganicNavalRepair(unit: Unit): boolean {
        return this.npatchOrganicNavalRepair && !!this.building.unitRepairTrait &&
            this.building.rules.naval && this.building.rules.unitRepair === true &&
            !this.building.helipadTrait && !this.building.rules.unitReload && !this.building.rules.refinery &&
            unit.isVehicle() && unit.rules.organic === true && unit.rules.naval === true &&
            unit.rules.locomotor === LocomotorType.Ship &&
            unit.rules.movementZone === MovementZone.Water && unit.rules.speedType === SpeedType.Float;
    }
    isValidUnitForDock(unit: Unit): boolean {
        if (this.rejectsNpatchOrganicNavalRepair(unit)) return false;
        const isRepairableVehicle = this.building.unitRepairTrait &&
            unit.isVehicle() &&
            !this.building.helipadTrait &&
            (!unit.rules.consideredAircraft || unit.rules.landable);
        const isDockableUnit = unit.rules.dock.includes(this.building.name) &&
            !(unit.isAircraft() && !this.building.helipadTrait);
        const navalMatch = this.building.rules.naval === unit.rules.naval;
        return (isRepairableVehicle || isDockableUnit) && navalMatch;
    }
    dockUnitAt(unit: Unit, dockIndex: number): void {
        if (dockIndex > this.numberOfDocks - 1) {
            throw new RangeError(`Index ${dockIndex} exceeds available docks (${this.numberOfDocks})`);
        }
        if (this.unitsByDockNumber[dockIndex]) {
            throw new Error(`Another unit is already docked at dock #${dockIndex}`);
        }
        const dockableTrait = unit.traits.find(DockableTrait);
        if (!dockableTrait) {
            throw new Error(`Unit "${unit.name}" cannot be docked to ${this.building.name}`);
        }
        this.unitsByDockNumber[dockIndex] = unit;
        dockableTrait.dock = this.building;
    }
    undockUnitAt(dockIndex: number): void {
        if (dockIndex > this.numberOfDocks - 1) {
            throw new RangeError(`Index ${dockIndex} exceeds available docks (${this.numberOfDocks})`);
        }
        const unit = this.unitsByDockNumber[dockIndex];
        if (unit) {
            this.unitsByDockNumber[dockIndex] = undefined;
            this.building.unitReloadTrait?.forgetAircraft(unit.id);
            unit.traits.get(DockableTrait).clearOrdinaryPaidDepotDock?.();
            unit.traits.get(DockableTrait).dock = undefined;
        }
    }
    undockUnit(unit: Unit): void {
        const index = this.unitsByDockNumber.indexOf(unit);
        if (index !== -1) {
            this.undockUnitAt(index);
        }
    }
    private getOccupiedTileForUnit(unit: Unit, index: number): Tile {
        // The one-berth refinery's unloading harvester must remain docked at
        // its authored unload cell for the entire unloading animation. Keep
        // the conventional DockingOffset for other types of docked units.
        const harvesterStatus = (unit.harvesterTrait as {status?: HarvesterStatus} | undefined)?.status;
        if (this.building.rules.refinery && this.numberOfDocks === 1 &&
            (harvesterStatus === HarvesterStatus.Docking || harvesterStatus === HarvesterStatus.PreparingToUnload || harvesterStatus === HarvesterStatus.Unloading)) {
            const unloadTile = this.getDockUnloadTile();
            if (unloadTile) return unloadTile;
        }
        return this.dockTiles[index];
    }
    occupiesDockTile(unit: Unit): boolean {
        const index = this.unitsByDockNumber.indexOf(unit);
        return index >= 0 && !!unit.tile && unit.tile === this.getOccupiedTileForUnit(unit, index);
    }
    isDocked(unit: Unit): boolean {
        return this.unitsByDockNumber.includes(unit);
    }
    hasDockedUnits(): boolean {
        return !!this.unitsByDockNumber.find(unit => unit);
    }
    getDockedUnits(): Unit[] {
        return this.unitsByDockNumber.filter(isNotNullOrUndefined);
    }
    reserveDockAt(unit: Unit, dockIndex: number): void {
        if (dockIndex > this.numberOfDocks - 1) {
            throw new RangeError(`Index ${dockIndex} exceeds available docks (${this.numberOfDocks})`);
        }
        if (this.reservedDocks[dockIndex]) {
            throw new Error(`Dock #${dockIndex} is already reserved by ${this.reservedDocks[dockIndex]!.name}`);
        }
        this.reservedDocks[dockIndex] = unit;
        const dockableTrait = unit.traits.get(DockableTrait);
        dockableTrait.reservedDock?.dockTrait.unreserveDockForUnit(unit);
        dockableTrait.reservedDock = this.building;
    }
    unreserveDockAt(dockIndex: number): void {
        if (dockIndex > this.numberOfDocks - 1) {
            throw new RangeError(`Index ${dockIndex} exceeds available docks (${this.numberOfDocks})`);
        }
        const unit = this.reservedDocks[dockIndex];
        if (unit) {
            this.reservedDocks[dockIndex] = undefined;
            unit.traits.get(DockableTrait).reservedDock = undefined;
        }
    }
    unreserveDockForUnit(unit: Unit): void {
        const index = this.reservedDocks.indexOf(unit);
        if (index !== -1) {
            this.unreserveDockAt(index);
        }
    }
    hasReservedDockForUnit(unit: Unit): boolean {
        return this.reservedDocks.includes(unit);
    }
    hasReservedDockAt(dockIndex: number): boolean {
        return !!this.reservedDocks[dockIndex];
    }
    getReservedDockForUnit(unit: Unit): number | undefined {
        const index = this.reservedDocks.indexOf(unit);
        return index !== -1 ? index : undefined;
    }
    dispose(): void {
        // Death paths that skip the repair-cleanup branch (temporal erase,
        // forced cleanup) must still release their docked units: otherwise
        // unitsByDockNumber keeps the unit linked to a disposed building and
        // a docked aircraft reads isDocked()==true forever, never taking off.
        // Only LIVE units are released; destroyed ones have already had
        // traits.dispose() run and undockUnitAt would throw on the missing
        // DockableTrait.
        for (let index = 0; index < this.unitsByDockNumber.length; index++) {
            const unit = this.unitsByDockNumber[index];
            if (unit && !unit.isDestroyed && !unit.isDisposed) {
                try {
                    this.undockUnitAt(index);
                }
                catch (error) {
                    if (!(error instanceof Error) || !error.message.includes("No matching trait")) {
                        throw error;
                    }
                    // The unit lost its DockableTrait between the check and
                    // the release; the slot still must not keep referencing it.
                    this.unitsByDockNumber[index] = undefined;
                }
            }
            else if (unit) {
                this.unitsByDockNumber[index] = undefined;
            }
        }
        for (let index = 0; index < this.reservedDocks.length; index++) {
            const reserved = this.reservedDocks[index];
            if (reserved && (reserved.isDestroyed || reserved.isDisposed)) {
                this.reservedDocks[index] = undefined;
            }
        }
        this.building = undefined as any;
    }
}
