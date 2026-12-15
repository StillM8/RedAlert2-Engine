import { DeathType } from "@/game/gameobject/common/DeathType";
import { fnv32aStrings } from "@/util/math";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { RadialTileFinder } from "@/game/map/tileFinder/RadialTileFinder";
import { MovementZone } from "@/game/type/MovementZone";
import { SpeedType } from "@/game/type/SpeedType";
import { LocomotorType } from "@/game/type/LocomotorType";
import { SuperWeaponEffect } from "@/game/superweapon/SuperWeaponEffect";
import {
    isAresSuperWeaponInRange,
    resolveAresSuperWeaponRange,
} from "@/game/superweapon/AresSuperWeaponRange";
import {
    decideAresChronoshiftEligibility,
    resolveAresChronoshiftCrushable,
    type AresChronosphereEligibilityRules,
} from "@/extensions/ares/AresChronoshift";
import { createAresSuperWeaponTargetFilter } from "@/extensions/ares/AresSuperWeaponFilters";
import { TriggerAnimEvent } from "@/game/event/TriggerAnimEvent";

type AresChronosphereEffectRules = AresChronosphereEligibilityRules & {
    affectsHouse?: unknown;
};

export class ChronoSphereEffect extends SuperWeaponEffect {
    private tile2: any;
    private objectsToTeleport: Array<{
        obj: any;
        destTile: any;
        vehiclePlacement?: boolean;
    }> = [];
    private delayTicks: number = 0;
    /**
     * Antares `Chronosphere.BlastSrc`/`Chronosphere.BlastDest`: the
     * animations played at the source and the destination cell.
     */
    private readonly blastSource?: string;
    private readonly blastDestination?: string;
    getHash(): number {
        // The destination cell, the teleport manifest, and the two-stage
        // delay are all future-affecting; objects enter by deterministic id.
        return fnv32aStrings([
            "ChronoSphereEffect",
            super.getHash(),
            this.tile2?.rx ?? -1,
            this.tile2?.ry ?? -1,
            this.delayTicks,
            ...this.objectsToTeleport.flatMap((entry) => [
                entry.obj?.id ?? -1,
                entry.destTile?.rx ?? -1,
                entry.destTile?.ry ?? -1,
                entry.vehiclePlacement ? 1 : 0,
            ]),
        ]);
    }
    constructor(
        e: any,
        t: any,
        i: any,
        r: any,
        superWeaponRange?: readonly number[],
        chronosphereRules?: AresChronosphereEffectRules,
        blasts?: { source?: string; destination?: string },
    ) {
        super(e, t, i);
        this.tile2 = r;
        this.objectsToTeleport = [];
        this.superWeaponRange = superWeaponRange?.slice();
        this.chronosphereRules = chronosphereRules;
        this.blastSource = blasts?.source;
        this.blastDestination = blasts?.destination;
    }
    private readonly superWeaponRange?: readonly number[];
    private readonly chronosphereRules?: AresChronosphereEffectRules;

    private flag(value: unknown, defaultValue: boolean): boolean {
        return typeof value === "boolean" ? value : defaultValue;
    }

    private affectsIronCurtain(): boolean {
        return this.flag(this.chronosphereRules?.affectsIronCurtain, false);
    }

    private affectsUnwarpable(): boolean {
        return this.flag(this.chronosphereRules?.affectsUnwarpable, true);
    }

    private affectsUndeployable(): boolean {
        return this.flag(this.chronosphereRules?.affectsUndeployable, false);
    }

    private killOrganic(): boolean {
        return this.flag(this.chronosphereRules?.killOrganic, true);
    }

    private killTeleporters(): boolean {
        return this.flag(this.chronosphereRules?.killTeleporters, false);
    }

    private blowUnplaceable(): boolean {
        return this.flag(this.chronosphereRules?.blowUnplaceable, true);
    }

    private killCargo(): boolean {
        return this.flag(this.chronosphereRules?.killCargo, false);
    }

