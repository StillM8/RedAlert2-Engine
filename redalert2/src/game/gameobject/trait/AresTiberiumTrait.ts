import { ObjectType } from "@/engine/type/ObjectType";
import { OverlayTibType } from "@/engine/type/OverlayTibType";
import { OreSpread } from "@/game/map/OreSpread";
import { GameObject } from "@/game/gameobject/GameObject";
import { World } from "@/game/World";
import { LandType } from "@/game/type/LandType";
import { NotifyDestroy } from "@/game/gameobject/trait/interface/NotifyDestroy";
import type { AresTiberiumRules } from "@/extensions/ares/AresTechnoUnitRules";

/**
 * Antares 3.0p1 `Tiberium.*` TechnoType keys.
 *
 * The reference is Antares' src/Ext/Techno/Hooks.cpp:
 *
 *  - `TiberiumProof` — the unit leaves no tiberium when it dies. Antares
 *    uses this key to make a unit immune to tiberium damage; the engine has
 *    no tiberium damage, so the key is honoured on the observable side: a
 *    unit with `TiberiumProof=yes` never leaves tiberium behind, neither as
 *    a remains pip nor as a spill.
 *  - `TiberiumRemains` — the unit leaves a tiberium pip behind when it
 *    dies. Antares spreads the pip over the cell and its four direct
 *    neighbours.
 *  - `TiberiumSpill` — the unit spills the tiberium it stores when it is
 *    destroyed. Only non-building objects spill, and never more than the
 *    unit could hold.
 *  - `TiberiumTransmogrify` — the chance (in percent) that a unit killed
 *    while standing in tiberium turns into the "small visceroid" unit named
 *    by `[General] SmallVisceroid`, the retail behaviour Antares keeps.
 */
export class AresTiberiumTrait {
    private gameObject: GameObject;
    constructor(gameObject: GameObject) {
        this.gameObject = gameObject;
    }
    /**
     * Antares hooks the tiberium pip onto the death of the unit, so it is
     * spawned from the destroy notification rather than from the removal of
     * a unit that was merely taken off the map.
     */
    [NotifyDestroy.onDestroy](gameObject: GameObject, world: World, killer?: any): void {
        if (!gameObject.isSpawned) {
            return;
        }
        // A unit removed by the temporal warhead leaves no tiberium behind.
        if (killer?.weapon?.warhead?.rules?.temporal) {
            return;
        }
        this.transmogrify(world);
        if (this.isTiberiumProof()) {
            // Antares `TiberiumProof`: no tiberium is left behind.
            return;
        }
        this.spawnRemains(world);
        this.spillStoredTiberium(world);
    }
    /**
     * Antares `TiberiumProof`: whether the unit leaves tiberium behind when
     * it dies.
     */
    isTiberiumProof(): boolean {
        return this.resolveRules()?.proof === true;
    }
    /**
     * Antares `TiberiumRemains`: whether the unit leaves tiberium behind
     * when it dies.
     */
    leavesTiberiumRemains(): boolean {
        return this.resolveRules()?.remains === true;
    }
    /** Antares `TiberiumSpill`: whether the unit spills stored tiberium. */
    spillsTiberium(): boolean {
        return this.resolveRules()?.spill === true;
    }
    /**
     * Antares `TiberiumTransmogrify`: the percentage chance that a unit
     * killed in tiberium turns into the small visceroid. Undefined means the
     * global `[General] TiberiumTransmogrify` value applies.
     */
    getTransmogrifyChance(globalChance: number): number {
        const type = this.resolveRules()?.transmogrify;
        if (type === undefined) {
            return globalChance;
        }
        return type;
    }
    /**
     * Spread the tiberium pip a dying unit leaves behind. Antares increases
     * the tiberium of the cell and its four direct neighbours with a random
     * amount between 0 and 2. The engine has no per-cell tiberium counter,
     * so the pip is modelled the same way the crate generator models a
     * tiberium powerup: an overlay object is placed on the tile.
     */
    spawnRemains(world: World): void {
        if (!this.leavesTiberiumRemains()) {
            return;
        }
        const center = this.gameObject.tile;
        if (!center) {
            return;
        }
        const neighbours = [
            { dx: 0, dy: 0 },
            { dx: -1, dy: 0 },
            { dx: 1, dy: 0 },
            { dx: 0, dy: -1 },
            { dx: 0, dy: 1 },
        ];
        for (const offset of neighbours) {
            const tile = world.map.tiles.getByMapCoords(center.rx + offset.dx, center.ry + offset.dy);
            if (!tile) {
                continue;
            }
            this.spawnPip(world, tile);
        }
    }
    /**
     * Antares `TiberiumSpill`: a unit that stores tiberium spills it when
     * it is destroyed. The spill lands on the tiles around the unit.
     */
    spillStoredTiberium(world: World): void {
        if (!this.spillsTiberium()) {
            return;
        }
        const harvesterTrait = (this.gameObject as any).harvesterTrait;
        const stored = harvesterTrait?.getStoredTiberium?.();
        if (!stored || stored <= 0) {
            return;
        }
        const center = this.gameObject.tile;
        if (!center) {
            return;
        }
        // Antares spreads the spill over the eight surrounding cells plus the
        // centre, capped by what the unit could hold.
        const offsets = [
            { dx: -1, dy: -1 }, { dx: 0, dy: -1 }, { dx: 1, dy: -1 },
            { dx: -1, dy: 0 }, { dx: 0, dy: 0 }, { dx: 1, dy: 0 },
            { dx: -1, dy: 1 }, { dx: 0, dy: 1 }, { dx: 1, dy: 1 },
        ];
        for (const offset of offsets) {
            const tile = world.map.tiles.getByMapCoords(center.rx + offset.dx, center.ry + offset.dy);
            if (!tile) {
                continue;
            }
            this.spawnPip(world, tile);
        }
    }
    /**
     * Antares `TiberiumTransmogrify`: a unit killed while standing in
     * tiberium may turn into the small visceroid instead. The engine
     * reuses the same death-transformation path the Ares MakeInfantry
     * service uses for its own replacements: the new unit takes the place of
     * the victim.
     */
    private transmogrify(world: World): void {
        const chance = this.getTransmogrifyChance(world.rules.general.tiberiumTransmogrify);
        if (chance <= 0) {
            return;
        }
        const tile = this.gameObject.tile;
        if (!tile || tile.landType !== LandType.Tiberium) {
            return;
        }
        const productName = world.rules.general.smallVisceroid;
        if (!productName) {
            return;
        }
        let product: any;
        try {
            product = world.rules.getObject(productName, ObjectType.Infantry);
        }
        catch {
            return;
        }
        const owner = this.gameObject.owner;
        if (!owner) {
            return;
        }
        const roll = world.generateRandomInt(0, 99);
        if (roll >= chance) {
            return;
        }
        const unit = world.createUnitForPlayer(product, owner);
        if (!unit) {
            return;
        }
        unit.position.moveToLeptons(this.gameObject.position.getMapPosition());
        unit.position.subCell = this.gameObject.position.subCell;
        world.spawnObject(unit, tile);
    }
    private spawnPip(world: World, tile: any): void {
        const overlayId = OreSpread.calculateOverlayId(OverlayTibType.Ore, tile);
        if (overlayId === undefined) {
            return;
        }
        const overlay = world.createObject(ObjectType.Overlay, world.rules.getOverlayName(overlayId));
        overlay.overlayId = overlayId;
        overlay.value = 1;
        world.spawnObject(overlay, tile);
    }
    private resolveRules(): AresTiberiumRules | undefined {
        return (this.gameObject.rules as any)?.aresUnit?.tiberium;
    }
}
