import {
    CONTENT_IMPORT_IN_PROGRESS_FILE,
    INSTALLED_CONTENT_METADATA_FILE,
    isContentImportTransactionName,
    type InstalledContentMetadata,
} from "@/content/ContentIdentity";
import { gamePathKey } from "@/engine/GamePath";
import { detectContentProfile, GAME_PROFILES, isGameProfileId, type GameProfileId } from "@/engine/GameProfile";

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
}

export interface ContentLibraryItem {
    id: ContentSelectionId;
    kind: "builtin" | "mod";
    name: string;
    version?: string;
    profileId: GameProfileId;
    baseProfile: "ra2" | "yr";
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

function baseProfileForRuntime(profileId: GameProfileId): "ra2" | "yr" {
    return profileId === "ra2" ? "ra2" : "yr";
}

function parseMetadata(value: string): Partial<InstalledContentMetadata> | undefined {
    try {
        const parsed = JSON.parse(value) as Partial<InstalledContentMetadata>;
        if (typeof parsed !== "object" || parsed === null || typeof parsed.name !== "string") {
            return undefined;
        }
        return parsed;
    }
    catch {
        return undefined;
    }
}

function metadataProfile(metadata: Partial<InstalledContentMetadata> | undefined): GameProfileId | undefined {
    if (!metadata) {
        return undefined;
    }
    const candidate = metadata.runtimeProfile ??
        (metadata as Partial<InstalledContentMetadata> & { profileId?: unknown; profile?: unknown }).profileId ??
        (metadata as Partial<InstalledContentMetadata> & { profileId?: unknown; profile?: unknown }).profile;
    return typeof candidate === "string" && isGameProfileId(candidate) ? candidate : undefined;
}

function metadataBaseProfile(metadata: Partial<InstalledContentMetadata> | undefined): "ra2" | "yr" | undefined {
    return metadata?.baseProfile === "ra2" || metadata?.baseProfile === "yr"
        ? metadata.baseProfile
        : undefined;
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

async function readGeneratedMetadata(directory: FileSystemDirectoryHandle): Promise<Partial<InstalledContentMetadata> | undefined> {
    try {
        const file = await directory.getFileHandle(INSTALLED_CONTENT_METADATA_FILE);
        return parseMetadata(await (await file.getFile()).text());
    }
    catch {
        return undefined;
    }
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
    } = {}): Promise<ContentSelection> {
        const url = options.location ? new URL(options.location.href) : new URL(window.location.href);
        const fallbackProfile = options.fallbackProfile ?? "ra2";
        const explicitContent = parseContentSelectionId(url.searchParams.get("content"));
        const legacyMod = url.searchParams.get("mod");
        const requested = explicitContent ?? (legacyMod ? parseContentSelectionId(`mod:${legacyMod}`) : undefined);
        if (requested) {
            const selection = await this.selectionFromId(requested, fallbackProfile);
            if (selection && await this.isSelectionAvailable(selection.id) !== false) {
                persistContentSelection(selection.id, options.storage);
                return selection;
            }
        }

        const persistedId = readPersistedContentSelection(options.storage);
        if (persistedId) {
            const persistedSelection = await this.selectionFromId(persistedId, fallbackProfile);
            const isAvailable = persistedSelection
                ? await this.isSelectionAvailable(persistedSelection.id)
                : false;
            if (persistedSelection && isAvailable !== false) {
                return persistedSelection;
            }
            // A deleted mod or removed base game must not trap the next boot
            // in a dead route. The user can select it again after reinstalling.
            persistContentSelection(undefined, options.storage);
        }

        // A complete installation can be selected as one game folder on
        // mobile. Once the native shell seeds it into OPFS, select its most
        // specific recognized profile without requiring a second import.
        const detectedProfile = await this.detectImportedProfile();
        const builtinId: BuiltinContentId = detectedProfile === "mental-omega"
            ? "builtin:mental-omega"
            : detectedProfile === "yr" ? "builtin:yr" : "builtin:ra2";
        return { id: builtinId, kind: "builtin", profileId: profileForBuiltin(builtinId) };
    }

