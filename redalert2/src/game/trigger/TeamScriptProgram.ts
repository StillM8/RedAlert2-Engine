// Supported Westwood ScriptType instructions. Reject programs containing unknown
// actions rather than manufacturing the later effects of an unexecuted action.
export type TeamScriptStep = { action: number; argument: number };
export function validTeamProgram(value: unknown): value is TeamScriptStep[] {
    if (!Array.isArray(value) || !value.length || value.length > 1024) return false;
    return value.every(step => step && Number.isSafeInteger(step.argument) && step.argument >= 0 &&
        [3, 8, 20, 39, 50].includes(step.action) && (step.action !== 8 || step.argument <= 3));
}
