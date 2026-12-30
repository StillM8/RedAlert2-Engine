import {
    CONTENT_IMPORT_IN_PROGRESS_FILE,
    INSTALLED_CONTENT_METADATA_FILE,
    isContentImportTransactionName,
} from "@/content/ContentIdentity";
import { Config } from "@/Config";
import { IniFile } from "@/data/IniFile";
import { gamePathKey, tryNormalizeGamePath } from "@/engine/GamePath";
import { parseServedGameFiles } from "./ServedGameManifest";
import { detectContentProfile, GAME_PROFILES, type GameProfileId } from "@/engine/GameProfile";
import { baseProfileForRuntime, PackageProfileError, resolveInstalledPackageProfile, type PackageProfileDescriptor, type PackageProfileIssue } from "./PackageProfile";

export type BuiltinContentId = "builtin:ra2" | "builtin:yr" | "builtin:mental-omega";
export type ContentSelectionId = BuiltinContentId | `mod:${string}`;
export const ACTIVE_CONTENT_STORAGE_KEY = "_ra2_active_content";

export interface ContentSelectionStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

export interface ContentSelection {
    id: ContentSelectionId;
    kind: "builtin" | "mod";
    profileId: GameProfileId;
    modId?: string;
    /** Validated data-only declaration for an installed package. */
    packageProfile?: Readonly<PackageProfileDescriptor>;
    /** A rejected mod request was recovered to another valid selection, not mounted. */
    rejectedPackage?: { modId: string; issue: PackageProfileIssue };
}

export interface ContentLibraryItem {
    id: ContentSelectionId;
    kind: "builtin" | "mod";
    name: string;
    version?: string;
    profileId?: GameProfileId;
    baseProfile?: "ra2" | "yr";
    metadataIssue?: PackageProfileIssue;
    extensions: readonly string[];
    installed: boolean;
    status: "ready" | "needs-base" | "unknown";
    modId?: string;
}

function isBuiltinContentId(value: string): value is BuiltinContentId {
    return value === "builtin:ra2" || value === "builtin:yr" || value === "builtin:mental-omega";
}

export function parseContentSelectionId(value: string | null | undefined): ContentSelectionId | undefined {
    if (!value) {
        return undefined;
    }
    if (isBuiltinContentId(value)) {
        return value;
    }
    if (!value.startsWith("mod:")) {
        return undefined;
    }
    const modId = value.slice("mod:".length);
    if (!modId || !/^[a-z0-9_-]+$/i.test(modId)) {
        return undefined;
    }
    return `mod:${modId}`;
}

function profileForBuiltin(id: BuiltinContentId): GameProfileId {
    switch (id) {
        case "builtin:yr": return "yr";
        case "builtin:mental-omega": return "mental-omega";
        default: return "ra2";
    }
}

type BaseProfile = "ra2" | "yr";

interface ContentAvailability {
    root?: FileSystemDirectoryHandle;
    storageSupported: boolean;
    inventoryKnown: boolean;
    baseProfiles: Set<BaseProfile>;
    isMentalOmegaInstalled: boolean;
    detectedProfile: GameProfileId;
}

async function directoryEntries(directory: FileSystemDirectoryHandle): Promise<[string, FileSystemHandle][]> {
    const candidate = directory as unknown as {
        entries?: unknown;
    };
    if (typeof candidate.entries === "function") {
        const entries: [string, FileSystemHandle][] = [];
        for await (const entry of (candidate.entries as () => AsyncIterable<[string, FileSystemHandle]>)()) {
            entries.push(entry);
        }
        return entries;
    }
    if (candidate.entries instanceof Map) {
        return [...candidate.entries].map(([name, entry]) => [name, entry as FileSystemHandle]);
    }
    const keys = (directory as unknown as { keys?: unknown }).keys;
    if (typeof keys === "function") {
        const entries: [string, FileSystemHandle][] = [];
        for await (const name of (keys as () => AsyncIterable<string>).call(directory)) {
            try {
                entries.push([name, await directory.getDirectoryHandle(name)]);
            }
            catch {
                entries.push([name, await directory.getFileHandle(name)]);
            }
        }
        return entries;
    }
    throw new Error("Content directory does not support enumeration");
}

interface MetadataRecord {
    present: true;
    value?: Record<string, unknown>;
}

/** Distinguish an absent completion record from a present but invalid record.
 * The latter remains visible in the mod library with an explicit diagnostic. */
async function readGeneratedMetadata(directory: FileSystemDirectoryHandle): Promise<MetadataRecord | undefined> {
    let file: FileSystemFileHandle;
    try {
        file = await directory.getFileHandle(INSTALLED_CONTENT_METADATA_FILE);
    }
    catch (error) {
        return isNotFoundError(error) ? undefined : { present: true };
    }
    try {
        const parsed: unknown = JSON.parse(await (await file.getFile()).text());
        return { present: true, value: parsed && typeof parsed === "object" && !Array.isArray(parsed)
            ? parsed as Record<string, unknown> : undefined };
    }
    catch {
        return { present: true };
    }
}

