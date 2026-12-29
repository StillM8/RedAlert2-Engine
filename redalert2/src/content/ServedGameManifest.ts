import { gamePathKey,tryNormalizeGamePath } from "@/engine/GamePath";

/**
 * The picker and runtime mount must agree on which served inventories are
 * usable. One malformed entry invalidates the inventory, rather than letting
 * a local fallback inherit an untrusted/unsound partial directory.
 */
export function parseServedGameFiles(manifest: unknown): string[] | undefined {
    const files = manifest && typeof manifest === "object"
        ? (manifest as { files?: unknown }).files
        : undefined;
    if (!Array.isArray(files) || files.length === 0) return undefined;
    const seen = new Set<string>();
    for (const name of files) {
        if (typeof name !== "string") return undefined;
        const normalized = tryNormalizeGamePath(name);
        if (!normalized) return undefined;
        // HttpDirectory refuses ambiguous exact Windows path identities.
        // Readiness must never count such a required file as usable. Keep
        // distinct full paths (including provider-copy generations) and the
        // original server spelling for a valid inventory.
        const key = gamePathKey(normalized);
        if (seen.has(key)) return undefined;
        seen.add(key);
    }
    return files as string[];
}