    private usesVehiclePlacement(object: any): boolean {
        if (object?.isBuilding?.() !== true) return false;
        if (object.rules?.undeploysInto && this.affectsUndeployable()) return true;
        return this.flag(this.chronosphereRules?.reconsiderBuildings, true) &&
            object.rules?.aresChronoshift?.isVehicle === true;
    }

    /**
     * Ares treats deployed vehicle buildings as units when ReconsiderBuildings
     * is enabled.  Undeployable buildings can opt into the same placement path
     * explicitly through Chronosphere.AffectsUndeployable.
     */
    private isAresChronoshiftEligible(object: any): boolean {
        const isUndeployable = object?.isBuilding?.() === true && !!object.rules?.undeploysInto;
        if (isUndeployable && this.affectsUndeployable()) {
            return object.rules?.aresChronoshift?.allow !== false;
        }
        const objectCategory = object?.isBuilding?.()
            ? "building"
            : object?.isInfantry?.()
                ? "infantry"
                : object?.isAircraft?.()
                    ? "aircraft"
                    : object?.isVehicle?.()
                        ? "vehicle"
                        : object?.isUnit?.()
                            ? "unit"
                            : undefined;
        return decideAresChronoshiftEligibility({
            objectCategory,
            techno: object?.rules?.aresChronoshift,
            chronosphere: this.chronosphereRules,
        }).eligible;
    }

    private isChronoshiftObject(object: any): boolean {
        return (object?.isUnit?.() === true || object?.isBuilding?.() === true) &&
            this.isAresChronoshiftEligible(object);
    }

    private isFactoryLinkedTarget(object: any, game: any): boolean {
        if (object?.isUnit?.() !== true || object?.isInfantry?.() === true) return false;
        return [...(object.owner?.buildings ?? [])].some((building: any) =>
            building?.factoryTrait?.deliveringUnit === object &&
            building.rules?.weaponsFactory === true &&
            game.map.tileOccupation?.isTileOccupiedBy?.(object.tile, building) === true,
        );
    }

    private setChronoAftereffectLock(object: any, locked: boolean): void {
        object?.moveTrait?.setChronoAftereffectLocked?.(locked);
    }

    private isAffectedByChronosphere(
        object: any,
        game: any,
        canAffectHouse: (object: any, tile: any) => boolean,
    ): boolean {
        if (!canAffectHouse(object, object.tile) || !this.isChronoshiftObject(object)) return false;
        if (object.limboData !== undefined ||
            object.moveTrait?.isChronoAftereffectLocked?.() === true ||
            object.zone === ZoneType.Air ||
            object.warpedOutTrait?.isActive?.() === true ||
            this.isFactoryLinkedTarget(object, game)) return false;
        if (!this.affectsUnwarpable() && object.rules?.warpable === false) return false;
        if (!this.affectsIronCurtain() && object.invulnerableTrait?.isActive?.()) return false;
        return true;
    }

    private killObjectCargo(object: any, game: any): void {
        if (!this.killCargo()) return;
        const cargo = [
            ...(object.transportTrait?.units ?? []),
            ...(object.garrisonTrait?.units ?? []),
        ];
        for (const unit of [...new Set(cargo)]) {
            if (!unit?.isDestroyed) {
                game.destroyObject(unit, { player: this.owner, obj: object }, true);
            }
        }
        if (object.transportTrait?.units) object.transportTrait.units = [];
        if (object.garrisonTrait?.units) object.garrisonTrait.units = [];
    }

    private foundationFor(object: any): any {
        return object.getFoundation?.() ?? object.art?.foundation ?? { width: 1, height: 1 };
    }

