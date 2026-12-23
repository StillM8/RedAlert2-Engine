/** Game artwork that the engine can load loose as well as from a mounted MIX. */
export const looseVisualExtensions = ["shp", "pal", "pcx", "vxl", "hva"] as const;
export function isLooseVisualResource(path: string): boolean {
    const dot = path.lastIndexOf(".");
    return dot >= 0 && looseVisualExtensions.some(ext => ext === path.slice(dot + 1).toLowerCase());
}
