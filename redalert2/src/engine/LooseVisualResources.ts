/** Game artwork that the engine can load loose as well as from a mounted MIX. */
export const looseVisualExtensions = [
    "shp", "pal", "pcx", "vxl", "hva",
    // TMP terrain and theater-specific sprites use the theater suffix, not .tmp/.shp.
    "tem", "sno", "urb", "ubn", "des", "lun",
] as const;
export function isLooseVisualResource(path: string): boolean {
    const dot = path.lastIndexOf(".");
    return dot >= 0 && looseVisualExtensions.some(ext => ext === path.slice(dot + 1).toLowerCase());
}