    private canPlaceBuilding(game: any, object: any, tile: any): boolean {
        if (!tile || game.map.mapBounds?.isWithinBounds && !game.map.mapBounds.isWithinBounds(tile)) {
            return false;
        }
        const occupiedTiles = game.map.tileOccupation.calculateTilesForGameObject(tile, object);
        if (!occupiedTiles?.length) return false;
        const speedType = object.rules?.speedType ?? SpeedType.Track;
        for (const candidate of occupiedTiles) {
            if (game.map.mapBounds?.isWithinBounds && !game.map.mapBounds.isWithinBounds(candidate)) return false;
            if (game.map.terrain?.getPassableSpeed &&
                game.map.terrain.getPassableSpeed(candidate, speedType, false, !!candidate.onBridgeLandType) <= 0) {
                return false;
            }
            if (game.map.terrain?.findObstacles?.({
                tile: candidate,
                onBridge: !!candidate.onBridgeLandType,
            }, object)?.some((other: any) => other !== object)) {
                return false;
            }
        }
        return true;
    }

    private findBuildingDestination(
        game: any,
        object: any,
        requestedTile: any,
        vehiclePlacement: boolean,
    ): any | undefined {
        if (this.canPlaceBuilding(game, object, requestedTile)) return requestedTile;
        if (!vehiclePlacement) return undefined;
        const foundation = this.foundationFor(object);
        const finder = new RadialTileFinder(
            game.map.tiles,
            game.map.mapBounds,
            requestedTile,
            foundation,
            1,
            10,
            (tile: any) => this.canPlaceBuilding(game, object, tile),
        );
        return finder.getNextTile();
    }

    private teleportBuilding(object: any, requestedTile: any, game: any, vehiclePlacement: boolean): void {
        const destination = this.findBuildingDestination(game, object, requestedTile, vehiclePlacement);
        if (!destination) {
            object.warpedOutTrait.setActive(false, true, game);
            if (vehiclePlacement || this.blowUnplaceable()) {
                this.killObjectCargo(object, game);
                game.destroyObject(object, { player: this.owner }, true);
            }
            return;
        }

        const selection = game.getUnitSelection?.();
        const controlGroup = selection?.getOrCreateSelectionModel?.(object)?.getControlGroupNumber?.();
        const selected = selection?.isSelected?.(object) === true;
        game.limboObject(object, { selected, controlGroup });
        game.unlimboObject(object, destination, true);
        object.warpedOutTrait.setActive(false, true, game);
    }

