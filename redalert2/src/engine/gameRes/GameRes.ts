import { refreshShellCssAssets } from "./ShellCssAssets";
import { mountStandaloneGameResources } from "./mountStandaloneGameResources";
import { DataStream } from '../../data/DataStream';
import { MixFile } from '../../data/MixFile';
import { MixEntry } from '../../data/MixEntry';
import { VirtualFileSystem } from '../../data/vfs/VirtualFileSystem';
import { Engine, EngineType } from '../Engine';
import { ResourceLoader, LoaderResult } from '../ResourceLoader';
import { DownloadError } from '../../network/HttpRequest';
import { AppLogger } from '../../util/logger';
import { GameResConfig } from './GameResConfig';
import { ChecksumError } from './importError/ChecksumError';
import { FileNotFoundError as GameResFileNotFoundError } from './importError/FileNotFoundError';
import { NoStorageError } from './importError/NoStorageError';
import { Crc32 } from '../../data/Crc32';
import { isNativeShell, isTauriDesktopShell } from '../../shell/nativeShell';
import { Palette } from '../../data/Palette';
import { ShpFile } from '../../data/ShpFile';
import { PcxFile } from '../../data/PcxFile';
import { ImageUtils } from '../gfx/ImageUtils';
import { RgbaBitmap } from '../../data/Bitmap';
import { CanvasUtils } from '../gfx/CanvasUtils';
import { GameResBoxApi } from '../../gui/component/GameResBoxApi';
import { GameResSource } from './GameResSource';
import { RealFileSystem } from '../../data/vfs/RealFileSystem';
import { HttpDirectory } from "@/data/vfs/HttpDirectory";
import { parseServedGameFiles } from "@/content/ServedGameManifest";
import { ResourceType, resourcesForPrefetch, theaterSpecificResources } from '../resourceConfigs';
import { CdnResourceLoader } from './CdnResourceLoader';
import { LocalPrefs, StorageKey } from '../../LocalPrefs';
import { FileSystemUtil } from './FileSystemUtil';
import { StorageQuotaError } from '../../data/vfs/StorageQuotaError';
import { FileNotFoundError as VfsFileNotFoundError } from '../../data/vfs/FileNotFoundError';
import { IOError } from '../../data/vfs/IOError';
import { GameResImporter, type ImportProgressCallback } from './GameResImporter';
import type { Strings } from '../../data/Strings';
import SplashScreen from '../../gui/component/SplashScreen';
import type { Viewport } from '../../gui/Viewport';
import type { Config } from '../../Config';
import { RealFileSystemDir } from '../../data/vfs/RealFileSystemDir';
import { MemArchive } from '../../data/vfs/MemArchive';
import { VirtualFile } from '../../data/vfs/VirtualFile';
import { detectContentProfile, GAME_PROFILES, type GameProfileId } from '../GameProfile';
import { ResourceLayer } from '../../data/vfs/ResourceLayer';
import { gamePathKey, normalizeGamePath, tryNormalizeGamePath } from '../GamePath';
import { CONTENT_IMPORT_IN_PROGRESS_FILE } from "../../content/ContentIdentity";
import type { ContentImportSource } from '../../content/PlatformContentProvider';
interface FsAccessLibrary {
    support: {
        adapter: {
            native?: boolean;
            cache?: boolean;
            indexeddb?: boolean;
        };
    };
    adapters: {
        indexeddb?: any;
        cache?: any;
    };
    getOriginPrivateDirectory: (module?: any) => Promise<FileSystemDirectoryHandle>;
}
interface InitResult {
    profileId: GameProfileId;
    configToPersist?: GameResConfig;
    cdnResLoader?: CdnResourceLoader;
}
const shellIconFiles = [
    "wouref.pcx", "wodref.pcx", "wouact.pcx", "wodact.pcx",
    "dnarrowr.pcx", "dnarrowp.pcx", "uparrowr.pcx", "uparrowp.pcx",
    "sbgript.pcx", "sbgripm.pcx", "sbgripb.pcx", "trakgrip.pcx",
];

type LoadProgressCallback = (loadingText?: string, backgroundImage?: string | Blob) => void;
type FatalErrorCallback = (error: Error, strings: Strings) => Promise<void>;
type ImportErrorCallback = (error: Error, strings: Strings) => Promise<void>;

function isContentImportSource(value: unknown): value is ContentImportSource {
    if (!value || value instanceof URL) {
        return false;
    }
    const source = value as Partial<ContentImportSource>;
    return (source.kind === "directory" || source.kind === "archives")
        && Array.isArray(source.files)
        && typeof source.readFile === "function"
        && typeof source.dispose === "function";
}

// Read one bounded Blob slice at a time. A stream chunk has no specified
// maximum size, so do not rely on the runtime's default chunk boundaries.
const archiveCrcWindowBytes = 1024 * 1024;

async function archiveCrc32(file: File): Promise<number> {
    const crc = new Crc32();
    let offset = 0;
    do {
        const end = Math.min(offset + archiveCrcWindowBytes, file.size);
        const bytes = await file.slice(offset, end).arrayBuffer();
        if (bytes.byteLength !== end - offset) {
            throw new DOMException("Incomplete archive checksum window", "NotReadableError");
        }
        crc.append(new Uint8Array(bytes));
        offset = end;
    } while (offset < file.size);
    return crc.get();
}

function isOptionalTauntsNotFoundError(error: any): boolean {
    const expectedName = Engine.rfsSettings.tauntsDir.toLocaleLowerCase("en-US");
    const candidates = [error?.file, error?.fileName, error?.filename]
        .filter((value): value is string => typeof value === "string")
        .map((value) => value.replace(/\\/g, "/").split("/").pop()?.toLocaleLowerCase("en-US"));
    if (candidates.includes(expectedName)) {
        return true;
    }
    return typeof error?.message === "string" &&
        new RegExp(`(?:file|directory)\\s+"${Engine.rfsSettings.tauntsDir}"\\s+not found`, "i").test(error.message);
}