    async listLibrary(): Promise<ContentLibraryItem[]> {
        if (typeof navigator.storage?.getDirectory !== "function") {
            return this.builtinItems(new Set(), false);
        }
        const root = await navigator.storage.getDirectory();
        const rootFiles: string[] = [];
        for (const [name, handle] of await directoryEntries(root)) {
            if (handle.kind === "file") {
                rootFiles.push(name);
            }
        }
        const baseProfiles = this.detectBaseProfiles(rootFiles);
        const isMentalOmegaInstalled = baseProfiles.has("yr") && detectContentProfile(rootFiles) === "mental-omega";
        const items = this.builtinItems(baseProfiles, isMentalOmegaInstalled);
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
            const metadataBase = metadataBaseProfile(metadata);
            const resolvedProfile = metadataProfile(metadata) ??
                (metadataBase === "yr" ? "yr" : "ra2");
            const baseProfile = metadataBase ?? baseProfileForRuntime(resolvedProfile);
            const extensions = Array.isArray(metadata?.extensions)
                ? metadata.extensions.filter((extension): extension is string => typeof extension === "string")
                : resolvedProfile === "mental-omega" ? ["ares"] : [];
            items.push({
                id: `mod:${modId}`,
                kind: "mod",
                modId,
                name: typeof metadata?.name === "string" && metadata.name.trim() ? metadata.name : modId,
                version: typeof metadata?.version === "string" ? metadata.version : undefined,
                profileId: resolvedProfile,
                baseProfile,
                extensions,
                installed: true,
                status: baseProfiles.has(baseProfile) ? "ready" : "needs-base",
            });
        }
        return items;
    }

    private async selectionFromId(id: ContentSelectionId, fallbackProfile: GameProfileId): Promise<ContentSelection | undefined> {
        if (isBuiltinContentId(id)) {
            return { id, kind: "builtin", profileId: profileForBuiltin(id) };
        }
        const modId = id.slice("mod:".length);
        if (isContentImportTransactionName(modId)) {
            return undefined;
        }
        const installed = await this.findInstalledMod(modId);
        if (installed?.exists === false) {
            return undefined;
        }
        return {
            id,
            kind: "mod",
            modId,
            profileId: metadataProfile(installed?.metadata) ?? installed?.profileId ?? fallbackProfile,
        };
    }

    private async findInstalledMod(modId: string): Promise<{
        exists: boolean;
        metadata?: Partial<InstalledContentMetadata>;
        profileId?: GameProfileId;
    } | undefined> {
        if (typeof navigator.storage?.getDirectory !== "function") {
            return undefined;
        }
        try {
            const root = await navigator.storage.getDirectory();
            const mods = await root.getDirectoryHandle("mods");
            const mod = await mods.getDirectoryHandle(modId);
            const metadata = await readGeneratedMetadata(mod);
            if (!metadata || await hasImportInProgressMarker(mod)) {
                return { exists: false };
            }
            return {
                exists: true,
                metadata,
                profileId: metadataProfile(metadata),
            };
        }
        catch {
            return { exists: false };
        }
    }

    private async isSelectionAvailable(id: ContentSelectionId): Promise<boolean | undefined> {
        if (typeof navigator.storage?.getDirectory !== "function") {
            return undefined;
        }
        try {
            const root = await navigator.storage.getDirectory();
            const rootFiles: string[] = [];
            for (const [name, handle] of await directoryEntries(root)) {
                if (handle.kind === "file") {
                    rootFiles.push(name);
                }
            }
            const baseProfiles = this.detectBaseProfiles(rootFiles);
            if (id.startsWith("mod:")) {
                const installed = await this.findInstalledMod(id.slice("mod:".length));
                if (!installed) {
                    return undefined;
                }
                if (!installed.exists) {
                    return false;
                }
                const profileId = metadataProfile(installed.metadata) ?? installed.profileId;
                const baseProfile = metadataBaseProfile(installed.metadata) ??
                    (profileId ? baseProfileForRuntime(profileId) : undefined);
                return baseProfile ? baseProfiles.has(baseProfile) : false;
            }
            if (!isBuiltinContentId(id)) {
                return false;
            }
            if (id === "builtin:mental-omega") {
                return baseProfiles.has("yr") && detectContentProfile(rootFiles) === "mental-omega";
            }
            return baseProfiles.has(baseProfileForRuntime(profileForBuiltin(id)));
        }
        catch {
            return undefined;
        }
    }

    /**
     * The profile of a game installation that is served over HTTP.
     *
     * The manifest names the files of the installation, so the profile is
     * recognised the same way as for a local one.
     */
    private async detectServedProfile(): Promise<GameProfileId | undefined> {
        const baseUrl = this.getGameResHttpBaseUrl();
        if (!baseUrl) {
            return undefined;
        }
        try {
            const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/manifest.json`);
            if (!response.ok) {
                return undefined;
            }
            const manifest = await response.json() as { files?: string[] };
            if (!Array.isArray(manifest.files) || manifest.files.length === 0) {
                return undefined;
            }
            return detectContentProfile(manifest.files);
        }
        catch {
            return undefined;
        }
    }

    /** The address a game installation is served from, if one is configured. */
    private getGameResHttpBaseUrl(): string | undefined {
        try {
            const url = (window as any).__ra2debug?.config?.gameResHttpBaseUrl;
            if (typeof url === "string" && url) {
                return url;
            }
        }
        catch {
        }
        return undefined;
    }

    private async detectImportedProfile(): Promise<GameProfileId> {
        const servedProfile = await this.detectServedProfile();
        if (servedProfile) {
            return servedProfile;
        }
        if (typeof navigator.storage?.getDirectory !== "function") {
            return "ra2";
        }
        try {
            const root = await navigator.storage.getDirectory();
            const rootFiles: string[] = [];
            for (const [name, handle] of await directoryEntries(root)) {
                if (handle.kind === "file") {
                    rootFiles.push(name);
                }
            }
            const baseProfiles = this.detectBaseProfiles(rootFiles);
            if (baseProfiles.has("yr")) {
                return detectContentProfile(rootFiles) === "mental-omega" ? "mental-omega" : "yr";
            }
            return "ra2";
        }
        catch {
            return "ra2";
        }
    }

    private detectBaseProfiles(files: Iterable<string>): Set<"ra2" | "yr"> {
        const names = new Set([...files].map((file) => gamePathKey(file)));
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