    onStart(t: any): void {
        this.delayTicks = t.rules.general.chronoDelay;
        let i = t.map.tiles;
        const candidates: Array<{
            object: any;
            sourceTile: any;
            destTile?: any;
            vehiclePlacement?: boolean;
        }> = [];
        const affectsHouse = this.chronosphereRules?.affectsHouse;
        const canAffectHouse = typeof affectsHouse === "string"
            ? createAresSuperWeaponTargetFilter(affectsHouse, undefined, this.owner, t)
            : () => true;

        if (this.superWeaponRange !== undefined) {
            // Antares collects each techno once from the configured area. The
            // destination keeps the object's anchor-tile offset from the
            // source center, even when SW.Range is a larger rectangle/circle.
            const range = resolveAresSuperWeaponRange(this.superWeaponRange, {
                widthOrRange: 3,
                height: 3,
            });
            for (const object of t.getWorld().getAllObjects()) {
                const sourceTile = object.tile;
                if (!this.isAffectedByChronosphere(object, t, canAffectHouse) || !sourceTile || object.isDisposed ||
                    object.onBridge !== !!sourceTile.onBridgeLandType ||
                    (object.isInfantry?.() && object.stance === StanceType.Paradrop && 2 < object.tileElevation) ||
                    !isAresSuperWeaponInRange(this.tile, object, range, t.map.tileOccupation)) {
                    continue;
                }
                candidates.push({
                    object,
                    sourceTile,
                    vehiclePlacement: this.usesVehiclePlacement(object),
                    destTile: i.getByMapCoords(
                        this.tile2.rx + sourceTile.rx - this.tile.rx,
                        this.tile2.ry + sourceTile.ry - this.tile.ry,
                    ),
                });
            }
        }
        else {
            for (let o = -1; o <= 1; o++) {
                for (let e = -1; e <= 1; e++) {
                    const sourceTile = i.getByMapCoords(this.tile.rx + o, this.tile.ry + e);
                    if (!sourceTile) continue;
                    const onBridge = !!sourceTile.onBridgeLandType;
                    const destTile = i.getByMapCoords(this.tile2.rx + o, this.tile2.ry + e);
                    for (const object of t.map.getGroundObjectsOnTile(sourceTile)) {
                        if (!this.isAffectedByChronosphere(object, t, canAffectHouse) ||
                            object.tile !== sourceTile ||
                            object.onBridge !== onBridge ||
                            (object.isInfantry() &&
                                object.stance === StanceType.Paradrop &&
                                2 < object.tileElevation) ||
                            object.isDisposed) {
                            continue;
                        }
                        candidates.push({
                            object,
                            sourceTile,
                            destTile,
                            vehiclePlacement: this.usesVehiclePlacement(object),
                        });
                    }
                }
            }
        }

        for (const { object, destTile, vehiclePlacement } of candidates) {
            const killOrganic = this.killOrganic() &&
                object.rules.organic === true &&
                (object.rules.teleporter !== true || this.killTeleporters());
            if (killOrganic || (!destTile && !(object.isBuilding?.() && !this.blowUnplaceable()))) {
                this.killObjectCargo(object, t);
                t.destroyObject(object, { player: this.owner }, this.killCargo());
            }
            else if (!object.warpedOutTrait.isActive()) {
                if (this.killCargo()) this.killObjectCargo(object, t);
                this.setChronoAftereffectLock(object, true);
                object.warpedOutTrait.setActive(true, true, t);
                this.objectsToTeleport.push({
                    obj: object,
                    destTile,
                    vehiclePlacement,
                });
            }
        }
    }
    /**
     * Play the Antares chrono blast animations.
     *
     * The source cell gets `Chronosphere.BlastSrc` and the destination cell
     * gets `Chronosphere.BlastDest`. The animations are presentation only, so
     * they are dispatched as ordinary animation events.
     */
    private playChronoBlasts(game: any): void {
        if (!this.blastSource && !this.blastDestination) return;
        if (!game?.events?.dispatch) return;
        if (this.blastSource && this.tile) {
            game.events.dispatch(new TriggerAnimEvent(
                this.blastSource,
                this.tile,
                undefined,
                this.owner,
            ));
        }
        if (this.blastDestination && this.tile2) {
            game.events.dispatch(new TriggerAnimEvent(
                this.blastDestination,
                this.tile2,
                undefined,
                this.owner,
            ));
        }
    }
    private shouldSinkJumpjet(object: any, tile: any, map: any): boolean {        return object?.rules?.speedType === SpeedType.Hover &&
            (object?.rules?.locomotor === LocomotorType.Jumpjet ||
                object?.rules?.jumpjet === true) &&
            map?.getTileZone?.(tile) === ZoneType.Water;
    }
    onTick(l: any): boolean {
        if (0 < this.delayTicks) {
            this.delayTicks--;
        }
        if (this.delayTicks) {
            return false;
        }
        // Antares `Chronosphere.BlastSrc`/`Chronosphere.BlastDest`: the
        // source and destination cells get their own blast animation when the
        // chrono warp completes.
        this.playChronoBlasts(l);
        for (let { obj: d, destTile: g, vehiclePlacement } of this.objectsToTeleport) {
            if (d.isSpawned) {
                if (d.isBuilding?.() && !vehiclePlacement) {
                    this.teleportBuilding(d, g, l, false);
                    this.setChronoAftereffectLock(d, false);
                    continue;
                }
                if (d.isBuilding?.() && vehiclePlacement) {
                    this.teleportBuilding(d, g, l, true);
                    this.setChronoAftereffectLock(d, false);
                    continue;
                }
                let i = false, r = g ? l.map.tileOccupation.getBridgeOnTile(g) : undefined, s = l.map.getGroundObjectsOnTile(g), a = s.find((e: any) => e.isBuilding());
                var c = s.some((e: any) => l.rules.general.padAircraft.includes(e.name)), h = l.rules.general.padAircraft.includes(d.name) &&
                    !!a?.helipadTrait &&
                    !!a.dockTrait?.getAllDockTiles().includes(g) &&
                    !a.dockTrait.hasReservedDockAt(a.dockTrait.getDockNumberByTile(g)) &&
                    a.owner === d.owner;
                let e = false, n = d.rules.speedType, o = d.isInfantry();
                if (this.shouldSinkJumpjet(d, g, l.map)) {
                    d.moveTrait.teleportUnitToTile(g, r, true, false, l);
                    d.deathType = DeathType.Sink;
                    d.warpedOutTrait.setActive(false, true, l);
                    this.setChronoAftereffectLock(d, false);
                    l.destroyObject(d, { player: this.owner });
                    continue;
                }
                if (d.rules.movementZone === MovementZone.Fly) {
                    n = SpeedType.Wheel;
                }
                var u = l.map.mapBounds.isWithinBounds(g);
                if (!(h || (l.map.terrain.getPassableSpeed(g, n, o, !!r) && u))) {
                    let t = false;
                    if (!c &&
                        (0 <
                            l.map.terrain.getPassableSpeed(g, n, o, !!r, undefined, true) ||
                            !u)) {
                        if (a) {
                            i = true;
                        }
                        let e = new RadialTileFinder(l.map.tiles, l.map.mapBounds, g, { width: 1, height: 1 }, 1, 15, (e: any) => 0 <
                            l.map.terrain.getPassableSpeed(e, n, o, !!e.onBridgeLandType) &&
                            !l.map.terrain.findObstacles({ tile: e, onBridge: !!e.onBridgeLandType }, d).length);
                        u = e.getNextTile();
                        if (u) {
                            g = u;
                            r = l.map.tileOccupation.getBridgeOnTile(g);
                            s = l.map.getGroundObjectsOnTile(g);
                            t = true;
                        }
                    }
                    if (!t) {
                        d.moveTrait.teleportUnitToTile(g, r, true, false, l);
                        d.warpedOutTrait.setActive(false, true, l);
                        this.setChronoAftereffectLock(d, false);
                        if (l.map.getTileZone(g) === ZoneType.Water) {
                            d.deathType = DeathType.Sink;
                        }
                        l.destroyObject(d, { player: this.owner });
                        e = true;
                    }
                }
                for (let t of s) {
                    if (!t.isDisposed &&
                        t.isUnit() &&
                        !this.objectsToTeleport.some(({ obj: e }) => e === t) &&
                        !(t.onBridge !== !!r && t.tile === g) &&
                        !(2 < Math.abs(t.tileElevation - d.tileElevation))) {
                        if (resolveAresChronoshiftCrushable(t.rules?.aresChronoshift) === false ||
                            (d.isInfantry() && l.rules.general?.chronoInfantryCrush === false && !t.isInfantry())) {
                            this.setChronoAftereffectLock(d, false);
                            l.destroyObject(d, { player: this.owner });
                            e = true;
                            break;
                        }
                        if (t.isInfantry() &&
                            t.stance !== StanceType.Paradrop) {
                            t.deathType = DeathType.Crush;
                        }
                        l.destroyObject(t, { player: this.owner, obj: d });
                    }
                }
                if (!e) {
                    d.moveTrait.teleportUnitToTile(g, r, true, false, l);
                    if (h && a?.dockTrait) {
                        h = a.dockTrait.getAllDockTiles().indexOf(g);
                        a.dockTrait.undockUnitAt(h);
                        if (a.dockTrait.hasReservedDockAt(h)) {
                            throw new Error("Target building dock is already reserved by another unit");
                        }
                        a.dockTrait.dockUnitAt(d, h);
                    }
                    if (i) {
                        d.warpedOutTrait.setTimed(l.rules.general.chronoDelay, false, l);
                    }
                    else {
                        d.warpedOutTrait.setActive(false, true, l);
                    }
                }
            }
            this.setChronoAftereffectLock(d, false);
        }
        return true;
    }
}