function metadataIssue(error: unknown): PackageProfileIssue {
    return error instanceof PackageProfileError ? error.issue : "invalid-record";
}

function isNotFoundError(error: unknown): boolean {
    const name = (error as { name?: unknown } | undefined)?.name;
    if (name === "NotFoundError") {
        return true;
    }
    const message = error instanceof Error ? error.message : String(error);
    return /(?:not found|notfounderror|no such file|entry not found|directory not found|file not found)/i.test(message);
}

async function hasImportInProgressMarker(directory: FileSystemDirectoryHandle): Promise<boolean> {
    try {
        await directory.getFileHandle(CONTENT_IMPORT_IN_PROGRESS_FILE);
        return true;
    }
    catch (error) {
        if (isNotFoundError(error)) {
            return false;
        }
        return true;
    }
}

function getDefaultSelectionStorage(): ContentSelectionStorage | undefined {
    try {
        return typeof globalThis.localStorage === "undefined" ? undefined : globalThis.localStorage;
    }
    catch {
        return undefined;
    }
}

export function readPersistedContentSelection(storage = getDefaultSelectionStorage()): ContentSelectionId | undefined {
    if (!storage) {
        return undefined;
    }
    try {
        return parseContentSelectionId(storage.getItem(ACTIVE_CONTENT_STORAGE_KEY));
    }
    catch {
        return undefined;
    }
}

/** A first-import refresh is only an automatic startup selection, never
 * an override of the user's route or last successful Mods menu choice. */
export function hasExplicitContentPreference(
    location: Pick<Location, "href">,
    storage = getDefaultSelectionStorage(),
): boolean {
    const params = new URL(location.href).searchParams;
    const legacyMod = params.get("mod");
    return !!(parseContentSelectionId(params.get("content"))
        ?? (legacyMod ? parseContentSelectionId(`mod:${legacyMod}`) : undefined)
        ?? readPersistedContentSelection(storage));
}

export function persistContentSelection(
    id: ContentSelectionId | undefined,
    storage = getDefaultSelectionStorage(),
): void {
    if (!storage) {
        return;
    }
    try {
        if (id) {
            storage.setItem(ACTIVE_CONTENT_STORAGE_KEY, id);
        }
        else {
            storage.removeItem(ACTIVE_CONTENT_STORAGE_KEY);
        }
    }
    catch {
        // Private browsing and embedded WebViews can reject localStorage.
        // The URL route still handles the current reload in that case.
    }
}

/** Shared content catalog, imported-install detector, and Mod Menu route resolver. */
export class ContentRegistry {
    /**
     * Resolve the route written by the Mods screen, then its persisted copy
     * for the next cold start. There is no separate startup content picker:
     * the persisted route is simply the last successful Mods selection.
     */
    async resolveSelection(options: {
        location?: Location;
        fallbackProfile?: GameProfileId;
        storage?: ContentSelectionStorage;
        /** Splash/preview resolution must not consume a rejected persisted selection. */
        persist?: boolean;
    } = {}): Promise<ContentSelection> {
        const url = options.location ? new URL(options.location.href) : new URL(window.location.href);
        const fallbackProfile = options.fallbackProfile ?? "ra2";
        const explicitContent = parseContentSelectionId(url.searchParams.get("content"));
        const legacyMod = url.searchParams.get("mod");
        const requested = explicitContent ?? (legacyMod ? parseContentSelectionId(`mod:${legacyMod}`) : undefined);
        const availability = await this.inspectAvailability();
        let rejectedPackage: ContentSelection["rejectedPackage"];
        const reject = (modId: string, issue: PackageProfileIssue) => { rejectedPackage ??= { modId, issue }; };
        const result = (selection: ContentSelection): ContentSelection =>
            rejectedPackage ? { ...selection, rejectedPackage } : selection;
        if (requested) {
            const selection = await this.availableSelectionFromId(requested, fallbackProfile, availability, reject);
            if (selection) {
                if (options.persist !== false) persistContentSelection(selection.id, options.storage);
                return result(selection);
            }
        }

        const persistedId = readPersistedContentSelection(options.storage);
        if (persistedId) {
            const persistedSelection = persistedId === requested
                ? undefined // An unavailable explicit selection was already checked above.
                : await this.availableSelectionFromId(persistedId, fallbackProfile, availability, reject);
            if (persistedSelection) {
                return result(persistedSelection);
            }
            // A deleted mod or removed base game must not trap the next boot
            // in a dead route. The user can select it again after reinstalling.
            if (options.persist !== false) persistContentSelection(undefined, options.storage);
        }

        // A complete installation can be selected as one game folder on
        // mobile. Once the native shell seeds it into OPFS, select its most
        // specific recognized profile without requiring a second import.
        const detectedProfile = availability.detectedProfile;
        const builtinId: BuiltinContentId = detectedProfile === "mental-omega"
            ? "builtin:mental-omega"
            : detectedProfile === "yr" ? "builtin:yr" : "builtin:ra2";
        return result({ id: builtinId, kind: "builtin", profileId: profileForBuiltin(builtinId) });
    }

