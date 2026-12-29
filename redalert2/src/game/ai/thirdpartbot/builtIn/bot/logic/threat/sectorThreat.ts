import { Box2, GameApi, GameMath, MapApi, PlayerData, Vector2 } from "../../../game-api";
import { Sector, SectorAndDist } from "../map/sectorUtils";

export function calculateSectorThreat(startX: number, startY: number, sectorSize: number, gameApi: GameApi, playerData: PlayerData) {
    const unitsInArea = gameApi.getUnitsInArea(new Box2(new Vector2(startX, startY), new Vector2(startX + sectorSize, startY + sectorSize)));

    let threat = 0;
    for (const unitId of unitsInArea) {
        const unit = gameApi.getGameObjectData(unitId);
        if (!unit || !unit.owner) {
            continue;
        }
        if (unit.owner === playerData.name) {
            threat -= unit.maxHitPoints ?? 1;
            continue;
        }
        if (gameApi.areAlliedPlayers(playerData.name, unit.owner)) {
            continue;
        }
        const owner = gameApi.getPlayerData(unit.owner);
        if (!owner.isCombatant) {
            continue;
        }
        threat += unit.maxHitPoints ?? 1;
    }
    return threat;
}

export function calculateDiffuseSectorThreat(sector: Sector, neighbours: SectorAndDist[]) {
    // the objective is for a cell's threat to slowly spread (diffuse) into its neighbouring cells.
    const connectedSectorIds = new Set(sector.connectedSectorIds);
    const totalNeighbourThreat = (sector.threatLevel ?? 0) + neighbours.reduce((acc, cV) => acc + (cV.sector.threatLevel ?? 0), 0);
    // Based on the max of the closest _connected_ sectors
    const maxOfNeighboursThreat = neighbours
        .filter((n) => connectedSectorIds.has(n.sector.id))
        .reduce((pV, cV) => Math.max(pV, (cV.sector.diffuseThreatLevel ?? 0) * cV.dist), 0);
    return Math.max(totalNeighbourThreat, maxOfNeighboursThreat * 0.95);
}

/**
 * The tiberium value of a sector.
 *
 * Antares' `AINoTibFactor` scales how much the AI cares about tiberium: a
 * factor of 2 makes tiberium twice as valuable, a factor below 1 makes the AI
 * ignore it. The factor of 1 is the bot's current behaviour.
 */
export function calculateMoney(
    startX: number,
    startY: number,
    size: number,
    mapApi: MapApi,
    noTibFactor: number = 1,
) {
    const raw = mapApi
        .getTilesInRect({ x: startX, y: startY, width: size, height: size})
        .map((t) => mapApi.getTileResourceData(t)).map((t) => t ? t.gems + t.ore : 0)
        .reduce((pV, cV) => pV + cV, 0);
    if (noTibFactor === 1) {
        return raw;
    }
    return raw * noTibFactor;
}