import { gamePathKey, tryNormalizeGamePath } from "@/engine/GamePath";
import { splitPartIndex, splitPartSourceName } from "@/content/largeContentFiles";
import {
    scanExtensionIniSources, type AresFeatureUsage, type IniKeyReference, type IniScanSource,
} from "@/extensions/ares/AresCompatibilityScanner";

export interface ModScanDirectory {
    getEntries(): Iterable<string> | AsyncIterable<string>;
    getEntriesRecursive?(): AsyncIterable<string> | Iterable<string>;
    getRawFile(name: string): Promise<{ size?: number; text(): Promise<string> }>;
}

/** Raw declaration locations, never raw INI values from user files. */
export type ModScanReference = Pick<IniKeyReference, "source" | "section" | "key" | "line">;
export type ModScanFeature = Omit<AresFeatureUsage, "references"> & { references: ModScanReference[] };

export interface ModCompatibilityScan {
    available: boolean;
    /** Root only if the directory provider cannot enumerate nested paths. */
    recursive: boolean;
    /** Actual paths read, including empty/comment-only INIs. */
    sources: string[];
    /** Paths known but not read (or ambiguous in the Windows path namespace). */
    unreadSources: { path: string; reason: "unreadable" | "limit" | "ambiguous" }[];
    inventoryIncomplete: boolean;
    featureUsage: ModScanFeature[];
    /** Count of section/key pairs that the heuristic scanner cannot classify. */
    unclassifiedKeys: number;
    unclassifiedExamples: (ModScanReference & { occurrences: number })[];
    /** File-name inventory only; not proof a binary is required at runtime. */
    nativeFiles: string[];
    /** MIX entries are not opened by this advisory scan. */
    archiveFiles: string[];
}

const MAX_INVENTORY_ENTRIES = 20_000;
const MAX_INI_FILES = 256;
const MAX_INI_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_INI_BYTES = 8 * 1024 * 1024;
const MAX_TOTAL_INI_LINES = 120_000;
const MAX_REFERENCE_EXAMPLES = 3;
const MAX_UNCLASSIFIED_EXAMPLES = 30;

export function unavailableModScan(): ModCompatibilityScan {
    return {
        available: false, recursive: false, sources: [], unreadSources: [], inventoryIncomplete: true,
        featureUsage: [], unclassifiedKeys: 0, unclassifiedExamples: [], nativeFiles: [], archiveFiles: [],
    };
}

function referenceLocation(reference: IniKeyReference): ModScanReference {
    const { source, section, key, line } = reference;
    return { source, section, key, line };
}

/**
 * Best-effort inventory of loose declarations, independent of mod name,
 * runtime profile or filename suffix. This is not the effective merged INI:
 * inactive mode variants, includes and launcher configuration may all appear.
 * Do not mount multi-GB MIX archives or execute/read native modules here.
 */
export async function scanModDirectory(directory: ModScanDirectory, signal?: AbortSignal): Promise<ModCompatibilityScan> {
    const scan = unavailableModScan();
    if (signal?.aborted) return scan;
    scan.available = true;
    scan.recursive = typeof directory.getEntriesRecursive === "function";
    scan.inventoryIncomplete = false;
    const paths = new Map<string, Set<string>>();
    const archiveNames = new Set<string>();
    const nativeNames = new Set<string>();
    const splitInis = new Set<string>();
    let visited = 0;
    try {
        for await (const entry of scan.recursive ? directory.getEntriesRecursive!() : directory.getEntries()) {
            if (signal?.aborted) return unavailableModScan();
            if (++visited > MAX_INVENTORY_ENTRIES) {
                scan.inventoryIncomplete = true;
                break;
            }
            const path = tryNormalizeGamePath(entry);
            if (!path) {
                scan.inventoryIncomplete = true;
                continue;
            }
            const sourcePath = splitPartIndex(path) === undefined ? path : splitPartSourceName(path);
            const key = gamePathKey(sourcePath);
            if (/\.mix$/i.test(key)) archiveNames.add(sourcePath);
            if (/\.(?:dll|exe|asi)$/i.test(key)) nativeNames.add(sourcePath);
            if (!key.endsWith(".ini") || /(?:^|\/)modcd\.ini$/i.test(key)) continue;
            const names = paths.get(key) ?? new Set<string>();
            names.add(sourcePath);
            paths.set(key, names);
            // Do not materialize an oversized split INI, even for size checks.
            if (sourcePath !== path) splitInis.add(key);
        }
    } catch {
        scan.inventoryIncomplete = true;
    }
    if (signal?.aborted) return unavailableModScan();
    scan.archiveFiles = [...archiveNames].sort();
    scan.nativeFiles = [...nativeNames].sort();

    const sources: IniScanSource[] = [];
    const encoder = new TextEncoder();
    let readBudget = 0;
    let attempts = 0;
    let totalLines = 0;
    const ordered = [...paths].sort(([left], [right]) => left.localeCompare(right, "en-US"));
    for (const [key, names] of ordered) {
        if (signal?.aborted) return unavailableModScan();
        if (names.size > 1) {
            for (const path of names) scan.unreadSources.push({ path, reason: "ambiguous" });
            continue;
        }
        const path = [...names][0];
        if (splitInis.has(key) || ++attempts > MAX_INI_FILES || readBudget >= MAX_TOTAL_INI_BYTES) {
            scan.unreadSources.push({ path, reason: "limit" });
            continue;
        }
        try {
            const file = await directory.getRawFile(path);
            if (signal?.aborted) return unavailableModScan();
            if (file.size !== undefined && (file.size > MAX_INI_BYTES || file.size + readBudget > MAX_TOTAL_INI_BYTES)) {
                scan.unreadSources.push({ path, reason: "limit" });
                continue;
            }
            const contents = await file.text();
            if (signal?.aborted) return unavailableModScan();
            const size = encoder.encode(contents).length;
            let lines = 1;
            for (let i = 0; i < contents.length; ++i) if (contents.charCodeAt(i) === 10) lines++;
            if (size > MAX_INI_BYTES || size + readBudget > MAX_TOTAL_INI_BYTES || lines + totalLines > MAX_TOTAL_INI_LINES) {
                scan.unreadSources.push({ path, reason: "limit" });
                continue;
            }
            readBudget += size;
            totalLines += lines;
            sources.push({ name: path, contents });
            scan.sources.push(path);
        } catch {
            scan.unreadSources.push({ path, reason: "unreadable" });
        }
    }
    if (signal?.aborted) return unavailableModScan();
    const report = scanExtensionIniSources(sources);
    scan.featureUsage = report.featureUsage.map(({ references, ...usage }) => ({
        ...usage, references: references.slice(0, MAX_REFERENCE_EXAMPLES).map(referenceLocation),
    }));
    scan.unclassifiedKeys = report.uniqueUnclassifiedKeys;
    const unclassified = new Map<string, ModScanReference & { occurrences: number }>();
    for (const ref of report.references) {
        if (ref.classification !== "unclassified") continue;
        const key = ref.key.toLocaleLowerCase("en-US");
        const existing = unclassified.get(key);
        if (existing) existing.occurrences++;
        else unclassified.set(key, { ...referenceLocation(ref), occurrences: 1 });
    }
    scan.unclassifiedExamples = [...unclassified.values()]
        .sort((a, b) => b.occurrences - a.occurrences || a.key.localeCompare(b.key))
        .slice(0, MAX_UNCLASSIFIED_EXAMPLES);
    return scan;
}
