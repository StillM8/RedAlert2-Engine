import { isLooseVisualResource } from "../../engine/LooseVisualResources";
import { AudioBagFile } from "../AudioBagFile";
import { IdxFile } from "../IdxFile";
import { MixFile } from "../MixFile";
import { EngineType } from "../../engine/EngineType";
import { pad } from "../../util/string";
import { FileNotFoundError } from "./FileNotFoundError";
import { MemArchive } from "./MemArchive";
import { VirtualFile } from "./VirtualFile";
import type { RealFileSystem } from "./RealFileSystem";
import {
    canonicalizeFileProviderCopyPath,
    compareFileProviderCopyGeneration,
    gamePathKey,
    gamePathLeaf,
    normalizeGamePath,
    parseFileProviderCopySuffix,
    tryNormalizeGamePath,
} from "../../engine/GamePath";
import { getGameProfile, isGameProfileId } from "../../engine/GameProfile";
import type { GameProfileDescriptor, GameProfileId } from "../../engine/GameProfile";
import { ResourceLayer, type ResourceSource } from "./ResourceLayer";
interface VfsLogger {
    info(message: string, ...args: unknown[]): void;
    warn(message: string, ...args: unknown[]): void;
    error(message: string, ...args: unknown[]): void;
}
export interface Archive {
    containsFile(filename: string): boolean;
    openFile(filename: string): VirtualFile;
    listFiles?: () => string[];
}

export interface ArchiveMetadata {
    id?: string;
    layer?: ResourceLayer;
    priority?: number;
    source?: ResourceSource;
    profile?: GameProfileId;
    campaignOnly?: boolean;
    /** Resource path(s) used to reach this archive, including nested MIX parents. */
    provenance?: readonly string[];
}

export interface ArchiveDescriptor {
    id: string;
    filename: string;
    layer: ResourceLayer;
    priority: number;
    source: ResourceSource;
    profile?: GameProfileId;
    campaignOnly?: boolean;
    provenance: readonly string[];
}

export interface VfsResolutionCandidate {
    archive: string;
    layer: ResourceLayer;
    priority: number;
    source: ResourceSource;
    profile?: GameProfileId;
    campaignOnly?: boolean;
    provenance: readonly string[];
}

export interface VfsResolution {
    requested: string;
    normalized: string;
    found: boolean;
    winner?: VfsResolutionCandidate;
    shadowed: VfsResolutionCandidate[];
}

interface ArchiveRecord {
    archive: Archive;
    descriptor: ArchiveDescriptor;
    /** Unique physical mount ID, never reused for a later source. */
    order: number;
    /** Logical position in the same-priority mount sequence, even if reading was deferred. */
    precedenceOrder: number;
}

interface RfsEntryIndex {
    byPath: Map<string, string[]>;
    byLeaf: Map<string, string[]>;
    entries: Array<{
        path: string;
        effectivePath: string;
        directoryIndex: number;
    }>;
}
export interface RfsFileEntry {
    /** Physical path used to open the selected file-provider entry. */
    path: string;
    /** Canonical game path after coherent duplicate-copy selection. */
    effectivePath: string;
    /** Mounted base/overlay directory that supplied the entry. */
    directoryIndex: number;
}

export interface ExtraMixLoadOptions {
    /**
     * Leave standalone map archives for the first map-list consumer. Core and
     * profile MIX files are still mounted immediately.
     */
    deferMapArchives?: boolean;
    /**
     * Mount only the numbered MIX layers needed to expose a profile's
     * canonical override files during boot. Remaining layers are mounted by
     * loadDeferredExtraMixFiles() when a match or map browser needs them.
     */
    deferAfterProfileFiles?: boolean;
}

export interface CampaignArchiveLoadOptions {
    filenames?: readonly string[];
    archiveNames?: readonly string[];
}

export interface CampaignArchiveDescriptor {
    filename: string;
    provenance: readonly string[];
    layer: ResourceLayer;
    priority: number;
    source: ResourceSource;
    profile?: GameProfileId;
    campaignOnly: boolean;
}

export interface CampaignArchiveLoadResult {
    loaded: readonly CampaignArchiveDescriptor[];
    skipped: readonly string[];
}

