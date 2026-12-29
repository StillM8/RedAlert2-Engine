import { getZoneType, ZoneType } from "@/game/gameobject/unit/ZoneType";
import { SpeedType } from "@/game/type/SpeedType";
import { INFANTRY_SUB_CELLS } from "@/game/gameobject/unit/InfantryConstants";
import type { GameObject } from "@/game/gameobject/GameObject";
import type { Tile } from "@/game/map/TileCollection";
import { ObjectType } from "@/engine/type/ObjectType";
import { RadialTileFinder } from "@/game/map/tileFinder/RadialTileFinder";
import { SuperWeaponEffect, TileCoord } from "@/game/superweapon/SuperWeaponEffect";
import { Game } from "@/game/Game";
import { Player } from "@/game/Player";
import {
    isAresSuperWeaponInRange,
    resolveAresSuperWeaponRange,
} from "@/game/superweapon/AresSuperWeaponRange";
import {
    doesAresMutateKill,
    isAresMutateAffected,
    type AresMutateRules,
} from "@/extensions/ares/AresMutate";

// Retail hardcodes the mutation product in the exe: every infantry in the
// area becomes a Brute owned by the player who fired.
const MUTATION_PRODUCT = "BRUTE";
const DEFAULT_RANGE = 4;

/** Yuri's Genetic Mutator. */
export class GeneticConverterEffect extends SuperWeaponEffect {
    private readonly range: number;
    private readonly superWeaponRange?: readonly number[];
    /** Antares `Mutate.*`: the mutator's target selection switches. */
    private readonly mutateRules?: AresMutateRules;

    constructor(
        type: any,
        owner: Player,
        tile: TileCoord,
        range?: number,
        superWeaponRange?: readonly number[],
        mutateRules?: AresMutateRules,
    ) {
        super(type, owner, tile);
        this.range = range && range > 0 ? range : DEFAULT_RANGE;
        this.superWeaponRange = superWeaponRange?.slice();
        this.mutateRules = mutateRules;
    }

    onStart(game: Game): void {
        if (!game.rules.hasObject(MUTATION_PRODUCT, ObjectType.Infantry)) {
            console.warn(`Mutation product "${MUTATION_PRODUCT}" missing from rules, skipping.`);
            return;
        }
        const bruteRules = game.rules.getObject(MUTATION_PRODUCT, ObjectType.Infantry);
        const victims: any[] = [];
        if (this.superWeaponRange !== undefined) {
            const range = resolveAresSuperWeaponRange(this.superWeaponRange, {
                widthOrRange: 3,
                height: 3,
            });
            for (const object of (game as any).getWorld().getAllObjects()) {
                if (object.isInfantry() &&
                    !object.isDestroyed &&
                    !object.rules.missileSpawn &&
                    object.name !== MUTATION_PRODUCT &&
                    isAresSuperWeaponInRange(this.tile, object, range, (game as any).map.tileOccupation)) {
                    victims.push(object);
                }
            }
        }
        else {
            const tileFinder = new RadialTileFinder(game.map.tiles, game.map.mapBounds, this.tile, { width: 1, height: 1 }, 0, Math.max(0, Math.ceil(this.range)), () => true);
            let tile;
            while ((tile = tileFinder.getNextTile())) {
                for (const object of game.map.getGroundObjectsOnTile(tile)) {
                    if (object.isInfantry() &&
                        object.tile === tile &&
                        !object.isDestroyed &&
                        !object.rules.missileSpawn &&
                        object.name !== MUTATION_PRODUCT) {
                        victims.push(object);
                    }
                }
            }
        }
        for (const victim of victims) {
            const homeTile = victim.tile;
            // Antares `Mutate.IgnoreCyborg`/`Mutate.IgnoreNotHuman` decide
            // whether the mutator affects this infantry at all.
            if (!isAresMutateAffected(this.mutateRules, victim.rules)) {
                continue;
            }
            // Antares `Mutate.KillNatural`: natural infantry are killed
            // instead of mutated, so they leave no mutation product behind.
            if (doesAresMutateKill(this.mutateRules, victim.rules)) {
                game.destroyObject(victim, { player: this.owner }, true);
                continue;
            }
            // Immediate destroy: mutation vaporizes the body without death
            // weapons or chain explosions.
            game.destroyObject(victim, { player: this.owner }, true);
            if (game.rules.npatchEdition === "extended-169" && victim.zone === ZoneType.Ground &&
                !victim.onBridge && homeTile.onBridgeLandType === undefined && bruteRules.speedType === SpeedType.Foot) {
                // Decide occupancy before allocating a product or assigning it to the
                // firing house. A completely blocked landing consumes the victim
                // but leaves no product behind and no pending retry after the effect.
                let selectedSubCell: number | undefined;
                const spawnTile = new RadialTileFinder(game.map.tiles, game.map.mapBounds,
                    homeTile, { width: 1, height: 1 }, 0, 2, (candidate: Tile) => {
                        if (candidate.onBridgeLandType !== undefined || getZoneType(candidate.landType) !== ZoneType.Ground ||
                            Math.abs(candidate.z - homeTile.z) >= 2 ||
                            game.map.terrain.getPassableSpeed(candidate, bruteRules.speedType, true, false) <= 0) return false;
                        selectedSubCell = INFANTRY_SUB_CELLS.find(subCell => {
                            // Terrain's prospective-stop query needs the type, rules
                            // and intended subcell, not a live allocated GameObject.
                            const prospective = {
                                rules: bruteRules, isInfantry: () => true,
                                position: { desiredSubCell: subCell },
                            } as unknown as GameObject;
                            return !game.map.terrain.findObstacles({ tile: candidate, onBridge: false }, prospective).length;
                        });
                        return selectedSubCell !== undefined;
                    }).getNextTile();
                if (!spawnTile || selectedSubCell === undefined) continue;
                const brute = (game as any).createUnitForPlayer(bruteRules, this.owner);
                brute.position.subCell = selectedSubCell;
                game.spawnObject(brute, spawnTile);
                continue;
            }
            const brute = (game as any).createUnitForPlayer(bruteRules, this.owner);
            let fallbackTile: any;
            const spawnTile = new RadialTileFinder(game.map.tiles, game.map.mapBounds, homeTile, { width: 1, height: 1 }, 0, 2, (candidate: any) => {
                const isValid = game.map.terrain.getPassableSpeed(candidate, brute.rules.speedType, true, false) > 0 &&
                    Math.abs(candidate.z - homeTile.z) < 2 &&
                    !game.map.terrain.findObstacles({ tile: candidate, onBridge: undefined }, brute).length;
                if (!fallbackTile && isValid) {
                    fallbackTile = candidate;
                }
                return isValid;
            }).getNextTile() ?? fallbackTile ?? homeTile;
            game.spawnObject(brute, spawnTile);
        }
    }
}
