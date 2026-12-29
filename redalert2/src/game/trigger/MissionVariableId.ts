/** Script operands are numeric INI variable slots, not keys on the action object. */
export function scriptVariableId(value: unknown): number | undefined {
    if (typeof value === "string" && /^\d+$/.test(value.trim())) value = Number(value.trim());
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

/** Both authored INI slots and serialized trigger-manager keys share one namespace per scope. */
export function variableKey(value: unknown): string | undefined {
    const numeric = scriptVariableId(value);
    if (numeric !== undefined) return String(numeric);
    if (typeof value !== "string" || value.trim().length === 0) return undefined;
    // Named IDs are used by extension-owned variables. Invalid numeric slots must not alias them.
    if (/^[+-]?\d+$/.test(value.trim())) return undefined;
    return value;
}
