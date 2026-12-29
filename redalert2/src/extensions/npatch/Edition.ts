/** Data-only profile declaration. "NPatch" alone is not a version. */
export type NpatchEdition = "none" | "extended-169";
export function resolveNpatchEdition(extensions: readonly string[] = []): NpatchEdition {
    return extensions.includes("npatch-extended-169") ? "extended-169" : "none";
}