function compareResourcePaths(a: string, b: string): number {
    if (a.length !== b.length) {
        return a.length - b.length;
    }
    return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Compare loose-file candidates using the same precedence as RealFileSystem:
 * later mounted directories are overlays. Within one directory, a later
 * file-provider copy generation replaces the earlier copy coherently.
 */
function compareMountedEntryPrecedence(
    a: { path: string; directoryIndex: number },
    b: { path: string; directoryIndex: number },
): number {
    return a.directoryIndex - b.directoryIndex ||
        compareFileProviderCopyGeneration(a.path, b.path) ||
        b.path.length - a.path.length ||
        (a.path < b.path ? 1 : a.path > b.path ? -1 : 0);
}

/**
 * Campaign presentation/content is deliberately outside the current boot
 * contract. Multiplayer and skirmish map packs remain eligible for mounting,
 * but movie/mission MIX containers are only relevant to campaign flows.
 */
export function isCampaignOnlyMixFilename(filename: string): boolean {
    try {
        const leaf = gamePathKey(gamePathLeaf(canonicalizeFileProviderCopyPath(filename)));
        return /^(?:movies?|mov(?:md|mo)?|campaign(?:s)?(?:md|mo)?|missions?(?:md|mo)?|battles?(?:md|mo)?|battledata|battleclient)\d*\.mix$/.test(leaf);
    }
    catch {
        return false;
    }
}

export function isSafeCampaignArchiveFilename(filename: string): boolean {
    try {
        const normalized = normalizeGamePath(filename);
        return gamePathKey(normalized).endsWith(".mix");
    }
    catch {
        return false;
    }
}

function compareStableText(left: string, right: string): number {
    const leftKey = (() => {
        try {
            return gamePathKey(left);
        }
        catch {
            return left.toLocaleLowerCase("en-US");
        }
    })();
    const rightKey = (() => {
        try {
            return gamePathKey(right);
        }
        catch {
            return right.toLocaleLowerCase("en-US");
        }
    })();
    return leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0;
}

export class VirtualFileSystem {
    private rfs?: RealFileSystem;
    private logger: VfsLogger;
    private allArchives: Map<string, ArchiveRecord>;
    private archivesByPriority: ArchiveRecord[];
    private nextArchiveOrder = 0;
    private contentGeneration = 0;

    /** Changes when the mounted archive set changes, not when an archive is mutated in place. */
    getContentGeneration(): number {
        return this.contentGeneration;
    }
    private rfsEntryIndex?: Promise<RfsEntryIndex>;
    private deferredMapArchivesPromise?: Promise<void>;
    private deferredExtraMixFiles = new Map<string, {
        filename: string;
        precedenceOrder: number;
        rfsFile?: string;
        metadata?: ArchiveMetadata;
    }>();
    private deferredExtraMixFilesPromise?: Promise<void>;
    private discoveredCampaignFiles = new Set<string>();
    private rememberedCampaignProfiles = new Set<string>();
    constructor(rfs: RealFileSystem | undefined, logger: VfsLogger) {
        this.rfs = rfs;
        this.logger = logger;
        this.allArchives = new Map<string, ArchiveRecord>();
        this.archivesByPriority = [];
    }
    private resolveFilename(filename: string): string {
        return normalizeGamePath(filename);
    }

    /** Resolve one winning member without opening it or enumerating hash-only MIX archives. */
    findFileSource(filename: string): { id: number; archive: Archive; path: string } | undefined {
        const path = this.resolveFilename(filename);
        for (const record of this.archivesByPriority) {
            if (record.archive.containsFile(path)) {
                return { id: record.order, archive: record.archive, path };
            }
        }
        return undefined;
    }
    /** Catalog consumers sometimes need the exact mounted lower-priority
     * source as well as the configured winner. Resolve only this named
     * member; do not enumerate hash-only archives or alter precedence. */
    findMountedFileSources(filename: string): Array<{ archive: Archive; path: string; descriptor: Readonly<ArchiveDescriptor> }> {
        const path = this.resolveFilename(filename);
        const sources: Array<{ archive: Archive; path: string; descriptor: Readonly<ArchiveDescriptor> }> = [];
        for (const record of this.archivesByPriority) {
            try {
                if (record.archive.containsFile(path)) {
                    sources.push({ archive: record.archive, path, descriptor: { ...record.descriptor } });
                }
            } catch {
                // Same tolerance as the diagnostic resolver for a partial
                // or malformed archive index.
            }
        }
        return sources;
    }
    fileExists(filename: string): boolean {
        return this.findFileSource(filename) !== undefined;
    }
    openFile(filename: string): VirtualFile {
        const source = this.findFileSource(filename);
        if (source) return source.archive.openFile(source.path);
        throw new FileNotFoundError(`File "${filename}" not found in VFS`);
    }
    addArchive(
        archive: Archive,
        name: string,
        metadata: ArchiveMetadata = {},
        options: { allowDuplicateName?: boolean } = {},
    ): void {
        const normalizedName = normalizeGamePath(name);
        if (!options.allowDuplicateName && this.hasArchive(normalizedName)) {
            return;
        }
        const key = `${gamePathKey(normalizedName)}#${this.nextArchiveOrder}`;
        {
            const layer = metadata.layer ?? ResourceLayer.BaseGame;
            const inheritedProvenance = metadata.provenance ?? [];
            const lastProvenance = inheritedProvenance[inheritedProvenance.length - 1];
            // Provenance is diagnostic source text, not a virtual game path.
            // Engine assets use absolute `/res/...` origins, which must not
            // pass through the VFS's relative-path validator.
            const provenance = inheritedProvenance.length > 0 &&
                lastProvenance?.replace(/\\/g, "/").toLocaleLowerCase("en-US") ===
                    normalizedName.toLocaleLowerCase("en-US")
                ? [...inheritedProvenance]
                : [...inheritedProvenance, normalizedName];
            const order = this.nextArchiveOrder++;
            const record: ArchiveRecord = {
                archive,
                order,
                precedenceOrder: this.deferredExtraMixFiles.get(gamePathKey(normalizedName))?.precedenceOrder ?? order,
                descriptor: {
                    id: metadata.id ?? normalizedName,
                    filename: normalizedName,
                    layer,
                    // Unannotated archives retain the historical insertion
                    // order. Annotated archives use their explicit layer.
                    priority: metadata.priority ?? (metadata.layer === undefined ? 0 : layer),
                    source: metadata.source ?? "game",
                    profile: metadata.profile,
                    campaignOnly: metadata.campaignOnly,
                    provenance,
                },
            };
            this.allArchives.set(key, record);
            this.archivesByPriority.push(record);
            this.archivesByPriority.sort((a, b) =>
                b.descriptor.priority - a.descriptor.priority ||
                a.precedenceOrder - b.precedenceOrder || a.order - b.order);
            this.contentGeneration++;
            this.logger.info(`Added archive "${name}" to VFS`);
        }
    }
    hasArchive(name: string): boolean {
        const key = gamePathKey(name);
        return [...this.allArchives.values()].some((record) =>
            gamePathKey(record.descriptor.filename) === key);
    }
    getArchive(name: string): Archive | undefined {
        const key = gamePathKey(name);
        return this.archivesByPriority.find((record) =>
            gamePathKey(record.descriptor.filename) === key)?.archive;
    }
    removeArchive(name: string): void {
        const key = gamePathKey(name);
        const records = [...this.allArchives.entries()]
            .filter(([, record]) => gamePathKey(record.descriptor.filename) === key);
        for (const [recordKey, record] of records) {
            this.allArchives.delete(recordKey);
            const index = this.archivesByPriority.indexOf(record);
            if (index > -1) {
                this.archivesByPriority.splice(index, 1);
            }
        }
        if (records.length > 0) {
            this.contentGeneration++;
            this.logger.info(`Removed archive "${name}" from VFS`);
        }
    }
    listArchives(): string[] {
        return [...new Set([...this.allArchives.values()].map((record) => record.descriptor.filename))];
    }
    listFiles(): string[] {
        const files = new Set<string>();
        for (const record of this.archivesByPriority) {
            for (const filename of record.archive.listFiles?.() ?? []) {
                files.add(filename);
            }
        }
        for (const filename of this.discoveredCampaignFiles) {
            files.add(filename);
        }
        return [...files].sort(compareStableText);
    }
    /**
     * Return the cached imported-storage inventory used by loose-resource
     * loading. Consumers such as map discovery must reuse this index instead
     * of enumerating Android's directory handles a second time during boot.
     */
    async listRfsFiles(): Promise<string[]> {
        return (await this.listRfsFileEntries()).map(({ path }) => path);
    }
    /**
     * Enumerate selected imported files without losing their physical path or
     * canonical game identity. Consumers open `path` and compare `effectivePath`.
     */
    async listRfsFileEntries(): Promise<RfsFileEntry[]> {
        const index = await this.getRfsEntryIndex();
        return index.entries
            .map((entry) => ({ ...entry }))
            .sort((a, b) => compareResourcePaths(a.path, b.path));
    }
    resolve(filename: string): VfsResolution {
        const normalized = this.resolveFilename(filename);
        const candidates: VfsResolutionCandidate[] = [];
        for (const record of this.archivesByPriority) {
            try {
                if (record.archive.containsFile(normalized)) {
                    candidates.push({
                        archive: record.descriptor.filename,
                        layer: record.descriptor.layer,
                        priority: record.descriptor.priority,
                        source: record.descriptor.source,
                        profile: record.descriptor.profile,
                        campaignOnly: record.descriptor.campaignOnly,
                        provenance: record.descriptor.provenance,
                    });
                }
            }
            catch {
                // A hash-only/partially indexed archive may reject malformed
                // names. It should not prevent other overlays from resolving.
            }
        }
        return {
            requested: filename,
            normalized,
            found: candidates.length > 0,
            winner: candidates[0],
            shadowed: candidates.slice(1),
        };
    }
    explain(filename: string): VfsResolution {
        return this.resolve(filename);
    }
    debugListFileOwners(filename: string): string[] {
        const resolution = this.resolve(filename);
        return [
            ...(resolution.winner ? [resolution.winner.archive] : []),
            ...resolution.shadowed.map((candidate) => candidate.archive),
        ];
    }
    private async getRfsEntryIndex(): Promise<RfsEntryIndex> {
        if (!this.rfs) {
            return { byPath: new Map(), byLeaf: new Map(), entries: [] };
        }
        if (!this.rfsEntryIndex) {
            this.rfsEntryIndex = (async () => {
                interface IndexedEntry {
                    path: string;
                    effectivePath: string;
                    directoryIndex: number;
                }
                const rawEntries: Array<{ path: string; directoryIndex: number }> = [];
                const layeredRfs = this.rfs as RealFileSystem & {
                    getEntriesRecursiveWithDirectoryIndex?: () => AsyncGenerator<{
                        entryName: string;
                        directoryIndex: number;
                    }, void, undefined>;
                };
                const mountedEntries = layeredRfs.getEntriesRecursiveWithDirectoryIndex
                    ? layeredRfs.getEntriesRecursiveWithDirectoryIndex()
                    : this.rfs!.getEntriesRecursive();
                for await (const mountedEntry of mountedEntries) {
                    const entry = typeof mountedEntry === "string"
                        ? mountedEntry
                        : mountedEntry.entryName;
                    const directoryIndex = typeof mountedEntry === "string"
                        ? 0
                        : mountedEntry.directoryIndex;
                    const normalized = tryNormalizeGamePath(entry);
                    if (!normalized) {
                        this.logger.warn(`Ignoring unsafe real-file-system entry "${entry}".`);
                        continue;
                    }
                    rawEntries.push({ path: normalized, directoryIndex });
                }

                const fileKeysByDirectory = new Map<number, Set<string>>();
                const directoryKeysByDirectory = new Map<number, Set<string>>();
                for (const entry of rawEntries) {
                    const files = fileKeysByDirectory.get(entry.directoryIndex) ?? new Set<string>();
                    files.add(gamePathKey(entry.path));
                    fileKeysByDirectory.set(entry.directoryIndex, files);
                    const directories = directoryKeysByDirectory.get(entry.directoryIndex) ?? new Set<string>();
                    const segments = entry.path.split("/");
                    for (let length = 1; length < segments.length; length++) {
                        directories.add(gamePathKey(segments.slice(0, length).join("/")));
                    }
                    directoryKeysByDirectory.set(entry.directoryIndex, directories);
                }

                const effectivePath = (entry: { path: string; directoryIndex: number }): string => {
                    const segments = entry.path.split("/");
                    const canonicalSegments: string[] = [];
                    const files = fileKeysByDirectory.get(entry.directoryIndex) ?? new Set<string>();
                    const directories = directoryKeysByDirectory.get(entry.directoryIndex) ?? new Set<string>();
                    for (let index = 0; index < segments.length; index++) {
                        const segment = segments[index];
                        const duplicate = parseFileProviderCopySuffix(segment);
                        if (!duplicate) {
                            canonicalSegments.push(segment);
                            continue;
                        }
                        const canonicalCandidate = [...canonicalSegments, duplicate.canonicalSegment].join("/");
                        const hasCanonicalSibling = index < segments.length - 1
                            ? directories.has(gamePathKey(canonicalCandidate))
                            : files.has(gamePathKey(canonicalCandidate));
                        canonicalSegments.push(hasCanonicalSibling ? duplicate.canonicalSegment : segment);
                    }
                    return canonicalSegments.join("/");
                };

                const indexedEntries: IndexedEntry[] = rawEntries.map((entry) => ({
                    ...entry,
                    effectivePath: effectivePath(entry),
                }));
                const pathCandidates = new Map<string, IndexedEntry[]>();
                const leafCandidates = new Map<string, IndexedEntry[]>();
                const selectedByPath = new Map<string, IndexedEntry>();
                for (const entry of indexedEntries) {
                    const pathKey = gamePathKey(entry.effectivePath);
                    const leafKey = gamePathKey(gamePathLeaf(entry.effectivePath));
                    const paths = pathCandidates.get(pathKey) ?? [];
                    paths.push(entry);
                    pathCandidates.set(pathKey, paths);
                    const leaves = leafCandidates.get(leafKey) ?? [];
                    leaves.push(entry);
                    leafCandidates.set(leafKey, leaves);
                    const previous = selectedByPath.get(pathKey);
                    if (!previous || compareMountedEntryPrecedence(entry, previous) > 0) {
                        selectedByPath.set(pathKey, entry);
                    }
                }
                const sortCandidates = (candidates: IndexedEntry[]): void => {
                    candidates.sort((a, b) =>
                        compareMountedEntryPrecedence(b, a) ||
                        compareResourcePaths(a.path, b.path));
                };
                const byPath = new Map<string, string[]>();
                const byLeaf = new Map<string, string[]>();
                for (const [key, candidates] of pathCandidates) {
                    sortCandidates(candidates);
                    byPath.set(key, candidates.map(({ path }) => path));
                }
                for (const [key, candidates] of leafCandidates) {
                    sortCandidates(candidates);
                    byLeaf.set(key, candidates.map(({ path }) => path));
                }
                return {
                    byPath,
                    byLeaf,
                    entries: [...selectedByPath.values()],
                };
            })();
        }
        return this.rfsEntryIndex;
    }
    private async findRfsEntry(filename: string): Promise<string | undefined> {
        const normalized = normalizeGamePath(filename);
        const index = await this.getRfsEntryIndex();
        const key = gamePathKey(normalized);
        const exact = index.byPath.get(key)?.[0];
        if (exact) return exact;
        if (normalized.includes("/") && /\.(?:map|mpr|yrm)$/i.test(normalized)) {
            // Catalog map identities include their directory. An import may
            // contain one wrapper directory, but a different same-name map
            // must not satisfy a missing specific catalog entry.
            return index.entries.filter(entry => gamePathKey(entry.effectivePath).endsWith("/" + key))
                .sort((a,b) => compareMountedEntryPrecedence(b,a))[0]?.path;
        }
        return index.byLeaf.get(gamePathKey(gamePathLeaf(normalized)))?.[0];
    }
    private async resolveFileWithRfs(filename: string): Promise<{ file: VirtualFile; provenance: string[]; resolution?: VfsResolution } | undefined> {
        let file: VirtualFile | undefined;
        let provenance: string[] = [];
        let resolution: VfsResolution | undefined;
        if (this.rfs) {
            const preferredEntry = await this.findRfsEntry(filename);
            try {
                file = await this.rfs.openFile(preferredEntry ?? filename);
                provenance = [preferredEntry ?? normalizeGamePath(filename)];
            }
            catch (e) {
                if (!(e instanceof FileNotFoundError)) {
                    throw e;
                }
            }
        }
        if (!file) {
            if (!this.fileExists(filename)) {
                this.logger.warn(`File "${filename}" not found in VFS, returning undefined`);
                return undefined;
            }
            file = this.openFile(filename);
            resolution = this.resolve(filename);
            provenance = resolution.winner?.provenance ? [...resolution.winner.provenance] : [];
        }
        return { file, provenance, resolution };
    }
    /** Open a loose or mounted resource using the same precedence as loaders. */
    async openFileWithRfs(filename: string): Promise<VirtualFile | undefined> {
        return (await this.resolveFileWithRfs(filename))?.file;
    }
    private async addArchiveByFilename(filename: string, createArchive: (file: VirtualFile) => Archive | Promise<Archive>, metadata?: ArchiveMetadata, required = false): Promise<boolean> {
        if (this.hasArchive(filename)) {
            this.logger.info(`Archive "${filename}" already loaded, skipping.`);
            return true;
        }
        const resolvedFile = await this.resolveFileWithRfs(filename);
        if (resolvedFile) {
            try {
                const archive = await createArchive(resolvedFile.file);
                const inheritedMetadata = resolvedFile.resolution?.winner
                    ? {
                        layer: resolvedFile.resolution.winner.layer,
                        priority: resolvedFile.resolution.winner.priority,
                        source: resolvedFile.resolution.winner.source,
                        profile: resolvedFile.resolution.winner.profile,
                        campaignOnly: resolvedFile.resolution.winner.campaignOnly,
                    }
                    : {};
                this.addArchive(archive, filename, {
                    ...this.metadataForMix(filename),
                    ...inheritedMetadata,
                    ...(metadata ?? {}),
                    provenance: metadata?.provenance ?? resolvedFile.provenance,
                });
                return true;
            }
            catch (error) {
                this.logger.error(`Failed to create archive from "${filename}":`, error);
                if (required) {
                    throw error;
                }
            }
        }
        else {
            this.logger.warn(`Could not open "${filename}" via RFS to add as archive.`);
            if (required) {
                throw new FileNotFoundError(`Required archive "${filename}" not found in imported storage or mounted archives.`);
            }
        }
        return false;
    }
    private async addMixArchiveFromFile(
        filename: string,
        file: VirtualFile,
        metadata: ArchiveMetadata,
    ): Promise<boolean> {
        try {
            this.addArchive(new MixFile(file.stream), filename, metadata, { allowDuplicateName: true });
            return true;
        }
        catch (error) {
            this.logger.error(`Failed to create archive from "${filename}":`, error);
            return false;
        }
    }

    private async addMixFilesFromMountedLayers(
        filename: string,
        profile?: GameProfileDescriptor,
        metadataOverrides: ArchiveMetadata = {},
    ): Promise<number> {
        if (!this.rfs || typeof (this.rfs as any).openFilesFromLayers !== "function") {
            return 0;
        }
        const layeredFiles = await (this.rfs as any).openFilesFromLayers(filename) as Array<{
            file: VirtualFile;
            directoryIndex: number;
        }>;
        const selectedByDirectory = new Map<number, { file: VirtualFile; directoryIndex: number }>();
        for (const layeredFile of layeredFiles) {
            const previous = selectedByDirectory.get(layeredFile.directoryIndex);
            if (!previous || compareFileProviderCopyGeneration(
                layeredFile.file.filename,
                previous.file.filename,
            ) > 0) {
                selectedByDirectory.set(layeredFile.directoryIndex, layeredFile);
            }
        }
        let loaded = 0;
        // Equal-priority archives resolve first-in-order. With several explicit
        // overlays, their most recently mounted directory comes before older ones.
        for (const { file, directoryIndex } of [...selectedByDirectory.values()]
            .sort((a, b) => b.directoryIndex - a.directoryIndex)) {
            const metadata = {
                ...this.metadataForExtraMix(filename, profile),
                ...metadataOverrides,
                // The root installation is the fallback layer; each
                // explicitly mounted directory after it is an active overlay.
                layer: directoryIndex <= 0
                    ? ResourceLayer.ModCore
                    : ResourceLayer.ModPatch,
                source: "mod" as const,
                profile: profile?.id,
                id: `${filename}:${file.filename}:${directoryIndex}`,
                provenance: [file.filename],
            };
            if (await this.addMixArchiveFromFile(filename, file, metadata)) {
                loaded++;
            }
        }
        return loaded;
    }

    private metadataForMix(filename: string): ArchiveMetadata {
        const lower = filename.toLocaleLowerCase("en-US");
        if (/^(?:ecache|expand|elocal)(?:md|mo)?\d{2}\.mix$/.test(lower)) {
            return { layer: ResourceLayer.ModPatch, source: "mod" };
        }
        if (lower.includes("cd")) {
            return { layer: ResourceLayer.ExtensionRuntime, source: "engine" };
        }
        if (lower.includes("md")) {
            return { layer: ResourceLayer.Expansion, source: "game" };
        }
        return { layer: ResourceLayer.BaseGame, source: "game" };
    }
    private getExtraMixNames(engineType: EngineType, profile?: GameProfileDescriptor): string[] {
        const names: string[] = [];
        const seen = new Set<string>();
        const add = (filename: string): void => {
            const key = gamePathKey(filename);
            if (!seen.has(key)) {
                seen.add(key);
                names.push(filename);
            }
        };
        for (const prefix of ["ecache", "expand", "elocal"]) {
            for (let i = 99; i >= 0; i--) {
                const numStr = pad(i, "00");
                if (profile?.id === "mental-omega") {
                    add(`${prefix}mo${numStr}.mix`);
                }
                if (engineType === EngineType.YurisRevenge) {
                    add(`${prefix}md${numStr}.mix`);
                }
                add(`${prefix}${numStr}.mix`);
            }
        }
        return names;
    }
    private metadataForExtraMix(filename: string, profile?: GameProfileDescriptor): ArchiveMetadata {
        const lower = filename.toLocaleLowerCase("en-US");
        return {
            layer: lower.includes("mo")
                ? ResourceLayer.ModPatch
                : lower.includes("md")
                    ? ResourceLayer.ModCore
                    : ResourceLayer.ModPatch,
            source: "mod",
            profile: profile?.id,
            id: filename,
        };
    }
    private profileCampaignContentPresent(index: RfsEntryIndex, profile?: GameProfileDescriptor): boolean {
        const campaignIniFiles = new Set([
            ...(profile?.campaignIniFiles ?? []),
            ...Object.values(profile?.campaignFileNameOverrides ?? {}),
        ].map((filename) => gamePathKey(filename)));
        return index.entries.some((entry) => {
            const leaf = gamePathKey(gamePathLeaf(entry.effectivePath));
            const lowerPath = entry.effectivePath.toLocaleLowerCase("en-US");
            return campaignIniFiles.has(leaf) ||
                leaf === "expandmo42.mix" ||
                isCampaignOnlyMixFilename(leaf) ||
                /(?:^|\/)(?:campaigns?|missions?(?:mo|md)?)(?:[./]|$)/i.test(lowerPath) ||
                /(?:^|\/)battleclient[^/]*\.ini$/i.test(lowerPath);
        });
    }
    private profileOverrideFilesMounted(
        profile?: GameProfileDescriptor,
        requireCampaignFiles = false,
    ): boolean {
        const requiredFiles = Object.values(profile?.fileNameOverrides ?? {});
        if (requiredFiles.length === 0 || !requiredFiles.every((filename) => this.fileExists(filename))) {
            return false;
        }
        const campaignFiles = profile?.campaignIniFiles ?? [];
        return !requireCampaignFiles || campaignFiles.length === 0 ||
            campaignFiles.some((filename) => this.fileExists(filename));
    }
    private deferExtraMixFile(filename: string, rfsFile?: string, metadata?: ArchiveMetadata): void {
        const key = gamePathKey(filename);
        if (this.hasArchive(filename) || this.deferredExtraMixFiles.has(key)) {
            return;
        }
        // Reserve the eager position now. Delaying the read must not let a later
        // same-priority pack permanently shadow this one. Cache/source IDs are
        // still unique per actual mount, including multiple physical directories.
        this.deferredExtraMixFiles.set(key, { filename, rfsFile, metadata, precedenceOrder: this.nextArchiveOrder++ });
    }
    private getCampaignArchiveCandidateNames(profile?: GameProfileDescriptor): string[] {
        const names = new Set<string>();
        const add = (filename: string): void => {
            const normalized = tryNormalizeGamePath(filename);
            if (normalized && /\.mix$/i.test(normalized)) {
                names.add(gamePathLeaf(normalized));
            }
        };
        for (const filename of profile?.campaignArchiveNames ?? []) {
            add(filename);
        }
        const families = [
            "campaign", "campaignmd", "campaignmo",
            "mission", "missionmd", "missionmo",
            "missions", "missionsmd", "missionsmo",
            "movie", "movies", "mov", "movmd", "movmo",
            "battle", "battlemd", "battlemo", "battledata", "battleclient",
        ];
        const indexes = [0, 1, 2, 3, 10, 15, 42, 98, 99];
        for (const family of families) {
            add(`${family}.mix`);
            for (const index of indexes) {
                add(`${family}${pad(index, "00")}.mix`);
                add(`${family}${index}.mix`);
            }
        }
        return [...names].sort(compareStableText);
    }
    private rememberCampaignIniFiles(profile?: GameProfileDescriptor): void {
        const profileKey = profile?.id ?? "default";
        if (this.rememberedCampaignProfiles.has(profileKey)) {
            return;
        }
        this.rememberedCampaignProfiles.add(profileKey);
        const names = new Set<string>([
            "BattleClient.ini",
            "INI/BattleClient.ini",
            ...Object.values(profile?.campaignFileNameOverrides ?? {}),
            ...(profile?.campaignIniFiles ?? []),
        ]);
        for (let index = 0; index < 1000; index++) {
            const suffixes = [String(index), pad(index, "00"), pad(index, "000")];
            for (const suffix of suffixes) {
                names.add(`BattleClient${suffix}.ini`);
                names.add(`INI/BattleClient${suffix}.ini`);
            }
        }
        for (const filename of names) {
            try {
                if (this.fileExists(filename)) {
                    this.discoveredCampaignFiles.add(normalizeGamePath(filename));
                }
            }
            catch {
            }
        }
    }
    private getArchiveDescriptor(filename: string): ArchiveDescriptor | undefined {
        const key = gamePathKey(filename);
        return this.archivesByPriority.find((record) => gamePathKey(record.descriptor.filename) === key)?.descriptor;
    }
    private async loadCampaignArchive(
        filename: string,
        profile?: GameProfileDescriptor,
    ): Promise<boolean> {
        if (this.hasArchive(filename)) {
            return true;
        }
        const rfsEntry = await this.findRfsEntry(filename);
        const metadata: ArchiveMetadata = {
            ...this.metadataForExtraMix(filename, profile),
            layer: ResourceLayer.ModPatch,
            source: "mod",
            profile: profile?.id,
            campaignOnly: isCampaignOnlyMixFilename(filename),
            id: `campaign:${filename}`,
            ...(rfsEntry ? { provenance: [rfsEntry] } : {}),
        };
        const layeredArchives = await this.addMixFilesFromMountedLayers(filename, profile, metadata);
        if (layeredArchives > 0) {
            return true;
        }
        return this.addMixFile(filename, metadata);
    }
    async loadCampaignArchives(
        engineTypeOrProfile?: EngineType | GameProfileId | GameProfileDescriptor | CampaignArchiveLoadOptions | readonly string[],
        profileOrOptions?: GameProfileId | GameProfileDescriptor | CampaignArchiveLoadOptions | readonly string[],
        maybeOptions?: CampaignArchiveLoadOptions | readonly string[],
    ): Promise<CampaignArchiveLoadResult> {
        let profile: GameProfileDescriptor | undefined;
        let options: CampaignArchiveLoadOptions = {};
        const normalizeOptions = (
            value: CampaignArchiveLoadOptions | readonly string[] | undefined,
        ): CampaignArchiveLoadOptions => Array.isArray(value)
            ? { filenames: value as readonly string[] }
            : (value as CampaignArchiveLoadOptions | undefined) ?? {};
        const isProfile = (value: unknown): value is GameProfileDescriptor => {
            return !!value && typeof value === "object" && "engine" in value;
        };
        const isOptions = (value: unknown): value is CampaignArchiveLoadOptions => {
            return !!value && typeof value === "object" && !Array.isArray(value) &&
                ("filenames" in value || "archiveNames" in value);
        };
        if (typeof engineTypeOrProfile === "string" && isGameProfileId(engineTypeOrProfile)) {
            profile = getGameProfile(engineTypeOrProfile);
            if (isProfile(profileOrOptions)) {
                profile = profileOrOptions;
                options = normalizeOptions(maybeOptions);
            }
            else {
                options = Array.isArray(profileOrOptions)
                    ? { filenames: profileOrOptions }
                    : normalizeOptions(profileOrOptions as CampaignArchiveLoadOptions | undefined);
            }
        }
        else if (typeof engineTypeOrProfile === "number") {
            if (typeof profileOrOptions === "string" && isGameProfileId(profileOrOptions)) {
                profile = getGameProfile(profileOrOptions);
            }
            else if (isProfile(profileOrOptions)) {
                profile = profileOrOptions;
            }
            options = normalizeOptions(maybeOptions);
        }
        else if (Array.isArray(engineTypeOrProfile)) {
            options = { filenames: engineTypeOrProfile };
            if (typeof profileOrOptions === "string" && isGameProfileId(profileOrOptions)) {
                profile = getGameProfile(profileOrOptions);
            }
            else if (isProfile(profileOrOptions)) {
                profile = profileOrOptions;
            }
            else if (isOptions(profileOrOptions)) {
                options = profileOrOptions;
            }
        }
        else if (isProfile(engineTypeOrProfile)) {
            profile = engineTypeOrProfile;
            if (isOptions(profileOrOptions)) {
                options = profileOrOptions;
            }
            else if (Array.isArray(profileOrOptions)) {
                options = { filenames: profileOrOptions };
            }
            else {
                options = normalizeOptions(maybeOptions);
            }
        }
        else if (isOptions(engineTypeOrProfile)) {
            options = engineTypeOrProfile;
            if (isProfile(profileOrOptions)) {
                profile = profileOrOptions;
            }
        }
        else if (isProfile(profileOrOptions)) {
            profile = profileOrOptions;
            options = normalizeOptions(maybeOptions);
        }
        if (Array.isArray(profileOrOptions) && !options.filenames && !options.archiveNames) {
            options = { filenames: profileOrOptions };
        }
        const requested = new Set<string>();
        const skipped = new Set<string>();
        for (const value of options.filenames ?? options.archiveNames ?? []) {
            const normalized = tryNormalizeGamePath(value);
            if (!normalized || !/\.mix$/i.test(normalized) || !isSafeCampaignArchiveFilename(gamePathLeaf(normalized))) {
                skipped.add(value);
                continue;
            }
            requested.add(gamePathKey(gamePathLeaf(normalized)));
        }
        const candidates = new Set<string>();
        const candidateNames = this.getCampaignArchiveCandidateNames(profile);
        if (requested.size === 0) {
            for (const filename of candidateNames) {
                candidates.add(gamePathKey(filename));
            }
        }
        else {
            for (const filename of requested) {
                candidates.add(filename);
            }
        }
        const rfsIndex = this.rfs ? await this.getRfsEntryIndex() : undefined;
        if (rfsIndex) {
            for (const entry of rfsIndex.entries) {
                const leaf = gamePathLeaf(canonicalizeFileProviderCopyPath(entry.path));
                const key = gamePathKey(leaf);
                if (requested.has(key) || (requested.size === 0 && isCampaignOnlyMixFilename(leaf))) {
                    candidates.add(key);
                }
            }
        }
        for (const filename of candidateNames) {
            const key = gamePathKey(filename);
            if (requested.size > 0 && !requested.has(key)) {
                continue;
            }
            if (this.fileExists(filename) || await this.findRfsEntry(filename)) {
                candidates.add(key);
            }
        }
        const loaded = new Set<string>();
        const pending = [...candidates].sort(compareStableText);
        for (let pass = 0; pass < 3 && pending.length > 0; pass++) {
            const current = pending.splice(0, pending.length);
            for (const key of current) {
                const filename = [...candidates].find((candidate) => gamePathKey(candidate) === key) ?? key;
                if (this.hasArchive(filename)) {
                    loaded.add(key);
                    continue;
                }
                try {
                    const available = this.fileExists(filename) || !!await this.findRfsEntry(filename);
                    if (!available) {
                        if (requested.has(key)) {
                            skipped.add(filename);
                        }
                        continue;
                    }
                    if (await this.loadCampaignArchive(filename, profile)) {
                        loaded.add(key);
                    }
                    else if (requested.has(key)) {
                        skipped.add(filename);
                    }
                }
                catch (error) {
                    this.logger.warn(`Could not load campaign archive "${filename}".`, error);
                    if (requested.has(key)) {
                        skipped.add(filename);
                    }
                }
            }
            const discovered = new Set<string>();
            for (const filename of candidateNames) {
                const key = gamePathKey(filename);
                if (this.hasArchive(filename) || candidates.has(key)) {
                    continue;
                }
                if (this.fileExists(filename) || await this.findRfsEntry(filename)) {
                    discovered.add(key);
                    candidates.add(key);
                }
            }
            pending.push(...[...discovered].sort(compareStableText));
        }
        const descriptors = [...loaded]
            .map((key): CampaignArchiveDescriptor | undefined => {
                const filename = [...candidates].find((candidate) => gamePathKey(candidate) === key) ?? key;
                const descriptor = this.getArchiveDescriptor(filename);
                if (!descriptor) {
                    return undefined;
                }
                return {
                    filename: descriptor.filename,
                    provenance: [...descriptor.provenance],
                    layer: descriptor.layer,
                    priority: descriptor.priority,
                    source: descriptor.source,
                    profile: descriptor.profile,
                    campaignOnly: isCampaignOnlyMixFilename(descriptor.filename),
                } satisfies CampaignArchiveDescriptor;
            })
            .filter((descriptor): descriptor is CampaignArchiveDescriptor => !!descriptor)
            .sort((left, right) => compareStableText(left.filename, right.filename));
        this.rememberCampaignIniFiles(profile);
        return {
            loaded: descriptors,
            skipped: [...skipped].sort(compareStableText),
        };
    }
    /**
     * Discover known extra MIX names inside already mounted archives.
     * Westwood MIX indexes contain hashes rather than filenames, so this
     * candidate-driven pass is the only generic way to recover nested names.
     * It runs to a small fixpoint so a MIX can contain another known MIX.
     */
    async loadNestedMixFiles(engineType: EngineType, profile?: GameProfileDescriptor, options: ExtraMixLoadOptions = {}): Promise<void> {
        const startedAt = Date.now();
        const candidates = this.getExtraMixNames(engineType, profile);
        let requireCampaignFiles = false;
        if (options.deferAfterProfileFiles && this.rfs) {
            requireCampaignFiles = this.profileCampaignContentPresent(await this.getRfsEntryIndex(), profile);
        }
        let loadedArchives = 0;
        let deferredArchives = 0;
        const deferRemaining = options.deferAfterProfileFiles &&
            this.profileOverrideFilesMounted(profile, requireCampaignFiles);
        for (let pass = 0; pass < 3; pass++) {
            let loaded = false;
            for (const filename of candidates) {
                if (this.hasArchive(filename) || !this.fileExists(filename)) {
                    continue;
                }
                if (deferRemaining || (options.deferAfterProfileFiles &&
                    this.profileOverrideFilesMounted(profile, requireCampaignFiles))) {
                    this.deferExtraMixFile(filename, undefined, this.metadataForExtraMix(filename, profile));
                    deferredArchives++;
                    continue;
                }
                const added = await this.addMixFile(filename, this.metadataForExtraMix(filename, profile));
                loaded ||= added;
                if (added) {
                    loadedArchives++;
                }
            }
            if (!loaded) {
                break;
            }
        }
        this.logger.info(`Nested MIX discovery checked ${candidates.length} candidates, loaded ${loadedArchives} archives` +
            `${deferredArchives ? `, deferred ${deferredArchives}` : ""} in ${Date.now() - startedAt} ms.`);
        // Extension archives can contain Ares audio##.bag/.idx pairs. They
        // are not visible during the initial implicit pass, so repeat the
        // same generic audio discovery after the MIX fixpoint is mounted.
        await this.loadAudioBagFiles();
    }
    /**
     * Mount one archive selected by a data-defined loader (for example an
     * Ares side MIX). MIX indexes store nested filenames as hashes, so the
     * caller supplies the resolved candidate after rules have been parsed.
     */
    async loadNestedMixFile(filename: string, metadata?: ArchiveMetadata): Promise<boolean> {
        if (this.hasArchive(filename)) {
            return true;
        }
        if (!this.fileExists(filename) && !await this.findRfsEntry(filename)) {
            return false;
        }
        return this.addMixFile(filename, metadata);
    }
    /**
     * Finish the deferred profile MIX pass. Keeping this idempotent lets the
     * map browser and match loader safely request the same content without
     * racing duplicate archive parses.
     */
    async loadDeferredExtraMixFiles(engineType: EngineType, profile?: GameProfileDescriptor): Promise<void> {
        if (!this.deferredExtraMixFilesPromise) {
            const loadPromise = (async () => {
                const pending = [...this.deferredExtraMixFiles.values()];
                if (pending.length === 0) {
                    return;
                }
                for (const deferred of pending) {
                    const key = gamePathKey(deferred.filename);
                    if (this.hasArchive(deferred.filename)) {
                        this.deferredExtraMixFiles.delete(key);
                        continue;
                    }
                    // Preserve real mounted base/overlay layers when the
                    // deferred archive finally becomes necessary. Falling
                    // straight through addMixFile() would select only one RFS
                    // owner and discard a same-name fallback layer.
                    const layeredArchives = await this.addMixFilesFromMountedLayers(deferred.filename, profile);
                    const added = layeredArchives > 0 || await this.addMixFile(deferred.filename, {
                        ...this.metadataForExtraMix(deferred.filename, profile),
                        ...(deferred.metadata ?? {}),
                        ...(deferred.rfsFile ? { provenance: [deferred.rfsFile] } : {}),
                    });
                    if (!added) {
                        throw new Error(`Could not load deferred profile archive "${deferred.filename}".`);
                    }
                    this.deferredExtraMixFiles.delete(key);
                }
                await this.loadNestedMixFiles(engineType, profile);
            })();
            this.deferredExtraMixFilesPromise = loadPromise.catch((error) => {
                this.deferredExtraMixFilesPromise = undefined;
                throw error;
            });
        }
        await this.deferredExtraMixFilesPromise;
    }
    async addMixFile(filename: string, metadata?: ArchiveMetadata, options?: { required?: boolean }): Promise<boolean> {
        return this.addArchiveByFilename(filename, async (fileStreamHolder) => {
            if (filename === "ra2.mix") {
                this.logger.info(`Testing original MixFile implementation for ${filename}...`);
                try {
                    this.logger.info(`Original MixFile created successfully for ${filename}`);
                }
                catch (error) {
                    this.logger.error(`Original MixFile failed for ${filename}:`, error);
                }
                fileStreamHolder.stream.seek(0);
            }
            return new MixFile(fileStreamHolder.stream);
        }, metadata, options?.required ?? false);
    }
    async addBagFile(filename: string): Promise<void> {
        const idxFilename = filename.replace(/\.bag$/i, ".idx");
        try {
            const resolvedIdxFile = await this.resolveFileWithRfs(idxFilename);
            if (!resolvedIdxFile) {
                this.logger.error(`IDX file "${idxFilename}" not found for BAG file "${filename}".`);
                return;
            }
            await this.addArchiveByFilename(filename, async (bagVirtualFile) => {
                const idxData = new IdxFile(resolvedIdxFile.file.stream);
                const audioBag = new AudioBagFile();
                await audioBag.fromVirtualFile(bagVirtualFile, idxData);
                return audioBag;
        }, this.metadataForMix(filename));
        }
        catch (error) {
            this.logger.error(`Failed to add BAG file "${filename}":`, error);
        }
    }
    /** Local availability without opening member bytes. The loose path
     * lookup uses the same identity-safe index as openFileWithRfs(). */
    async hasLooseOrMountedFile(filename: string): Promise<boolean> {
        return this.fileExists(filename) || !!(await this.findRfsEntry(filename));
    }
    private async addBagFileIfPresent(filename: string): Promise<void> {
        const idxFilename = filename.replace(/\.bag$/i, ".idx");
        if (!await this.hasLooseOrMountedFile(filename) || !await this.hasLooseOrMountedFile(idxFilename)) {
            return;
        }
        await this.addBagFile(filename);
    }
    private async loadAudioBagFiles(): Promise<void> {
        await this.addBagFileIfPresent("audio.bag");
        await this.addBagFileIfPresent("ares.bag");
        for (let i = 1; i <= 99; i++) {
            await this.addBagFileIfPresent(`audio${pad(i, "00")}.bag`);
        }
    }
    async loadImplicitMixFiles(engineType: EngineType, profile?: GameProfileDescriptor): Promise<void> {
        this.logger.info("Initializing implicit mix files...");
        const YR = engineType === EngineType.YurisRevenge;
        const required = new Set((profile?.requiredFiles ?? []).map((file) => gamePathKey(file)));
        const addImplicit = async (filename: string): Promise<void> => {
            await this.addMixFile(filename, undefined, { required: required.has(gamePathKey(filename)) });
        };
        if (YR)
            await addImplicit("langmd.mix");
        await addImplicit("language.mix");
        if (YR)
            await addImplicit("ra2md.mix");
        await addImplicit("ra2.mix");
        if (YR)
            await addImplicit("cachemd.mix");
        await addImplicit("cache.mix");
        if (YR)
            await addImplicit("loadmd.mix");
        await addImplicit("load.mix");
        if (YR)
            await addImplicit("localmd.mix");
        await addImplicit("local.mix");
        if (YR)
            await addImplicit("ntrlmd.mix");
        await addImplicit("neutral.mix");
        if (YR)
            await addImplicit("audiomd.mix");
        await addImplicit("audio.mix");
        await addImplicit("conquer.mix");
        if (YR) {
            await addImplicit("conqmd.mix");
            await addImplicit("genermd.mix");
        }
        await addImplicit("generic.mix");
        if (YR)
            await addImplicit("isogenmd.mix");
        await addImplicit("isogen.mix");
        if (YR)
            await addImplicit("cameomd.mix");
        await addImplicit("cameo.mix");
        await addImplicit("cameocd.mix");
        if (YR)
            await addImplicit("multimd.mix");
        await addImplicit("multi.mix");
        // Ares combines the retail audio bag with optional extension bags.
        // Keep this discovery generic: profile/mod audio can live in loose
        // imported storage or in any already-mounted MIX archive.
        await this.loadAudioBagFiles();
        this.logger.info("Finished initializing implicit mix files.");
    }
    async loadExtraMixFiles(engineType: EngineType, profile?: GameProfileDescriptor, options: ExtraMixLoadOptions = {}): Promise<void> {
        this.logger.info("Loading extra mix files...");
        if (!this.rfs) {
            this.logger.info("No real file system is mounted; skipping loose extra MIX discovery.");
            return;
        }
        const rfsIndex = await this.getRfsEntryIndex();
        const rfsEntries = rfsIndex.entries.map(({ path }) => path).sort(compareResourcePaths);
        const findEntryByLeaf = async (filename: string): Promise<string | undefined> => {
            // RealFileSystem exposes a fast leaf index. Keep the VFS boundary
            // compatible with lightweight providers used by tests and by
            // platform import adapters that only implement the core methods.
            const indexed = rfsIndex.byLeaf.get(gamePathKey(gamePathLeaf(filename)))?.[0];
            const preferred = typeof (this.rfs as any).findEntryByLeaf === "function"
                ? await (this.rfs as any).findEntryByLeaf(filename) as string | undefined
                : undefined;
            return indexed ?? preferred;
        };
        const requireCampaignFiles = options.deferAfterProfileFiles &&
            this.profileCampaignContentPresent(rfsIndex, profile);
        let profileFilesReady = options.deferAfterProfileFiles &&
            this.profileOverrideFilesMounted(profile, requireCampaignFiles);
        let deferredArchives = 0;
        for (const fileToTry of this.getExtraMixNames(engineType, profile)) {
            if (this.hasArchive(fileToTry)) {
                continue;
            }
            // Do not rescan every mounted directory for all 900 numbered
            // candidates. The inventory already tells us whether this leaf
            // exists in any base/overlay layer.
            if (!rfsIndex.byLeaf.has(gamePathKey(gamePathLeaf(fileToTry)))) {
                continue;
            }
            // RealFileSystem's layered-open path must obey the same defer gate
            // as the lightweight single-file path below. Previously this call
            // opened every ~300 MB profile archive before the gate was tested,
            // which made native cold start parse the complete mod payload.
            if (profileFilesReady) {
                const rfsEntry = await findEntryByLeaf(fileToTry);
                this.deferExtraMixFile(fileToTry, rfsEntry, this.metadataForExtraMix(fileToTry, profile));
                deferredArchives++;
                continue;
            }
            const layeredArchives = await this.addMixFilesFromMountedLayers(fileToTry, profile);
            if (layeredArchives > 0) {
                profileFilesReady = options.deferAfterProfileFiles &&
                    this.profileOverrideFilesMounted(profile, requireCampaignFiles);
                continue;
            }
            const rfsEntry = await findEntryByLeaf(fileToTry);
            if (rfsEntry) {
                if (profileFilesReady) {
                    this.deferExtraMixFile(fileToTry, rfsEntry, this.metadataForExtraMix(fileToTry, profile));
                    deferredArchives++;
                    continue;
                }
                await this.addMixFile(fileToTry, {
                    ...this.metadataForExtraMix(fileToTry, profile),
                    provenance: [rfsEntry],
                });
                profileFilesReady = options.deferAfterProfileFiles &&
                    this.profileOverrideFilesMounted(profile, requireCampaignFiles);
            }
        }
        // Imported installations can contain profile containers that are not
        // part of the numbered expand/ecache/elocal families (for example
        // mapsmo##.mix, movmo##.mix, or multimo.mix). Keep the importer
        // generic by mounting every remaining root MIX, while leaving the
        // implicit retail set to loadImplicitMixFiles in its normal order.
        const implicitMixes = new Set([
            "language.mix", "langmd.mix", "ra2.mix", "ra2md.mix", "multi.mix", "multimd.mix",
            "cache.mix", "cachemd.mix", "load.mix", "loadmd.mix", "local.mix", "localmd.mix",
            "neutral.mix", "ntrlmd.mix", "audio.mix", "audiomd.mix", "conquer.mix", "conqmd.mix",
            "generic.mix", "genermd.mix", "isogen.mix", "isogenmd.mix", "cameo.mix", "cameomd.mix",
            "cameocd.mix",
        ].map(gamePathKey));
        const remainingMixes = new Map<string, string>();
        let skippedCampaignArchives = 0;
        for (const rfsFile of rfsEntries) {
            const filename = gamePathLeaf(rfsFile);
            const key = gamePathKey(filename);
            if (!/\.mix$/i.test(filename) || implicitMixes.has(key) || remainingMixes.has(key) ||
                this.deferredExtraMixFiles.has(key)) {
                continue;
            }
            if (isCampaignOnlyMixFilename(filename)) {
                skippedCampaignArchives++;
                continue;
            }
            const canonicalDuplicate = canonicalizeFileProviderCopyPath(filename);
            if (canonicalDuplicate !== filename && rfsIndex.byLeaf.has(gamePathKey(canonicalDuplicate))) {
                continue;
            }
            const preferred = await findEntryByLeaf(filename);
            if (preferred) {
                remainingMixes.set(key, preferred);
            }
        }
        for (const [key, rfsFile] of remainingMixes) {
            const filename = key;
            if (this.hasArchive(filename)) {
                continue;
            }
            await this.addMixFile(filename, {
                ...this.metadataForExtraMix(filename, profile),
                provenance: [rfsFile],
            });
        }
        if (!options.deferMapArchives) {
            await this.loadMapArchives(engineType, profile, rfsEntries);
        }
        this.logger.info(
            `Finished loading extra mix files${deferredArchives ? `; deferred ${deferredArchives} profile layers` : ""}` +
            `${skippedCampaignArchives ? `; skipped ${skippedCampaignArchives} campaign archives` : ""}.`,
        );
    }
    /**
     * Mount map containers deferred by startup. The operation is idempotent so
     * gameplay, map discovery, and tools can safely request it independently.
     */
    async loadDeferredMapArchives(engineType: EngineType, profile?: GameProfileDescriptor): Promise<void> {
        if (!this.deferredMapArchivesPromise) {
            const loadPromise = (async () => {
                if (!this.rfs) {
                    return;
                }
                const rfsIndex = await this.getRfsEntryIndex();
                const rfsEntries = rfsIndex.entries.map(({ path }) => path).sort(compareResourcePaths);
                await this.loadMapArchives(engineType, profile, rfsEntries);
            })();
            this.deferredMapArchivesPromise = loadPromise.catch((error) => {
                // A partially mounted pass is safe to retry: loadMapArchives
                // skips archives already present in the VFS. Do not permanently
                // cache a transient RFS/open failure.
                this.deferredMapArchivesPromise = undefined;
                throw error;
            });
        }
        await this.deferredMapArchivesPromise;
    }
    private async loadMapArchives(engineType: EngineType, profile: GameProfileDescriptor | undefined, rfsEntries: string[]): Promise<void> {
        if (!this.rfs) {
            return;
        }
        const mapExtensions = [".mmx"];
        if (engineType === EngineType.YurisRevenge) {
            mapExtensions.push(".yro");
        }
        for (const ext of mapExtensions) {
            for (const rfsFile of rfsEntries) {
                if (!rfsFile.toLocaleLowerCase("en-US").endsWith(ext) || this.hasArchive(rfsFile)) {
                    continue;
                }
                const fileData = await this.rfs.openFile(rfsFile);
                if (fileData) {
                    this.addArchive(new MixFile(fileData.stream), rfsFile, {
                        layer: ResourceLayer.MapOverride,
                        source: "map",
                        profile: profile?.id,
                        provenance: [rfsFile],
                    });
                }
                else {
                    this.logger.warn(`Could not open RFS file ${rfsFile} for map archive loading.`);
                }
            }
        }
    }
    async loadStandaloneFiles(options?: {
        exclude?: string[];
    }): Promise<void> {
        this.logger.info("Loading standalone files into mem.archive...");
        if (!this.rfs) {
            this.logger.info("No real file system is mounted; skipping standalone file loading.");
            return;
        }
        // Ares/RA2 installations may overlay artwork outside MIX files too.
        // Keep the loose-resource set explicit so maps and large auxiliary
        // payloads are still handled by their dedicated loaders.
        const excludeSet = new Set<string>((options?.exclude || []).map((file) => gamePathKey(file)));
        const rfsIndex = await this.getRfsEntryIndex();
        const standaloneCandidates = new Map<string, {
            path: string;
            effectivePath: string;
            directoryIndex: number;
        }>();
        for (const candidate of rfsIndex.entries) {
            const normalizedEntryName = normalizeGamePath(candidate.effectivePath);
            const lowerEntryName = normalizedEntryName.toLocaleLowerCase("en-US");
            const excluded = excludeSet.has(gamePathKey(normalizedEntryName)) ||
                excludeSet.has(gamePathKey(gamePathLeaf(normalizedEntryName)));
            const isLooseRootWav = lowerEntryName.endsWith(".wav") && !normalizedEntryName.includes("/");
            const isStandaloneResource = lowerEntryName.endsWith(".ini") || lowerEntryName.endsWith(".csf") ||
                isLooseVisualResource(lowerEntryName);
            if (!(isStandaloneResource || isLooseRootWav) || excluded) {
                continue;
            }
            const pathKey = gamePathKey(normalizedEntryName);
            const previous = standaloneCandidates.get(pathKey);
            if (!previous || compareMountedEntryPrecedence(candidate, previous) > 0) {
                standaloneCandidates.set(pathKey, {
                    path: candidate.path,
                    effectivePath: candidate.effectivePath,
                    directoryIndex: candidate.directoryIndex,
                });
            }
        }
        const standaloneEntries = [...standaloneCandidates.values()]
            .sort((a, b) => compareResourcePaths(a.path, b.path));
        const looseFilesByAlias = new Map<string, {
            file: VirtualFile;
            path: string;
            directoryIndex: number;
        }>();
        // File-system handles are asynchronous. Reading a small bounded batch
        // in parallel removes the serialized per-file storage latency without
        // turning a large imported mod into an unbounded read burst. Promise.all
        // preserves entry order, so loose-file precedence remains deterministic.
        const readBatchSize = 8;
        for (let batchStart = 0; batchStart < standaloneEntries.length; batchStart += readBatchSize) {
            const batch = standaloneEntries.slice(batchStart, batchStart + readBatchSize);
            await Promise.all(batch.map(async (entry) => {
                try {
                    const file = await this.rfs!.openFile(entry.path);
                    if (file) {
                        // Imported archives are often stored below a picker
                        // folder (for example `Install/MIX/rulesmo.ini`).
                        // Engine lookups use the game-relative name, so keep
                        // every suffix alias while retaining nested include
                        // paths such as `rules/units.ini`. Also expose the
                        // canonical path of a recognized provider-copy tree.
                        const aliasSources = new Set([entry.effectivePath, entry.path]);
                        for (const aliasSource of aliasSources) {
                            const normalizedSegments = aliasSource.split("/");
                            for (let aliasStart = 0; aliasStart < normalizedSegments.length; aliasStart++) {
                                const alias = normalizedSegments.slice(aliasStart).join("/");
                                const aliasFile = VirtualFile.fromBytes(file.getBytes(), alias);
                                const aliasKey = gamePathKey(alias);
                                const previous = looseFilesByAlias.get(aliasKey);
                                const aliasCandidate = {
                                    file: aliasFile,
                                    path: entry.path,
                                    directoryIndex: entry.directoryIndex,
                                };
                                if (!previous || compareMountedEntryPrecedence(aliasCandidate, previous) > 0) {
                                    looseFilesByAlias.set(aliasKey, aliasCandidate);
                                }
                            }
                        }
                    }
                }
                catch (e) {
                    if (e instanceof FileNotFoundError) {
                        this.logger.warn(`Standalone file ${entry.path} not found during VFS loadStandaloneFiles.`);
                        return;
                    }
                    else {
                        throw e;
                    }
                }
            }));
        }
        const filesForMemArchive = [...looseFilesByAlias.values()].map(({ file }) => file);
        if (filesForMemArchive.length > 0) {
            const memArchive = new MemArchive();
            for (const vf of filesForMemArchive) {
                memArchive.addFile(vf);
            }
            this.addArchive(memArchive, "mem.archive", {
                layer: ResourceLayer.LooseOverride,
                source: "mod",
                profile: undefined,
                provenance: ["real-file-system"],
            });
            this.logger.info(`Added ${filesForMemArchive.length} standalone files to mem.archive`);
        }
        else {
            this.logger.info("No standalone files found or added to mem.archive.");
        }
    }
}
