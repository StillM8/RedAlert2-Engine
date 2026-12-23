import { gamePathKey, normalizeGamePath } from "@/engine/GamePath";

/** Strip one unambiguous distribution folder; never flatten inner paths or mix sibling packages. */
export function stripCommonArchiveRoot(
    paths: readonly string[],
    directoryPaths: readonly string[] = [],
): string[] {
    const files = paths.map((path) => normalizeGamePath(path));
    if (!files.length) {
        return [];
    }
    const firstParts = files[0].split("/");
    if (firstParts.length < 2) {
        return files;
    }
    const rootKey = gamePathKey(firstParts[0]);
    // These are authored game paths, not distribution wrappers. For example,
    // an add-on ZIP containing only MapsMO/Standard/Arena.map must keep MapsMO.
    if (/^(?:ini|rules|art|ai|maps(?:md|mo\d*)?|campaigns?|missions?(?:md|mo)?|resources|sound|taunts|theater|theatre)$/i.test(rootKey)) {
        return files;
    }
    if (files.some((path) => {
        const parts = path.split("/");
        return parts.length < 2 || gamePathKey(parts[0]) !== rootKey;
    })) {
        return files;
    }
    const directories = directoryPaths.map((path) => normalizeGamePath(path));
    const allEntriesUnderRoot = directories.every((path) => gamePathKey(path.split("/")[0]) === rootKey);
    if (!allEntriesUnderRoot) {
        return files;
    }
    return files.map((path) => path.split("/").slice(1).join("/"));
}