export class GameRes {
    private appVersion: string;
    private modName?: string;
    /** The files of a game installation that is served over HTTP. */
    private servedGameFiles: string[] = [];
    private fsAccessLib: FsAccessLibrary;
    private localPrefs: LocalPrefs;
    private strings: Strings;
    private rootEl: HTMLElement;
    private splashScreen: any;
    private viewport: Viewport;
    private appConfig: Config;
    private appResPath: string;
    private sentry?: any;
    private profile: GameProfileId;
    constructor(appVersion: string, modName: string | undefined, fsAccessLib: FsAccessLibrary, localPrefs: LocalPrefs, strings: Strings, rootEl: HTMLElement, splashScreen: any, viewport: Viewport, appConfig: Config, appResPath: string, sentry?: any, profile: GameProfileId = "ra2", private readonly packageExtensions: readonly string[] = [], private readonly allowImportedProfileRefresh = false) {
        this.appVersion = appVersion;
        this.modName = modName;
        this.fsAccessLib = fsAccessLib;
        this.localPrefs = localPrefs;
        this.strings = strings;
        this.rootEl = rootEl;
        this.splashScreen = splashScreen;
        this.viewport = viewport;
        this.appConfig = appConfig;
        this.appResPath = appResPath;
        this.sentry = sentry;
        this.profile = profile;
    }
    async init(persistedConfig: GameResConfig | undefined, onFatalError: FatalErrorCallback, onImportError: ImportErrorCallback): Promise<InitResult> {
        let resourcesLoadedSuccessfully = false;
        let configRequiresSave = false;
        let createdBlobUrl: string | undefined;
        let cdnResourceLoader: CdnResourceLoader | undefined = undefined;
        const updateSplashScreen: LoadProgressCallback = (text, image) => {
            if (text)
                this.splashScreen.setLoadingText(text);
            if (image) {
                let imageUrl: string;
                if (typeof image === 'string') {
                    imageUrl = image;
                }
                else {
                    if (createdBlobUrl)
                        URL.revokeObjectURL(createdBlobUrl);
                    createdBlobUrl = URL.createObjectURL(image);
                    imageUrl = createdBlobUrl;
                }
                this.splashScreen.setBackgroundImage(imageUrl);
            }
        };
        Engine.setActiveMod(undefined);
        let nativeFsHandle: FileSystemDirectoryHandle | undefined;
        try {
            nativeFsHandle = await this.getBrowserFsHandle("native");
        }
        catch (e) {
            if (!(e instanceof NoStorageError))
                throw e;
        }
        let migrationDone = false;
        try {
            if (nativeFsHandle) {
                migrationDone = await this.migrateStorageToNative(nativeFsHandle, updateSplashScreen);
            }
        }
        catch (e: any) {
            console.warn("Storage migration to native failed", e);
            const error = new Error("Failed to migrate files to native file system");
            (error as any).cause = e;
            this.sentry?.captureException(error);
            migrationDone = false;
        }
        finally {
            updateSplashScreen(this.strings.get("GUI:LoadingEx"));
        }
        let rfs: RealFileSystem | undefined;
        try {
            const fsHandleToUse = migrationDone && nativeFsHandle ? nativeFsHandle : await this.getBrowserFsHandle("fallback");
            if (fsHandleToUse) {
                rfs = await Engine.initRfs(fsHandleToUse);
            }
        }
        catch (e) {
            if (!(e instanceof NoStorageError))
                throw e;
            console.warn("No storage adapters available.");
        }
        // A browser cannot store a whole game installation, so the archives
        // can be read from a host instead. The directory is mounted under the
        // root, so it takes part in the layering like a local copy.
        const httpBaseUrl = this.appConfig.gameResHttpBaseUrl;
        let servedDirectory: HttpDirectory | undefined;
        this.servedGameFiles = [];
        if (httpBaseUrl && rfs) {
            try {
                const response = await fetch(`${httpBaseUrl.replace(/\/+$/, "")}/manifest.json`, { cache: "no-store" });
                if (response.ok) {
                    const files = parseServedGameFiles(await response.json());
                    if (files) {
                        servedDirectory = new HttpDirectory(httpBaseUrl, files);
                        rfs.addHttpDirectory(servedDirectory);
                        this.servedGameFiles = files;
                        console.log(`[GameRes] Serving the game installation from ${httpBaseUrl}`);
                    }
                    else {
                        console.warn("[GameRes] Ignoring malformed served game manifest.");
                    }
                }
                else {
                    console.warn(`[GameRes] The served game installation at ${httpBaseUrl} has no manifest.`);
                }
            }
            catch (error) {
                console.warn(`[GameRes] The served game installation at ${httpBaseUrl} could not be reached:`, error);
            }
        }
        let currentConfig = persistedConfig;
        const desktopShell = isTauriDesktopShell();
        let localGameFilesFound = false;
        if (rfs && (!currentConfig || currentConfig.isCdn())) {
            const rootDir = rfs.getRootDirectory();
            console.log('[GameRes] Checking for existing game files. RFS rootDir:', rootDir);
            localGameFilesFound = !!rootDir && await this.lookForGameFiles(rootDir);
            if (!localGameFilesFound && this.servedGameFiles.length > 0) {
                // The served installation stands in for a local one.
                const served = new Set(this.servedGameFiles.map((name) => gamePathKey(name)));
                const missing = this.getRequiredGameFiles()
                    .filter((file) => !served.has(gamePathKey(file)));
                console.log(`[GameRes] The served installation is missing: ${missing.join(", ")}`);
                localGameFilesFound = missing.length === 0;
            }
            if (localGameFilesFound && (!currentConfig || currentConfig.isCdn())) {
                console.log('[GameRes] Found local game files; selecting local resources instead of CDN');
                currentConfig = new GameResConfig("");
                currentConfig.source = GameResSource.Local;
                configRequiresSave = true;
            }
            else if (!localGameFilesFound && !currentConfig) {
                console.log('[GameRes] No game files found in local storage');
            }
        }
        if (currentConfig?.isCdn() && desktopShell) {
            // The desktop app must not get stuck trying the web client's CDN
            // before giving the user a chance to import a local installation.
            console.info('[GameRes] Ignoring persisted CDN selection in Tauri desktop shell.');
            currentConfig = undefined;
            configRequiresSave = false;
        }
        else {
            console.log('[GameRes] Skipping game file check. currentConfig:', currentConfig, 'rfs:', rfs);
        }
        let modRfsDir: RealFileSystemDir | undefined;
        if (rfs) {
            const modDirHandle = await Engine.getModDir();
            if (modDirHandle) {
                modRfsDir = await this.loadMod(rfs, modDirHandle);
            }
            const mapDirHandle = await Engine.getMapDir();
            if (mapDirHandle && rfs && typeof (rfs as any).addDirectoryHandle === 'function') {
                const mapRfsDir = new RealFileSystemDir(mapDirHandle);
                rfs.addDirectory(mapRfsDir);
            }
        }
        if (currentConfig) {
            // Campaign presentation assets are not part of the current boot
            // contract. In particular, do not unpack or repair the retail Bink
            // menu movie while initializing the multiplayer/skirmish engine.
            // The menu remains usable with its static shell artwork.
            const splashBg = await this.loadSplashScreenBackground(rfs?.getRootDirectory(), modRfsDir, currentConfig, servedDirectory);
            if (typeof splashBg === 'string') {
                this.splashScreen.setBackgroundImage(splashBg);
            }
            else if (splashBg) {
                if (createdBlobUrl)
                    URL.revokeObjectURL(createdBlobUrl);
                createdBlobUrl = URL.createObjectURL(splashBg);
                this.splashScreen.setBackgroundImage(createdBlobUrl);
            }
            try {
                this.splashScreen.setLoadingText(this.strings.get("GUI:LoadingEx"));
                cdnResourceLoader = await this.loadResources(rfs, currentConfig, updateSplashScreen);
                resourcesLoadedSuccessfully = true;
            }
            catch (e: any) {
                console.error("Failed to load initial game resources", e);
                console.error("Error details:", {
                    name: e.name,
                    message: e.message,
                    stack: e.stack,
                    cause: e.cause
                });
                this.splashScreen.setLoadingText("");
                this.splashScreen.setBackgroundImage("");
                await onFatalError(e, this.strings);
            }
        }
        const gameResBoxApi = new GameResBoxApi(this.strings, this.rootEl, this.fsAccessLib as any);
        let archiveUrlFallback = this.appConfig.gameResArchiveUrl;
        while (!resourcesLoadedSuccessfully) {
            console.log('[GameRes] Resources not loaded successfully, prompting user for game files');
            this.splashScreen.setLoadingText("");
            this.splashScreen.setBackgroundImage("");
            if (createdBlobUrl) {
                URL.revokeObjectURL(createdBlobUrl);
                createdBlobUrl = undefined;
            }
            console.log('[GameRes] Calling gameResBoxApi.promptForGameRes');
            const canUseCdn = !!this.appConfig.gameresBaseUrl && !this.modName && !desktopShell;
            const userSelection = await gameResBoxApi.promptForGameRes(archiveUrlFallback, canUseCdn);
            console.log('[GameRes] User selection from prompt:', userSelection);
            currentConfig = new GameResConfig(this.appConfig.gameresBaseUrl ?? "");
            configRequiresSave = true;
            let selectedSource: GameResSource;
            if (userSelection) {
                if (isContentImportSource(userSelection)) {
                    selectedSource = GameResSource.Local;
                }
                else if (userSelection instanceof URL) {
                    selectedSource = GameResSource.Archive;
                    archiveUrlFallback = userSelection.toString();
                }
                else {
                    if (userSelection.kind === "file") {
                        selectedSource = GameResSource.Archive;
                    }
                    else if (userSelection.kind === "directory") {
                        selectedSource = GameResSource.Local;
                    }
                    else {
                        const kind = (userSelection as any).kind;
                        console.error("Unexpected FileSystemHandle kind:", kind, userSelection);
                        throw new Error(`Unexpected FileSystemHandle type from prompt: ${kind}`);
                    }
                }
            }
            else {
                selectedSource = canUseCdn ? GameResSource.Cdn : GameResSource.Local;
            }
            currentConfig.source = selectedSource;
            let completedImport = false;
            if (selectedSource !== GameResSource.Cdn) {
                try {
                    if (isContentImportSource(userSelection)) {
                        if (!rfs) {
                            throw new NoStorageError("No storage adapters available for import.");
                        }
                        const rootDir = rfs.getRootDirectory();
                        if (!rootDir)
                            throw new Error("RFS root directory not available for import");
                        try {
                            const staged = await this.stageContentImportSource(userSelection, rootDir, (text) => {
                                updateSplashScreen(text);
                                if (text)
                                    console.info(text);
                            });
                            try {
                                await new GameResImporter(this.appConfig, this.strings, this.sentry, this.profile).import(staged.directory, rootDir, (text, image) => {
                                    updateSplashScreen(text, image);
                                    if (text)
                                        console.info(text);
                                });
                            }
                            finally {
                                await staged.cleanup();
                            }
                        }
                        finally {
                            await userSelection.dispose();
                        }
                    }
                    else {
                        if (!rfs) {
                            if (selectedSource === GameResSource.Local && userSelection && !(userSelection instanceof URL) && userSelection.kind === 'directory') {
                                const handle = userSelection as FileSystemDirectoryHandle;
                                rfs = await Engine.initRfs(handle);
                            }
                            else {
                                throw new NoStorageError("No storage adapters available for import.");
                            }
                        }
                        const rootDir = rfs.getRootDirectory();
                        if (!rootDir)
                            throw new Error("RFS root directory not available for import");
                        await new GameResImporter(this.appConfig, this.strings, this.sentry, this.profile).import(userSelection, rootDir, (text, image) => {
                            updateSplashScreen(text, image);
                            if (text)
                                console.info(text);
                        });
                    }
                    completedImport = true;
                    console.info("Game assets successfully imported.");
                }
                catch (e: any) {
                    console.error("Failed to import game assets", e);
                    console.error("Import error details:", {
                        name: e.name,
                        message: e.message,
                        stack: e.stack,
                        originalError: e.originalError,
                        userSelection: userSelection
                    });
                    const rootDir = rfs?.getRootDirectory();
                    let recoveredOptionalTaunts = false;
                    if (rootDir && isOptionalTauntsNotFoundError(e)) {
                        const missingRequiredFiles = await this.getMissingGameFiles(rootDir);
                        if (missingRequiredFiles.length === 0) {
                            try {
                                await rootDir.getOrCreateDirectory(Engine.rfsSettings.tauntsDir, true);
                            }
                            catch (tauntsRecoveryError) {
                                console.warn("Could not recreate optional Taunts directory after import; continuing without taunts.", tauntsRecoveryError);
                            }
                            console.warn("Optional Taunts directory was not found during import; continuing with core game assets.");
                            recoveredOptionalTaunts = true;
                        }
                    }
                    if (!recoveredOptionalTaunts) {
                        this.splashScreen.setLoadingText("");
                        this.splashScreen.setBackgroundImage("");
                        await onImportError(e, this.strings);
                        continue;
                    }
                }
                finally {
                    this.splashScreen.setLoadingText("");
                }
            }
            try {
                this.splashScreen.setLoadingText(this.strings.get("GUI:LoadingEx"));
                cdnResourceLoader = await this.loadResourcesAfterImport(rfs, currentConfig, updateSplashScreen, completedImport);
                resourcesLoadedSuccessfully = true;
            }
            catch (e: any) {
                console.error("Failed to load game assets after prompt/import", e);
                console.error("Load error details:", {
                    name: e.name,
                    message: e.message,
                    stack: e.stack,
                    cause: e.cause,
                    config: currentConfig
                });
                this.splashScreen.setLoadingText("");
                this.splashScreen.setBackgroundImage("");
                await onFatalError(e, this.strings);
            }
        }
        if (createdBlobUrl)
            URL.revokeObjectURL(createdBlobUrl);
        return { configToPersist: configRequiresSave ? currentConfig : undefined, cdnResLoader: cdnResourceLoader, profileId: this.profile };
    }
    private async loadResourcesAfterImport(rfs: RealFileSystem | undefined, config: GameResConfig,
        onProgress: LoadProgressCallback, completedImport: boolean): Promise<CdnResourceLoader | undefined> {
        const previousProfile = this.profile;
        if (completedImport && !config.isCdn()) {
            const root = rfs?.getRootDirectory();
            if (root) this.profile = await this.detectCompletedImportProfile(root);
        }
        try {
            if (this.profile !== previousProfile) {
                Engine.setActiveEngine(GAME_PROFILES[this.profile].engine);
            }
            return await this.loadResources(rfs, config, onProgress);
        }
        catch (error) {
            // A failed VFS mount can have partially initialized engine
            // resources. This startup path does not restore those resources
            // atomically; it restores the selection used by the next prompt.
            // Application receives no success result and cannot publish the
            // failed selection. The next successful load rebuilds the VFS.
            if (this.profile !== previousProfile) {
                this.profile = previousProfile;
                Engine.setActiveEngine(GAME_PROFILES[previousProfile].engine);
            }
            throw error;
        }
    }
    /** Re-read the actual imported root after all importer cleanup completes.
     * Do not inspect the selected source, nested caches or unrelated mod folders. */
    private async detectCompletedImportProfile(root: RealFileSystemDir): Promise<GameProfileId> {
        if (!this.allowImportedProfileRefresh || this.modName) return this.profile;
        try {
            const files: string[] = [];
            for await (const file of root.getFileHandles()) files.push(file.name);
            const names = new Set(files.map(gamePathKey));
            if (names.has(gamePathKey(CONTENT_IMPORT_IN_PROGRESS_FILE))) return this.profile;
            const detected = detectContentProfile(files);
            if (detected === this.profile) return this.profile;
            // Require every declared base archive at the actual root and reuse
            // the mount readiness predicate for runtime profile-specific files.
            if (!GAME_PROFILES[detected].requiredFiles.every(file => names.has(gamePathKey(file)))) return this.profile;
            // The detector accepts loose profile signatures, but readiness
            // must not treat arbitrary nested downloads/archives as installed
            // root resources. Only actual declared scenario directories can
            // supply nested scenario files; never nested rules or MIX files.
            const descriptor = GAME_PROFILES[detected];
            const scenarioRoots = new Set([
                ...(descriptor.looseMapDirectories ?? []),
                ...(descriptor.campaignRoots ?? []),
            ].map(gamePathKey));
            const readinessFiles = [...files];
            if (scenarioRoots.size) {
                for await (const [name, entry] of root.getNativeHandle().entries()) {
                    if (entry.kind !== "directory" || !scenarioRoots.has(gamePathKey(name))) continue;
                    const scenarioDir = new RealFileSystemDir(entry as FileSystemDirectoryHandle);
                    for await (const path of scenarioDir.getEntriesRecursive(name)) {
                        if (/\.(?:map|mpr|yrm|yro)$/i.test(path)) readinessFiles.push(path);
                    }
                }
            }
            if ((await this.getMissingGameFiles(root, readinessFiles, detected)).length) return this.profile;
            return detected;
        }
        catch (error) {
            // Some storage adapters may be unable to enumerate the root. Keep
            // the user's prior startup selection rather than guessing.
            console.warn("[GameRes] Unable to refresh imported profile:", error);
            return this.profile;
        }
    }
    private async stageContentImportSource(
        source: ContentImportSource,
        rootDir: RealFileSystemDir,
        onProgress: (text: string) => void,
    ): Promise<{ directory: FileSystemDirectoryHandle; cleanup: () => Promise<void> }> {
        if (!source.files.length) {
            throw new Error("The selected game content contains no readable files");
        }
        const cacheDir = await rootDir.getNativeHandle().getDirectoryHandle(Engine.rfsSettings.cacheDir, { create: true });
        const suffix = typeof globalThis.crypto?.randomUUID === "function"
            ? globalThis.crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
        const stagingName = `game-content-import-${suffix}`;
        const stagingDirectory = await cacheDir.getDirectoryHandle(stagingName, { create: true });
        const cleanup = async (): Promise<void> => {
            try {
                await cacheDir.removeEntry(stagingName, { recursive: true });
            }
            catch (error: any) {
                if (error?.name !== "NotFoundError") {
                    throw error;
                }
            }
        };
        try {
            for (const sourceFile of source.files) {
                const normalizedPath = normalizeGamePath(sourceFile.path);
                onProgress(`Importing ${normalizedPath}`);
                const segments = normalizedPath.split("/");
                const fileName = segments.pop()!;
                let targetDirectory = stagingDirectory;
                for (const directoryName of segments) {
                    targetDirectory = await targetDirectory.getDirectoryHandle(directoryName, { create: true });
                }
                const targetFile = await targetDirectory.getFileHandle(fileName, { create: true });
                const writable = await targetFile.createWritable();
                try {
                    const stream = await source.readFile(sourceFile.path);
                    await stream.pipeTo(writable);
                }
                catch (error) {
                    await writable.abort();
                    throw error;
                }
            }
        }
        catch (error) {
            await cleanup();
            throw error;
        }
        return { directory: stagingDirectory, cleanup };
    }
    private async loadMod(rfs: RealFileSystem, modDirHandle: FileSystemDirectoryHandle): Promise<RealFileSystemDir | undefined> {
        let modName = this.modName;
        let specificModDir: RealFileSystemDir | undefined;
        if (modName) {
            const baseModRfsDir = new RealFileSystemDir(modDirHandle);
            if (await baseModRfsDir.containsEntry(modName)) {
                console.info(`Loading mod "${modName}"...`);
                specificModDir = await baseModRfsDir.getDirectory(modName);
                rfs.addDirectory(specificModDir);
                Engine.setActiveMod(modName, this.packageExtensions);
            }
            else {
                console.info(`Mod "${modName}" not found. Ignoring.`);
                this.modName = undefined;
                Engine.setActiveMod(undefined);
            }
        }
        return specificModDir;
    }
    private async lookForGameFiles(rfsDir: RealFileSystemDir): Promise<boolean> {
        const entries = await rfsDir.listEntries();
        console.log('[GameRes.lookForGameFiles] Entries in directory:', entries);
        const missingFiles = await this.getMissingGameFiles(
            rfsDir,
            this.profile === "mental-omega" ? undefined : entries,
        );
        const hasAllFiles = missingFiles.length === 0;
        console.log('[GameRes.lookForGameFiles] Missing required files:', missingFiles, 'Has all files:', hasAllFiles);
        return hasAllFiles;
    }
    private getRequiredGameFiles(): string[] {
        return GAME_PROFILES[this.profile].requiredFiles;
    }
    private async getMissingGameFiles(rfsDir: RealFileSystemDir, knownEntries?: string[], profile = this.profile): Promise<string[]> {
        const entries = knownEntries ?? await rfsDir.listEntries();
        let entriesToCheck = entries;
        if (profile === "mental-omega" && knownEntries === undefined) {
            const recursiveEntries: string[] = [];
            for await (const entry of rfsDir.getEntriesRecursive()) {
                recursiveEntries.push(entry);
            }
            entriesToCheck = recursiveEntries;
        }
        const lowerEntries = new Set(entriesToCheck.map((entry) => entry.toLowerCase()));
        const leafEntries = new Set(entriesToCheck.map((entry) => entry.split(/[\\/]/).pop()!.toLowerCase()));
        const missing = GAME_PROFILES[profile].requiredFiles.filter((fileName) =>
            !lowerEntries.has(fileName.toLowerCase()) && !leafEntries.has(fileName.toLowerCase()));
        if (profile === "mental-omega") {
            const hasMoArchive = [...leafEntries].some((entry) => /^expandmo\d{2}\.mix$/i.test(entry));
            const hasMoLooseContent = [...lowerEntries].some((entry) =>
                /(?:^|\/)mapsmo\//i.test(entry) || /(?:^|\/)missionsmo\//i.test(entry) ||
                entry === "uimd.ini" || entry.endsWith("/uimd.ini") ||
                entry === "uimo.ini" || entry.endsWith("/uimo.ini"));
            // MO 3.3 normally stores rulesmo.ini and artmo.ini inside an
            // expandmo##.mix archive.  They are resolved by VFS hash lookup
            // after the implicit/extra MIX layers are mounted, so requiring
            // them as loose files here rejects valid installations.
            const hasMoLooseRules = leafEntries.has("rulesmo.ini") && leafEntries.has("artmo.ini");
            if (!hasMoArchive && !hasMoLooseRules) {
                if (!leafEntries.has("rulesmo.ini")) missing.push("rulesmo.ini");
                if (!leafEntries.has("artmo.ini")) missing.push("artmo.ini");
            }
            if (!hasMoArchive && !hasMoLooseContent) {
                missing.push("expandmo##.mix or MapsMO/MissionsMO content");
            }
        }
        return missing;
    }
    private async migrateStorageToNative(nativeFsHandle: FileSystemDirectoryHandle, onProgress: LoadProgressCallback): Promise<boolean> {
        const migrationPendingKey = "_storage_migration_pending";
        if (this.localPrefs.getItem(migrationPendingKey)) {
            console.info("Resuming pending native storage migration: clearing native storage first.");
            for await (const key of nativeFsHandle.keys()) {
                await nativeFsHandle.removeEntry(key, { recursive: true });
            }
            this.localPrefs.removeItem(migrationPendingKey);
        }
        else {
            let hasContent = false;
            for await (const _ of nativeFsHandle.keys()) {
                hasContent = true;
                break;
            }
            if (hasContent) {
                console.info("Native storage appears to have content. Migration not attempted.");
                return true;
            }
        }
        if (this.localPrefs.getItem(StorageKey.LastGpuTier) === undefined) {
            console.info("LastGpuTier not set in LocalPrefs. Migration skipped.");
            return true;
        }
        console.info("Attempting to migrate old storage to new native storage...");
        let fallbackFsHandle: FileSystemDirectoryHandle | undefined;
        try {
            fallbackFsHandle = await this.getBrowserFsHandle("fallback");
        }
        catch (e) {
            if (e instanceof NoStorageError) {
                console.info("No existing fallback storage found. Migration skipped.");
                return false;
            }
            throw e;
        }
        if (navigator.storage?.estimate) {
            try {
                const usage = await navigator.storage.estimate();
                if (usage.usage !== undefined && usage.quota !== undefined) {
                    if (usage.usage > (usage.quota - 5 * 1024 * 1024) / 2) {
                        console.info("Migration to native storage skipped due to insufficient space estimate.");
                        return false;
                    }
                }
            }
            catch (estError) {
                console.warn("Could not estimate storage quota, proceeding with migration carefully:", estError);
            }
        }
        const fallbackRfsDir = new RealFileSystemDir(fallbackFsHandle);
        const filesInFallback = await FileSystemUtil.listDir(fallbackRfsDir.getNativeHandle());
        if (filesInFallback.includes(Engine.rfsSettings.cacheDir)) {
            console.info(`Removing old cache directory: ${Engine.rfsSettings.cacheDir}`);
            await fallbackRfsDir.deleteDirectory(Engine.rfsSettings.cacheDir, true);
        }
        this.localPrefs.setItem(migrationPendingKey, "1");
        try {
            await this.migrateDir(fallbackRfsDir, nativeFsHandle, onProgress);
        }
        catch (e) {
            console.error("Error during directory migration, attempting to clear native target:", e);
            for await (const key of nativeFsHandle.keys()) {
                try {
                    await nativeFsHandle.removeEntry(key, { recursive: true });
                }
                catch { }
            }
            throw e;
        }
        finally {
            this.localPrefs.removeItem(migrationPendingKey);
        }
        try {
            console.info("Attempting to delete old IndexedDB database: fileSystem");
            indexedDB.deleteDatabase("fileSystem");
            if (this.fsAccessLib.support.adapter.cache && globalThis.caches) {
                console.info("Attempting to delete old Cache API storage: sandboxed-fs");
                await globalThis.caches.delete("sandboxed-fs");
            }
        }
        catch (cleanupError) {
            console.warn("Error during old storage cleanup:", cleanupError);
        }
        console.info("Storage migration to native completed.");
        return true;
    }
    private async migrateDir(sourceDirHandleWrapper: RealFileSystemDir, targetDirHandle: FileSystemDirectoryHandle, onProgress: LoadProgressCallback): Promise<void> {
        for await (const entry of sourceDirHandleWrapper.getNativeHandle().values()) {
            onProgress(this.strings.get("TS:storage_migrating_file", `${targetDirHandle.name}/${entry.name}`));
            if (entry.kind === 'directory') {
                const targetSubDir = await targetDirHandle.getDirectoryHandle(entry.name, { create: true });
                const sourceSubDirWrapper = new RealFileSystemDir(entry as FileSystemDirectoryHandle);
                await this.migrateDir(sourceSubDirWrapper, targetSubDir, onProgress);
            }
            else if (entry.kind === 'file') {
                const cleanedName = entry.name.replace(/\u200f/g, "");
                const targetFileHandle = await targetDirHandle.getFileHandle(cleanedName, { create: true });
                const writable = await targetFileHandle.createWritable();
                const sourceFile = await (entry as FileSystemFileHandle).getFile();
                await sourceFile.stream().pipeTo(writable);
            }
        }
    }
    private async loadResources(rfs: RealFileSystem | undefined, config: GameResConfig, onProgress: LoadProgressCallback): Promise<CdnResourceLoader | undefined> {
        if (config.source === undefined) {
            throw new Error("GameResConfig source is undefined before initializing game resource source in Engine.");
        }
        Engine.initGameResSource(config.source);
        let cdnLoader: CdnResourceLoader | undefined;
        if (config.isCdn()) {
            const cdnBaseUrl = config.getCdnBaseUrl();
            if (!cdnBaseUrl)
                throw new Error("CDN base URL not available in config");
            const tempResourceLoader = new ResourceLoader(cdnBaseUrl);
            const manifest = await tempResourceLoader.loadJson("manifest.json");
            if (manifest.version !== 2) {
                throw new Error("Unknown manifest version " + manifest.version);
            }
            if (manifest.format !== "mix") {
                throw new Error("Unsupported CDN resource format " + manifest.format);
            }
            const cacheDirHandle = await Engine.getCacheDir();
            if (!cacheDirHandle) {
                console.warn("Cache directory handle not available, CDN resources might not be cached effectively.");
            }
            cdnLoader = new CdnResourceLoader(cdnBaseUrl, manifest, cacheDirHandle, rfs || new RealFileSystem());
        }
        else {
            if (!rfs) {
                throw new NoStorageError("No available storage adapters for local/archive resources.");
            }
        }
        const logger = AppLogger.get("vfs");
        logger.info("Initializing virtual filesystem...");
        const vfs = await Engine.initVfs(rfs, logger, GAME_PROFILES[this.profile]);
        if (!config.isCdn()) {
            const rootDir = rfs?.getRootDirectory();
            if (!rootDir)
                throw new Error("RFS root not available for local game resources");
            // Reuse the VFS inventory that standalone loading will consume.
            // This avoids a second recursive Android directory walk for MO.
            const knownEntries = await vfs.listRfsFiles();
            const missingRequiredFiles = await this.getMissingGameFiles(rootDir, knownEntries);
            if (missingRequiredFiles.length > 0) {
                const error = new Error(
                    `Required ${Engine.getActiveEngine() === EngineType.YurisRevenge ? "Red Alert 2 + Yuri's Revenge" : "Red Alert 2"} ` +
                    `archives are missing: ${missingRequiredFiles.join(", ")}`,
                );
                error.name = "FileNotFoundError";
                (error as any).file = missingRequiredFiles.join(", ");
                throw error;
            }
            if (isNativeShell()) {
                // The shell's seeder already verifies per-file sizes against the
                // bundle manifest and self-heals. Re-reading ra2.mix here just to
                // CRC it doubles a ~280MB allocation at the worst possible moment
                // (boot, before the GC has any pressure signal) — a real
                // contributor to WebContent jetsam kills on phones.
                console.info("Skipping mix CRC check (native shell: seeder verifies sizes).");
            }
            else {
                console.info("Checking integrity of mix files...");
                await this.checkMixesIntegrity(rootDir, rfs);
                console.info("Mixes are valid.");
            }
        }
        await mountStandaloneGameResources(vfs);
        await vfs.loadExtraMixFiles(Engine.getActiveEngine(), GAME_PROFILES[this.profile], {
            deferMapArchives: true,
            deferAfterProfileFiles: true,
        });
        await this.loadEngineResources(vfs);
        await this.loadMixes(config, cdnLoader, vfs, onProgress);
        console.info("[GameRes] Map-list and standalone map archives deferred until first map-list consumer.");
        const uiVariablesStartedAt = Date.now();
        await this.refreshShellCss();
        console.info(`[GameRes] UI resource initialization completed in ${Date.now() - uiVariablesStartedAt} ms.`);
        return cdnLoader;
    }
    /**
     * Check the retail archives that the engine verifies by checksum.
     *
     * The check runs against the archive the file system actually resolves,
     * so a served installation and a mod that replaces the archive are both
     * covered. An archive that the content replaced is not compared against
     * the retail checksum, because the replacement is the content's own
     * archive rather than a damaged copy.
     */
    private async checkMixesIntegrity(rfsDir: RealFileSystemDir, rfs?: RealFileSystem): Promise<void> {
        const mixesToVerify = new Map<string, string[]>([
            ["ra2.mix", ["E7BA3BE", "5DC70844"]],
            ["multi.mix", ["984EFDB6", "3CDB648F"]],
        ]);
        for (const [mixName, expectedCrcs] of mixesToVerify.entries()) {
            let file: File;
            let calculatedCrc: number;
            try {
                // The archive is read through the file system, so a served
                // installation is covered as well as a local one.
                file = rfs
                    ? await rfs.getRawFile(mixName)
                    : await rfsDir.getRawFile(mixName, true);
                calculatedCrc = await archiveCrc32(file);
            }
            catch (e: any) {
                if (e instanceof VfsFileNotFoundError) {
                    throw new GameResFileNotFoundError(mixName);
                }
                if (e instanceof DOMException) {
                    const ioErr = new IOError(`Failed to read file (${e.name}) for CRC check`);
                    (ioErr as any).cause = e;
                    throw ioErr;
                }
                throw e;
            }
            if (!expectedCrcs.includes(calculatedCrc.toString(16).toUpperCase())) {
                // A mod that ships its own archive is not expected to match
                // the retail checksum, so the check is skipped for it rather
                // than failing a legitimate installation.
                if (await this.isReplacedArchive(mixName)) {
                    console.info(`Skipping the retail checksum of "${mixName}": the content supplies its own archive.`);
                    continue;
                }
                throw new ChecksumError(`Checksum mismatch for "${mixName}" (size: ${file.size}). ` +
                    `Checksum "${calculatedCrc.toString(16).toUpperCase()}" doesn't match known values: ${expectedCrcs.join(', ')}`, mixName);
            }
        }
    }

