import { YR_ORDINARY_AREA_ARMOR_POLICY } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import { isOfflineSoloCampaignReplayOpts } from "@/game/gameopts/CampaignReplayOpts";
import { hasLanCanonicalHashMarker } from "@/game/gameopts/LanCanonicalHashPolicy";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";

// Supported Westwood ScriptType instructions. Reject programs containing unknown
// actions rather than manufacturing the later effects of an unexecuted action.
export type TeamScriptStep = { action: number; argument: number };
export const isStockTeamWaypointAttackAction=(action:unknown):boolean=>action===1||action===59;

// Stock RA2/YR script action 4 uses the legacy 128-wide coordinate encoding.
// The explicit Phobos edition changes this to 1000-wide coordinates; do not
// reinterpret its program (or a different extension/ordinary match) here.
export function stockTeamCellTile(context: any, argument: number) {
    if (context?.campaignMode !== true || context?.soloCampaignSelection !== true ||
        context.rules?.multiEngineerPolicy !== "legacy" ||
        context.rules?.phobosEdition !== "none" || context.rules?.npatchEdition !== "none" ||
        !Number.isSafeInteger(argument) || argument < 0) return undefined;
    const rx = argument % 128, ry = Math.floor(argument / 128);
    const tile = context.map?.tiles?.getByMapCoords?.(rx, ry);
    // Verify exact cell identity as well as the playable rectangle. Never
    // clamp an invalid script destination or treat it as a waypoint.
    return tile && tile.rx === rx && tile.ry === ry && context.map.isWithinBounds?.(tile) ? tile : undefined;
}

/** Stock ScriptType 12/38 set/clear a global flag, 40 clears a local
 * flag. Only explicitly recorded new offline solo stock missions interpret
 * them. Unmarked historical records and other compatibility profiles retain
 * their previous unsupported-program behavior. */
export function isStockTeamObjectiveAction(action: number): boolean {
    return action === 12 || action === 38 || action === 40;
}

function hasStockTeamObjectivePolicy(context: any): boolean {
    return context?.gameOpts?.stockTeamObjectiveScripts === true &&
        context.campaignMode === true && context.soloCampaignSelection === true &&
        context.rules?.multiEngineerPolicy === "legacy" &&
        context.rules?.phobosEdition === "none" && context.rules?.npatchEdition === "none" &&
        isOfflineSoloCampaignReplayOpts(context.gameOpts);
}
function validStockTeamObjectiveStep(context: any, step: TeamScriptStep): boolean {
    return hasStockTeamObjectivePolicy(context) && step.argument < (step.action === 40 ? 100 : 50);
}

/** Real in-bounds Ground waypoint identity for the narrow physical patrol. */
export function stockTeamLoopWaypoint(context: any, argument: number) {
    if (!Number.isSafeInteger(argument) || argument < 0) return undefined;
    const map=context?.map,tile=map?.getTileAtWaypoint?.(argument);
    return tile && map.tiles?.getByMapCoords?.(tile.rx,tile.ry)===tile && map.isWithinBounds?.(tile) &&
        map.getTileZone?.(tile)===ZoneType.Ground && !map.tileOccupation?.getBridgeOnTile?.(tile) ? tile : undefined;
}

