/**
 * Splitting and reassembling content archives that exceed the browser's
 * per-file storage limit.
 *
 * Chromium's Origin Private File System refuses to store a single file larger
 * than roughly 400 MiB, and the retail and mod archives go well past that:
 * Mental Omega's theme archive is about 750 MiB and several of its expansion
 * archives are over 250 MiB. Importing such an archive therefore failed with a
 * quota error, and the whole install was rejected.
 *
 * The fix is to store a large archive as a sequence of numbered parts and
 * reassemble them on read. The parts live beside the original name with a
 * suffix, so the on-disk layout stays predictable and the presence of parts
 * is self-describing.
 */

/** The suffix that marks a stored part of a split file. */
export const SPLIT_PART_SUFFIX = ".part";

/**
 * The largest single file the browser will store.
 *
 * The limit is a browser implementation detail, so this is deliberately
 * conservative: a part that fits here fits everywhere the engine runs.
 */
export const MAX_STORED_FILE_BYTES = 256 * 1024 * 1024;

/**
 * The part naming scheme: `<name>.part000`, `<name>.part001`, ...
 *
 * The fixed width keeps the parts in sorted order, which matters because the
 * reassembly must restore the original byte order exactly.
 */
export function splitPartName(fileName: string, index: number): string {
    return `${fileName}${SPLIT_PART_SUFFIX}${String(index).padStart(3, "0")}`;
}

/** True when a stored name is a split part rather than a whole file. */
export function isSplitPartName(name: string): boolean {
    return name.includes(SPLIT_PART_SUFFIX);
}

/** The index a split part carries, or undefined when the name is not a part. */
export function splitPartIndex(name: string): number | undefined {
    const marker = name.lastIndexOf(SPLIT_PART_SUFFIX);
    if (marker < 0) return undefined;
    const tail = name.slice(marker + SPLIT_PART_SUFFIX.length);
    if (!/^\d+$/.test(tail)) return undefined;
    return Number(tail);
}

/** The original file name a split part belongs to. */
export function splitPartSourceName(name: string): string {
    const marker = name.lastIndexOf(SPLIT_PART_SUFFIX);
    return marker < 0 ? name : name.slice(0, marker);
}

/**
 * The parts that make up a split file, in order.
 *
 * The caller passes the candidate names because the file system handle is
 * async; this function only does the ordering.
 */
export function orderedSplitParts(candidateNames: readonly string[], sourceName: string): string[] {
    return candidateNames
        .filter((name) => splitPartSourceName(name).toLowerCase() === sourceName.toLowerCase())
        .filter((name) => splitPartIndex(name) !== undefined)
        .sort((left, right) => (splitPartIndex(left) ?? 0) - (splitPartIndex(right) ?? 0));
}
