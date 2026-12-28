// Supported Westwood ScriptType instructions. Reject programs containing unknown
// actions rather than manufacturing the later effects of an unexecuted action.
export type TeamScriptStep = { action: number; argument: number };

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

export function validTeamProgram(value: unknown, context?: any): value is TeamScriptStep[] {
    if (!Array.isArray(value) || !value.length || value.length > 1024) return false;
    return value.every(step => step && Number.isSafeInteger(step.argument) && step.argument >= 0 &&
        (step.action === 4 ? !!stockTeamCellTile(context, step.argument) :
            [3, 8, 20, 39, 50].includes(step.action) && (step.action !== 8 || step.argument <= 3)));
}
