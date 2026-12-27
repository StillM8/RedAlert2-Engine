import { GameStatus } from "@/game/Game";
// Saved future input, not past replay evidence: only an ordered, unique
// collection of selections matching the actual local selected unit roster.
// Version 2 is *only* the ordinary SelectUnits + unqueued map-cell Move
// pair for a single UI-selected infantry. Older v1 readers reject this tag.
export type PendingSoloCampaignSelections = ({version:1} | {version:2; rx:number; ry:number}) & {
    tick: number;
    playerId: number;
    unitIds: number[];
}
const uint32 = (value:unknown):value is number =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 0xffffffff;
export function parsePendingSoloCampaignSelections(value:unknown): PendingSoloCampaignSelections | undefined {
    if (value === undefined) return undefined;
    if (!value || typeof value !== "object") throw Error("Invalid pending solo campaign selections");
    const v=value as PendingSoloCampaignSelections;
    const keys=v.version===2 ? "playerId,rx,ry,tick,unitIds,version" : "playerId,tick,unitIds,version";
    if (Reflect.ownKeys(v).length !== keys.split(",").length || Object.keys(v).sort().join(",") !== keys ||
        (v.version !== 1 && v.version !== 2) || !uint32(v.tick) || !uint32(v.playerId) || v.playerId > 255 ||
        !Array.isArray(v.unitIds) || !v.unitIds.length || Object.keys(v.unitIds).length !== v.unitIds.length ||
        Reflect.ownKeys(v.unitIds).length !== v.unitIds.length+1)
        throw Error("Invalid pending solo campaign selections");
    const ids=new Set<number>();
    for(const id of v.unitIds) {
        if (!uint32(id) || ids.has(id)) throw Error("Invalid or duplicate pending solo campaign selection ID");
        ids.add(id);
    }
    if (v.version===2) {
        if (v.unitIds.length!==1 || !uint32(v.rx) || v.rx>65535 || !uint32(v.ry) || v.ry>65535)
            throw Error("Invalid pending solo campaign move");
        return {version:2,tick:v.tick,playerId:v.playerId,unitIds:[...v.unitIds],rx:v.rx,ry:v.ry};
    }
    return {version:1,tick:v.tick,playerId:v.playerId,unitIds:[...v.unitIds]};
}
export function validatePendingSoloCampaignSelections(game:any, player:any, state:PendingSoloCampaignSelections, viewer=false):void {
    const canonical=game.getSoloCampaignHuman?.();
    if (game.campaignMode !== true || game.soloCampaignSelection !== true || !canonical || player !== canonical ||
        (!viewer && game.localPlayer !== canonical) || canonical.playerListIndex !== state.playerId || game.getPlayer(state.playerId)!==canonical ||
        game.currentTick !== state.tick) throw Error("Pending solo campaign selections require the canonical local solo campaign boundary");
    const selected=game.getUnitSelection().getSelectedUnits();
    if (selected.length!==state.unitIds.length ||
        state.unitIds.some(id=>{
            if (!game.getWorld().hasObjectId(id)) return true;
            const unit=game.getObjectById(id);
            return !selected.includes(unit) || unit.isSpawned !== true ||
                canonical.getOwnedObjectById(id)!==unit || !game.canDispatchCampaignSelection(unit,canonical);
        }))
        throw Error("Pending solo campaign selections do not match the valid local selected units");
    if (state.version===2) {
        const unit=selected[0], tile=game.map.tiles.getByMapCoords(state.rx,state.ry);
        if (game.status!==GameStatus.Started || !unit?.isInfantry?.() || !tile || !game.map.mapBounds.isWithinBounds(tile) ||
            tile.onBridgeLandType!==undefined || game.map.tileOccupation.getBridgeOnTile(tile))
            throw Error("Invalid pending solo infantry move target or actor");
    }
}
