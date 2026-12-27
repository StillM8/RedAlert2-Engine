/** The reference indexes these groups by INI declaration order, not by key
 * spelling. Unknown types are skipped without discarding their group.
 * Preserve duplicate types and authored ordering inside each group. */
export function readPhobosAITargetTypes(
    entries: Iterable<string | string[]> | undefined,
    registeredTypes: Iterable<string>,
): readonly (readonly string[])[] {
    if (!entries) return [];
    const known = new Set(Array.from(registeredTypes, id => id.toLowerCase()));
    return Array.from(entries, value => {
        const text = Array.isArray(value) ? value.join(",") : value;
        return text.split(/[\s,]+/).map(token => token.toLowerCase()).filter(token => known.has(token));
    });
}