export function validTeamProgram(value: unknown, context?: any): value is TeamScriptStep[] {
    if (!Array.isArray(value) || !value.length || value.length > 1024) return false;
    if(value.some(step=>step?.action===63)){
        return value.length===1&&value[0]?.action===63&&value[0].argument===0&&
            hasStockTeamObjectivePolicy(context)&&!hasLanCanonicalHashMarker(context.gameOpts)&&
            context.rules?.yrOrdinaryAreaArmorPolicy===YR_ORDINARY_AREA_ARMOR_POLICY;
    }
    if(value.some(step=>step?.action===15)){
        return value.length===1&&value[0]?.action===15&&hasStockTeamObjectivePolicy(context)&&
            !hasLanCanonicalHashMarker(context.gameOpts)&&
            context.rules?.yrOrdinaryAreaArmorPolicy===YR_ORDINARY_AREA_ARMOR_POLICY&&
            !!stockTeamLoopWaypoint(context,value[0].argument);
    }
    if(value.some(step=>isStockTeamWaypointAttackAction(step?.action))){
        return value.length===2&&isStockTeamWaypointAttackAction(value[0]?.action)&&value[1]?.action===39&&
            hasStockTeamObjectivePolicy(context)&&!hasLanCanonicalHashMarker(context.gameOpts)&&
            context.rules?.yrOrdinaryAreaArmorPolicy===YR_ORDINARY_AREA_ARMOR_POLICY&&
            !!stockTeamLoopWaypoint(context,value[0].argument)&&
            Number.isSafeInteger(value[1].argument)&&value[1].argument>=0&&value[1].argument<100;
    }
    if(value.some(step=>step?.action===5)){
        // Only one bounded positive ordinary timer between two distinct
        // real Ground waypoints, not arbitrary guard/move/control flow.
        if(value.length!==3||value[0]?.action!==3||value[1]?.action!==5||value[2]?.action!==3||
            !hasStockTeamObjectivePolicy(context)||hasLanCanonicalHashMarker(context.gameOpts)||
            !Number.isSafeInteger(value[1].argument)||value[1].argument<1||value[1].argument>120)return false;
        const a=stockTeamLoopWaypoint(context,value[0].argument),b=stockTeamLoopWaypoint(context,value[2].argument);
        return !!a&&!!b&&a!==b;
    }
    if(value.some(step=>step?.action===37)){
        // Only the verified ordinary on-map departure: one genuine ground
        // waypoint followed by terminal deletion, never combat destruction.
        return value.length===2&&value[0]?.action===3&&!!stockTeamLoopWaypoint(context,value[0].argument)&&
            value[1]?.action===37&&value[1].argument===0&&hasStockTeamObjectivePolicy(context)&&
            !hasLanCanonicalHashMarker(context.gameOpts);
    }
    const jumpIndex=value.findIndex(step=>step?.action===6);
    if(jumpIndex>=0){
        // The proved stock loop is one terminal backward jump (one-based
        // authored line number) over at least two distinct real waypoint
        // moves. No general control flow, other instruction, cargo or toggle.
        if(value.length<3||value.length>50||jumpIndex!==value.length-1||
            !hasStockTeamObjectivePolicy(context)||hasLanCanonicalHashMarker(context.gameOpts)||
            !Number.isSafeInteger(value[jumpIndex].argument)||value[jumpIndex].argument<1||
            value[jumpIndex].argument>jumpIndex-1)return false;
        const targets=value.slice(0,jumpIndex).map(step=>step?.action===3?stockTeamLoopWaypoint(context,step.argument):undefined);
        return targets.every(Boolean)&&new Set(targets).size===targets.length;
    }
    const waits=value.filter(step=>step?.action===43);
    // Native wait-until-fully-loaded is only admitted in this narrow
    // already-verified explicit ordinary carrier delivery: board, wait,
    // one genuine ground waypoint, unload, then known ownership/flags.
    if(waits.length&&(waits.length!==1||value.length<4||value[0]?.action!==14||
        value[1]?.action!==43||value[1].argument!==0||value[2]?.action!==3||
        !stockTeamLoopWaypoint(context,value[2].argument)||value[3]?.action!==8||
        value.slice(4).some(step=>![20,12,38,39,40,50].includes(step?.action))||
        !hasStockTeamObjectivePolicy(context)||hasLanCanonicalHashMarker(context.gameOpts)))return false;
    const boarding = value.filter(step => step?.action === 14);
    // Only a single explicit initial load is qualified. The other stock
    // instructions retain their existing admission, including whole-program
    // refusal for any unfamiliar argument or instruction.
    if (boarding.length && (boarding.length !== 1 || value[0]?.action !== 14 ||
        !hasStockTeamObjectivePolicy(context) || hasLanCanonicalHashMarker(context.gameOpts))) return false;
    const deploy = value.findIndex(step => step?.action === 9);
    // One ordinary stationary infantry stance change, optionally after real
    // movement and before existing flag/flash instructions. No combined cargo,
    // ownership transition, second toggle, or subsequent movement is admitted.
    if (deploy >= 0 && (!hasStockTeamObjectivePolicy(context) ||
        hasLanCanonicalHashMarker(context.gameOpts) ||
        value.slice(0, deploy).some(step => ![3, 4].includes(step?.action)) ||
        value.slice(deploy + 1).some(step => ![12, 38, 39, 40, 50].includes(step?.action)))) return false;
    return value.every(step => step && Number.isSafeInteger(step.argument) && step.argument >= 0 &&
        ([9, 14, 43].includes(step.action) ? step.argument === 0 :
            step.action === 4 ? !!stockTeamCellTile(context, step.argument) :
            isStockTeamObjectiveAction(step.action) ? validStockTeamObjectiveStep(context, step) :
            [3, 8, 20, 39, 50].includes(step.action) && (step.action !== 8 || step.argument <= 3)));
}