    async listLibrary(): Promise<ContentLibraryItem[]> {
        const { root, baseProfiles, isMentalOmegaInstalled } = await this.inspectAvailability();
        const items = this.builtinItems(baseProfiles, isMentalOmegaInstalled);
        if (!root) {
            return items;
        }
        let modsDirectory: FileSystemDirectoryHandle;
        try {
            modsDirectory = await root.getDirectoryHandle("mods");
        }
        catch {
            return items;
        }
        for (const [modId, handle] of await directoryEntries(modsDirectory)) {
            if (isContentImportTransactionName(modId) || handle.kind !== "directory") {
                continue;
            }
            const modDirectory = handle as FileSystemDirectoryHandle;
            const metadata = await readGeneratedMetadata(modDirectory);
            // Only completed UI imports belong in the selectable library.
            // This also hides an interrupted Android/WebView copy until the
            // user retries it, rather than booting a partial resource graph.
            if (!metadata || await hasImportInProgressMarker(modDirectory)) {
                continue;
            }
            const record = metadata.value;
            const common = {
                id: `mod:${modId}` as const,
                kind: "mod" as const,
                modId,
                name: typeof record?.name === "string" && record.name.trim() ? record.name : modId,
                version: typeof record?.version === "string" ? record.version : undefined,
                installed: true,
            };
            try {
                const { runtimeProfile, baseProfile, extensions } = resolveInstalledPackageProfile(record, modId);
                items.push({ ...common, profileId: runtimeProfile, baseProfile, extensions,
                    status: baseProfiles.has(baseProfile) ? "ready" : "needs-base" });
            }
            catch (error) {
                items.push({ ...common, extensions: [], status: "unknown", metadataIssue: metadataIssue(error) });
            }
        }
        return items;
    }

    private async availableSelectionFromId(
        id: ContentSelectionId,
        fallbackProfile: GameProfileId,
        availability: ContentAvailability,
        reject: (modId: string, issue: PackageProfileIssue) => void,
    ): Promise<ContentSelection | undefined> {
        if (isBuiltinContentId(id)) {
            const profileId = profileForBuiltin(id);
            const available = id === "builtin:mental-omega"
                ? availability.isMentalOmegaInstalled
                : availability.baseProfiles.has(baseProfileForRuntime(profileId));
            return available || !availability.inventoryKnown
                ? { id, kind: "builtin", profileId }
                : undefined;
        }
        const modId = id.slice("mod:".length);
        if (isContentImportTransactionName(modId)) {
            return undefined;
        }
        if (!availability.root) {
            // Keep the legacy route resolver usable where storage APIs are
            // absent (e.g. unit tests or an embedded host), but a manifest
            // alone cannot establish that an imported mod is installed.
            return !availability.storageSupported && !availability.inventoryKnown
                ? { id, kind: "mod", modId, profileId: fallbackProfile }
                : undefined;
        }
        try {
            const mods = await availability.root.getDirectoryHandle("mods");
            const mod = await mods.getDirectoryHandle(modId);
            const metadata = await readGeneratedMetadata(mod);
            if (!metadata || await hasImportInProgressMarker(mod)) {
                reject(modId, "invalid-record");
                return undefined;
            }
            let descriptor: PackageProfileDescriptor;
            try {
                descriptor = resolveInstalledPackageProfile(metadata.value, modId);
            }
            catch (error) {
                reject(modId, metadataIssue(error));
                return undefined;
            }
            const { runtimeProfile: profileId, baseProfile } = descriptor;
            // Unlike legacy builtin routes, an installed mod must have a
            // proven base even if the root inventory could not be enumerated.
            return availability.baseProfiles.has(baseProfile)
                ? { id, kind: "mod", modId, profileId, packageProfile: descriptor }
                : undefined;
        }
        catch {
            return undefined;
        }
    }

