import { TerrainType } from '@/engine/type/TerrainType';
import { RadialTileFinder } from '@/game/map/tileFinder/RadialTileFinder';
import { FactoryType } from '@/game/rules/TechnoRules';
import { MovementZone } from '@/game/type/MovementZone';
import { SpeedType } from '@/game/type/SpeedType';
import { Tile } from '@/game/map/Tile';
import { GameMap } from '@/game/GameMap';
import { GameObject } from '@/game/gameobject/GameObject';
import { getFoundationCells } from '@/game/art/Foundation';
type RallyContext = {
    map: GameMap;
};
export class RallyTrait {
    private rallyPoint?: Tile;
    getRallyPoint(): Tile | undefined {
        return this.rallyPoint;
    }
    changeRallyPoint(targetTile: Tile, gameObject: GameObject, world: RallyContext): void {
        const validPoint = this.findValidRallyPoint(gameObject, targetTile, world.map);
        if (validPoint) {
            this.rallyPoint = validPoint;
        }
    }
    findValidRallyPoint(gameObject: GameObject, targetTile: Tile, map: GameMap): Tile | undefined {
        const finder = new RadialTileFinder(map.tiles, map.mapBounds, targetTile, { width: 1, height: 1 }, 0, 20, (tile) => (gameObject.rules.naval || tile.terrainType !== TerrainType.Water) &&
            !map.tileOccupation.isTileOccupiedBy(tile, gameObject));
        let validTile = finder.getNextTile();
        if (!validTile && gameObject.factoryTrait?.type === FactoryType.NavalUnitType) {
            for (const cell of getFoundationCells(gameObject.getFoundation())) {
                const tile = map.tiles.getByMapCoords(gameObject.tile.rx + cell.x, gameObject.tile.ry + cell.y);
                if (tile && map.terrain.getPassableSpeed(tile, SpeedType.Float, false, false) > 0) {
                    validTile = tile;
                    break;
                }
                if (validTile)
                    break;
            }
        }
        return validTile;
    }
    findRallyNodeForUnit(unit: GameObject, map: GameMap): {
        tile: Tile;
        onBridge?: any;
    } | undefined {
        if (this.rallyPoint) {
            const rallyTile = this.findRallyPointforUnit(unit, this.rallyPoint, map, true);
            return {
                tile: rallyTile,
                onBridge: unit.rules.naval ? undefined : map.tileOccupation.getBridgeOnTile(rallyTile)
            };
        }
    }
    findRallyPointforUnit(unit: GameObject, targetTile: Tile, map: GameMap, checkBuildings: boolean, targetElevation?: number): Tile {
        const bridge = unit.rules.naval ? undefined : map.tileOccupation.getBridgeOnTile(targetTile);
        return this.findRallyTile(targetTile, map, bridge, unit.rules.speedType, unit.isInfantry(),
            unit.rules.movementZone === MovementZone.Fly, checkBuildings, targetElevation,
            (tile, tileBridge) => map.terrain.findObstacles({ tile, onBridge: tileBridge }, unit as any).length > 0) ?? targetTile;
    }
    /** The same deterministic rally resolver, but a paid ordinary naval
     * spawn has no valid fallback when every eligible cell is blocked. */
    findOrdinaryNavalSpawnTile(targetTile: Tile, map: GameMap, targetElevation: number): Tile | undefined {
        return this.findRallyTile(targetTile, map, undefined, SpeedType.Float, false, false, false, targetElevation,
            (tile, tileBridge) => map.terrain.hasOrdinaryNavalSpawnObstacle({ tile, onBridge: tileBridge }));
    }
    /** The ordinary foot retry needs a legal outside-ground tile, not the
     * legacy target fallback when the rally search finds nothing. */
    findOrdinaryInfantryRetryTile(unit: NonNullable<Parameters<GameMap["terrain"]["findObstacles"]>[1]>, targetTile: Tile, map: GameMap, targetElevation: number, maxDistance = 5): Tile | undefined {
        return this.findRallyTile(targetTile, map, undefined, SpeedType.Foot, true, false, true, targetElevation,
            (tile, tileBridge) => !!tileBridge || map.terrain.findObstacles({ tile, onBridge: undefined }, unit).length > 0,
            maxDistance);
    }
    private findRallyTile(targetTile: Tile, map: GameMap, bridge: ReturnType<GameMap["tileOccupation"]["getBridgeOnTile"]>,
        speedType: SpeedType, infantry: boolean, flying: boolean, checkBuildings: boolean, targetElevation: number | undefined,
        hasObstacles: (tile: Tile, bridge: ReturnType<GameMap["tileOccupation"]["getBridgeOnTile"]>) => boolean, maxDistance = 5): Tile | undefined {
        const finder = new RadialTileFinder(map.tiles, map.mapBounds, targetTile, { width: 1, height: 1 }, 0, maxDistance, (tile) => {
            const tileBridge = !bridge || bridge.isHighBridge()
                ? map.tileOccupation.getBridgeOnTile(tile)
                : undefined;
            return ((flying || !hasObstacles(tile, tileBridge)) &&
                (targetElevation === undefined || Math.abs(targetElevation - (tile.z + (tileBridge?.tileElevation ?? 0))) < 4) &&
                (!checkBuildings || !map.getObjectsOnTile(tile).find(obj => obj.isBuilding() && !obj.isDestroyed)) &&
                (flying || map.terrain.getPassableSpeed(tile, speedType, infantry, !!tileBridge) > 0));
        });
        return finder.getNextTile();
    }
}