    /**
     * Whether the content supplies its own copy of an archive.
     *
     * A mod that carries an archive of the same name replaces the retail
     * one, so the retail checksum no longer applies.
     */
    private async isReplacedArchive(mixName: string): Promise<boolean> {
        if (this.modName) {
            return true;
        }
        const served = this.servedGameFiles.length > 0;
        return served;
    }
    private async loadEngineResources(vfs: VirtualFileSystem): Promise<void> {
        const resourceLoader = new ResourceLoader(this.appResPath);
        const engineFiles = [
            "rulescd.ini",
            "artcd.ini",
            "mpmodescd.ini",
            "mpfreeforallmd.ini",
            // This is the multiplayer map manifest, not a campaign loader.
            "missions.pkt",
            "nodogengikills.ini",
            "ui.ini",
            "settings.png",
            "info.png",
            "creditscd.txt",
            "menulogo.png",
        ];
        const files = await Promise.all(engineFiles.map(async (filename) => {
            const bytes = await resourceLoader.loadBinary(`${filename}?v=${this.appVersion}`);
            return VirtualFile.fromBytes(bytes, filename);
        }));
        const engineArchive = new MemArchive();
        for (const file of files) {
            engineArchive.addFile(file);
        }
        vfs.addArchive(engineArchive, "engine-resources", {
            layer: ResourceLayer.ExtensionRuntime,
            source: "engine",
            provenance: engineFiles.map((filename) => `${this.appResPath}${filename}`),
        });
    }
    private async loadMixes(config: GameResConfig, cdnLoader: CdnResourceLoader | undefined, vfs: VirtualFileSystem, onProgress: LoadProgressCallback): Promise<void> {
        if (config.isCdn() && cdnLoader) {
            const cdnBaseUrl = config.getCdnBaseUrl();
            if (!cdnBaseUrl)
                throw new Error("CDN Load: Base URL missing.");
            onProgress(this.strings.get("TS:Downloading"), cdnBaseUrl + Engine.rfsSettings.splashImgFileName);
            const coreMixesToLoad: ResourceType[] = [
                ResourceType.Ini,
                ResourceType.Ui,
                ResourceType.Strings,
            ];
            const loadedCoreMixes = await cdnLoader.loadResources(coreMixesToLoad, undefined, (percent) => {
                onProgress(this.strings.get("TS:DownloadingPg", percent));
            });
            onProgress(this.strings.get("GUI:LoadingEx"));
            for (const resType of coreMixesToLoad) {
                const mixFileName = cdnLoader.getResourceFileName(resType);
                const mixData = loadedCoreMixes.pop(resType);
                if (mixData instanceof ArrayBuffer) {
                    const mixFile = new MixFile(new DataStream(mixData));
                    vfs.addArchive(mixFile, mixFileName);
                }
                else {
                    console.error(`Failed to load mix ${mixFileName} from CDN: incorrect data type.`);
                }
            }
        }
        else {
            await vfs.loadImplicitMixFiles(Engine.getActiveEngine(), GAME_PROFILES[this.profile]);
            await vfs.loadNestedMixFiles(Engine.getActiveEngine(), GAME_PROFILES[this.profile], {
                deferAfterProfileFiles: true,
            });
            const cacheDirHandle = await Engine.getCacheDir();
            if (cacheDirHandle) {
                try {
                    await CdnResourceLoader.clearCache(new RealFileSystemDir(cacheDirHandle));
                }
                catch (e) {
                    if (!(e instanceof StorageQuotaError))
                        throw e;
                    console.warn("Could not clear CDN cache due to quota error:", e);
                }
            }
        }
    }
    async refreshShellCss(): Promise<void> {
        const vfs = Engine.vfs;
        if (!vfs)
            throw new Error("VFS not initialized for UI CSS Variables");
        // YR repaints the dialog backdrop: expandmd01.mix ships the Brute art
        // and localmd.mix a Yuri variant, both painted against dialogn.pal.
        // RA2's dialog.pal exists only in local.mix and blows the YR art out
        // into white/brown blotches. (getFileNameVariant is the wrong tool —
        // YR GUI palettes use n/y suffixes and same-name overrides, not "md".)
        const dialogPalette = vfs.fileExists("dialogn.pal") ? "dialogn.pal" : "dialog.pal";
        const imagesToConvert: [
            string,
            string?
        ][] = [
            ["pudlgbgn.shp", dialogPalette],
            // mnbttn.shp has the same split but no n/y palette variant exists;
            // the YR button renders correctly with RA2's mainbttn.pal.
            ["mnbttn.shp", "mainbttn.pal"],
            ["cue_i.pcx"],
            ["cce_i.pcx"],
            ["cce_il.pcx"],
            ["cce_ir.pcx"],
        ];
        const cssVarMap: {
            [cssVar: string]: string;
        } = {
            "--res-menu-logo": "menulogo.png",
            "--res-icons-24": "icons24.pcx",
            "--res-dlg-bgn": "pudlgbgn.shp",
            "--res-mnbttn": "mnbttn.shp",
            "--res-cue-i": "cue_i.pcx",
            "--res-cce-i": "cce_i.pcx",
            "--res-cce-il": "cce_il.pcx",
            "--res-cce-ir": "cce_ir.pcx",
        };
        const dependencies = [...imagesToConvert.flatMap(([image, pal]) => pal ? [image, pal] : [image]),
            "menulogo.png", ...shellIconFiles];
        await refreshShellCssAssets(this.rootEl, vfs, dependencies, cssVarMap, async () => {
            const convertedImageBlobs = await this.convertImagesToPng(vfs, imagesToConvert);
            try {
                const menuLogoFile = vfs.openFile("menulogo.png");
                convertedImageBlobs.set("menulogo.png", menuLogoFile.asFile("image/png"));
            }
            catch (e) {
                console.warn('Failed to load menulogo.png from VFS for CSS variables', e);
            }
            try {
                const iconSpriteBlob = await this.generateIconSprite(vfs);
                if (iconSpriteBlob) {
                    convertedImageBlobs.set("icons24.pcx", iconSpriteBlob);
                }
                else {
                    console.warn('Icon sprite generation failed or returned null, not adding to CSS variables.');
                }
            }
            catch (e) {
                console.warn('Failed to generate icon sprite for CSS variables', e);
            }
            return convertedImageBlobs;
        });
    }
    private async loadSplashScreenBackground(rfsDir: RealFileSystemDir | undefined, modDir: RealFileSystemDir | undefined, config: GameResConfig, servedDirectory?: HttpDirectory): Promise<string | Blob | undefined> {
        const splashFileName = Engine.rfsSettings.splashImgFileName;
        if (config.isCdn()) {
            const cdnBaseUrl = config.getCdnBaseUrl();
            return cdnBaseUrl ? cdnBaseUrl + splashFileName : undefined;
        }
        let splashFile: File | undefined;
        if (modDir) {
            try {
                splashFile = await modDir.getRawFile(splashFileName, false, "image/png");
            }
            catch (e) {
                if (!(e instanceof VfsFileNotFoundError))
                    console.warn("Failed to load splash from mod dir", e);
            }
        }
        if (!splashFile && rfsDir) {
            try {
                splashFile = await rfsDir.getRawFile(splashFileName, false, "image/png");
            }
            catch (e) {
                if (!(e instanceof VfsFileNotFoundError))
                    console.warn("Failed to load splash from main game dir", e);
            }
        }
        // Only the active base installation's root splash is eligible. A leaf
        // search could surface an unselected mod's art in a nested directory.
        if (!splashFile && servedDirectory) {
            const key = gamePathKey(splashFileName);
            const exact = servedDirectory.getEntryPaths().filter(path => {
                const normalized = typeof path === "string" && tryNormalizeGamePath(path);
                return normalized && gamePathKey(normalized) === key;
            });
            if (exact.length === 1) {
                try {
                    splashFile = await servedDirectory.getRawFile(exact[0]);
                }
                catch (error) {
                    // A missing optional image must not prevent game startup.
                    console.warn("Failed to load splash from the served game directory", error);
                }
            }
        }
        return splashFile;
    }
    private async getBrowserFsHandle(preference: "native" | "fallback"): Promise<FileSystemDirectoryHandle> {
        const adaptersToTry: {
            name: string;
            module?: any;
        }[] = [];
        if (preference === "native" && this.fsAccessLib.support.adapter.native) {
            adaptersToTry.push({ name: "native", module: undefined });
        }
        if (preference === "fallback" || adaptersToTry.length === 0) {
            if (this.fsAccessLib.support.adapter.indexeddb) {
                adaptersToTry.push({ name: "indexeddb", module: this.fsAccessLib.adapters.indexeddb });
            }
            if (this.fsAccessLib.support.adapter.cache) {
                adaptersToTry.push({ name: "cache", module: this.fsAccessLib.adapters.cache });
            }
        }
        for (const adapterInfo of adaptersToTry) {
            try {
                console.info(`Loading storage adapter "${adapterInfo.name}"...`);
                const fsHandle = await this.fsAccessLib.getOriginPrivateDirectory(adapterInfo.module);
                try {
                    const testFile = await fsHandle.getFileHandle("_browsercheck.tmp", { create: true });
                    if (typeof testFile.createWritable !== 'function') {
                        throw new Error("createWritable is not supported on this file handle.");
                    }
                    const actualFile = await testFile.getFile();
                    if (actualFile.name !== testFile.name) {
                        console.warn("Browser check: FileHandle.name and File.name mismatch. Polyfill might be needed.");
                    }
                }
                catch (checkError: any) {
                    if (checkError.name === "QuotaExceededError") {
                        console.error(`Storage adapter "${adapterInfo.name}" failed browser check due to QuotaExceededError.`);
                        throw checkError;
                    }
                    else if (adapterInfo.name === "indexeddb" && checkError.name === "NotFoundError") {
                        console.warn("IndexedDB NotFoundError during browser check, attempting reset...");
                        await new Promise<void>(resolve => {
                            indexedDB.deleteDatabase("fileSystem");
                            this.localPrefs.removeItem(StorageKey.GameRes);
                            console.warn("Reloading page to attempt IndexedDB recovery...");
                            location.reload();
                        });
                    }
                    console.warn(`Browser check for adapter "${adapterInfo.name}" encountered an issue:`, checkError);
                }
                finally {
                    try {
                        await fsHandle.removeEntry("_browsercheck.tmp");
                    }
                    catch {
                    }
                }
                console.info(`Storage adapter "${adapterInfo.name}" loaded successfully.`);
                return fsHandle;
            }
            catch (e: any) {
                console.warn(`Couldn't load FS adapter "${adapterInfo.name}"`, e);
            }
        }
        throw new NoStorageError("No available/functional FS adapters found.");
    }
    private async convertImagesToPng(vfs: VirtualFileSystem, imageDefs: [
        string,
        string?
    ][]): Promise<Map<string, Blob>> {
        const results = new Map<string, Blob>();
        for (const [fileName, paletteName] of imageDefs) {
            let imageBlob: Blob | undefined;
            try {
                if (fileName.endsWith(".shp")) {
                    const shpFile = vfs.openFile(fileName);
                    const shpFileInstance = new ShpFile(shpFile.freshReader());
                    if (!paletteName) {
                        throw new Error(`No palette specified for SHP image "${fileName}"`);
                    }
                    const palFile = vfs.openFile(paletteName);
                    const paletteInstance = new Palette(palFile.freshReader());
                    imageBlob = await ImageUtils.convertShpToPng(shpFileInstance, paletteInstance);
                }
                else if (fileName.endsWith(".pcx")) {
                    const pcxFile = vfs.openFile(fileName);
                    const pcxFileInstance = new PcxFile(pcxFile);
                    imageBlob = await pcxFileInstance.toPngBlob();
                }
                else {
                    console.warn(`Unknown image type for conversion: "${fileName}"`);
                    continue;
                }
                if (imageBlob) {
                    results.set(fileName, imageBlob);
                }
            }
            catch (e) {
                console.error(`Failed to convert image "${fileName}":`, e);
            }
        }
        return results;
    }
    private async generateIconSprite(vfs: VirtualFileSystem): Promise<Blob | null> {
        // CSS addresses these cells by fixed offset. A missing bitmap stays
        // transparent; removing that slot would relabel every icon to its right.
        const iconSize = 24;
        const finalBitmap = new RgbaBitmap(iconSize * shellIconFiles.length, iconSize);
        let drewIcon = false;
        for (const [index, filename] of shellIconFiles.entries()) {
            if (!vfs.fileExists(filename)) continue;
            try {
                const pcx = new PcxFile(vfs.openFile(filename));
                if (pcx.width && pcx.height && pcx.data) {
                    finalBitmap.drawRgbaImage(new RgbaBitmap(pcx.width, pcx.height, pcx.data),
                        iconSize * index, 0, iconSize, iconSize);
                    drewIcon = true;
                }
            } catch (error) {
                console.warn(`Unable to decode shell icon "${filename}"`, error);
            }
        }
        if (!drewIcon) return null;
        const canvas = CanvasUtils.canvasFromRgbaImageData(finalBitmap.data, finalBitmap.width, finalBitmap.height);
        return await CanvasUtils.canvasToBlob(canvas, "image/png");
    }
}