    /**
     * Take one fresh inventory of the local root and configured served game.
     * Each source must independently contain its required base archives:
     * combining two partial installs can select a runtime neither can boot.
     * Only the independently complete profile sets are combined.
     */
    private async inspectAvailability(): Promise<ContentAvailability> {
        const storageSupported = typeof globalThis.navigator?.storage?.getDirectory === "function";
        let root: FileSystemDirectoryHandle | undefined;
        let localFiles: string[] | undefined;
        if (storageSupported) {
            try {
                root = await navigator.storage.getDirectory();
                localFiles = (await directoryEntries(root))
                    .filter(([, handle]) => handle.kind === "file")
                    .map(([name]) => name);
            }
            catch {
                // No usable local inventory. The served source may still
                // independently prove that its own base files are complete.
            }
        }
        const baseUrl = await this.getGameResHttpBaseUrl();
        const servedFiles = baseUrl ? await this.readServedFiles(baseUrl) : undefined;
        const localProfiles = this.detectBaseProfiles(localFiles ?? []);
        const servedProfiles = this.detectBaseProfiles(servedFiles ?? []);
        const localMentalOmega = localProfiles.has("yr") && detectContentProfile(localFiles ?? []) === "mental-omega";
        const servedMentalOmega = servedProfiles.has("yr") && detectContentProfile(servedFiles ?? []) === "mental-omega";
        const baseProfiles = new Set([...localProfiles, ...servedProfiles]);
        const isMentalOmegaInstalled = localMentalOmega || servedMentalOmega;

        // An explicitly configured, complete served install is still the
        // default for auto-boot (the player may be testing a different game
        // from the local one). If it is incomplete/unreachable, fall back to
        // the complete local profile instead of trusting a mod-only hint.
        const detectedProfile = servedMentalOmega ? "mental-omega"
            : servedProfiles.has("yr") ? "yr"
            : servedProfiles.has("ra2") ? "ra2"
            : localMentalOmega ? "mental-omega"
            : localProfiles.has("yr") ? "yr" : "ra2";
        return {
            root,
            storageSupported,
            inventoryKnown: localFiles !== undefined || baseUrl !== undefined,
            baseProfiles,
            isMentalOmegaInstalled,
            detectedProfile,
        };
    }

    private async readServedFiles(baseUrl: string): Promise<string[] | undefined> {
        try {
            const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/manifest.json`, { cache: "no-store" });
            if (!response.ok) {
                return undefined;
            }
            return parseServedGameFiles(await response.json());
        }
        catch {
            return undefined;
        }
    }

    /** App.tsx resolves its splash/profile before Application.loadConfig. */
    private async getGameResHttpBaseUrl(): Promise<string | undefined> {
        try {
            if (typeof window === "undefined") {
                return undefined;
            }
            let config: Config | undefined = (window as any).__ra2debug?.config;
            if (!config) {
                // Avoid clearing a valid persisted HTTP-backed mod during
                // cold boot merely because the live config is not loaded yet.
                // Read the same config the application itself will use.
                const response = await fetch("/config.ini", { cache: "no-store" });
                if (!response.ok) {
                    return undefined;
                }
                config = new Config();
                config.load(new IniFile(await response.text()));
            }
            const url = config.gameResHttpBaseUrl;
            return typeof url === "string" && url ? url : undefined;
        }
        catch {
            return undefined;
        }
    }

    private detectBaseProfiles(files: Iterable<string>): Set<"ra2" | "yr"> {
        // GameRes checks root archive names at mount time. Nested entries
        // may be useful to a profile, but must not satisfy the base check.
        const names = new Set([...files].flatMap((file) => {
            const normalized = tryNormalizeGamePath(file);
            return normalized ? [gamePathKey(normalized)] : [];
        }));
        const result = new Set<"ra2" | "yr">();
        if (GAME_PROFILES.ra2.requiredFiles.every((file) => names.has(gamePathKey(file)))) {
            result.add("ra2");
        }
        if (GAME_PROFILES.yr.requiredFiles.every((file) => names.has(gamePathKey(file)))) {
            result.add("yr");
        }
        return result;
    }

    private builtinItems(baseProfiles: Set<"ra2" | "yr">, isMentalOmegaInstalled: boolean): ContentLibraryItem[] {
        const items: ContentLibraryItem[] = [
            {
                id: "builtin:ra2",
                kind: "builtin",
                name: GAME_PROFILES.ra2.displayName,
                profileId: "ra2",
                baseProfile: "ra2",
                extensions: [],
                installed: baseProfiles.has("ra2"),
                status: baseProfiles.has("ra2") ? "ready" : "needs-base",
            },
            {
                id: "builtin:yr",
                kind: "builtin",
                name: GAME_PROFILES.yr.displayName,
                profileId: "yr",
                baseProfile: "yr",
                extensions: [],
                installed: baseProfiles.has("yr"),
                status: baseProfiles.has("yr") ? "ready" : "needs-base",
            },
        ];
        if (isMentalOmegaInstalled) {
            items.push({
                id: "builtin:mental-omega",
                kind: "builtin",
                name: GAME_PROFILES["mental-omega"].displayName,
                profileId: "mental-omega",
                baseProfile: "yr",
                extensions: ["ares"],
                installed: true,
                status: "ready",
            });
        }
        return items;
    }
}
