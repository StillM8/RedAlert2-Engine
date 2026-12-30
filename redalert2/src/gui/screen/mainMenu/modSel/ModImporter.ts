import { sleep } from "@/util/time";
import { IOError } from "@/data/vfs/IOError";
import { ArchiveExtractionError } from "@/engine/gameRes/importError/ArchiveExtractionError";
import { InvalidArchiveError } from "@/engine/gameRes/importError/InvalidArchiveError";
import { ModManager } from "@/gui/screen/mainMenu/modSel/ModManager";
import { ModMeta } from "@/gui/screen/mainMenu/modSel/ModMeta";
import { BadModArchiveError } from "@/gui/screen/mainMenu/modSel/BadModArchiveError";
import { IniFile } from "@/data/IniFile";
import { DuplicateModError } from "@/gui/screen/mainMenu/modSel/DuplicateModError";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import type { ArchiveSource } from "@/data/ArchiveSource";
import { gamePathKey, gamePathLeaf, normalizeGamePath } from "@/engine/GamePath";
import { isLooseVisualResource } from "@/engine/LooseVisualResources";
import sevenZipFactory from "7z-wasm";
import { stripCommonArchiveRoot } from "@/content/ArchiveLayout";
import { detectContentProfile } from "@/engine/GameProfile";
import { readPackageProfileDeclaration, resolvePackageProfile, type PackageProfileDeclaration } from "@/content/PackageProfile";
import { CONTENT_IMPORT_IN_PROGRESS_FILE, INSTALLED_CONTENT_METADATA_FILE, createInstalledContentMetadata } from "@/content/ContentIdentity";
interface MessageBoxApi {
    alert(message: string, buttonText: string): Promise<void>;
    confirm(message: string, confirmText: string, cancelText: string): Promise<boolean>;
}
interface Storage {
    estimate?(): Promise<{
        quota?: number;
        usage?: number;
    }>;
}
interface Directory {
    listEntries(): Promise<string[]>;
    containsEntry(name: string): Promise<boolean>;
    getOrCreateDirectory(name: string): Promise<Directory>;
    getFileHandles(): AsyncIterable<{
        name: string;
    }>;
    deleteFile(name: string): Promise<void>;
    writeFile(file: VirtualFile): Promise<void>;
    deleteDirectory(name: string, recursive: boolean): Promise<void>;
    name: string;
}
interface EmscriptenFS {
    chdir(path: string): void;
    open(filename: string, flags: string): number;
    read(fd: number, buffer: Uint8Array, offset: number, length: number, position: number): number;
    write(fd: number, buffer: Uint8Array, offset: number, length: number, position: number, canOwn: boolean): void;
    close(fd: number): void;
    unlink(filename: string): void;
    lookupPath(path: string): {
        node: any;
    };
    cwd(): string;
    stat(filename: string): {
        size: number;
    };
}
interface SevenZipModule {
    FS: EmscriptenFS;
    callMain(args: string[]): void;
}
export class ModImporter {
    private static readonly modFileExtensions = ["mix", "big", "csf", "ini", "art", "rules"];
    private strings: any;
    private messageBoxApi: MessageBoxApi;
    private storage: Storage;
    constructor(strings: any, messageBoxApi: MessageBoxApi, storage: Storage, private readonly wasmBinary?: ArrayBuffer) {
        this.strings = strings;
        this.messageBoxApi = messageBoxApi;
        this.storage = storage;
    }
    async import(file: ArchiveSource, modDirectory: Directory, overwrite: boolean, onProgress: (message: string) => void): Promise<ModMeta | undefined> {
        try {
            return await this.importArchive(file, modDirectory, overwrite, onProgress);
        }
        finally {
            await file.dispose?.();
        }
    }
    private async importArchive(file: ArchiveSource, modDirectory: Directory, overwrite: boolean, onProgress: (message: string) => void): Promise<ModMeta | undefined> {
        const strings = this.strings;
        let exitCode: number | undefined;
        let exitError: any;
        let sevenZipModule: SevenZipModule;
        try {
            // The desktop build historically supplied SystemJS globally, but
            // the Android WebView is a Vite module build. Keep 7-Zip in the
            // module graph so a locked/background WebView does not need to
            // fetch a late importer chunk.
            sevenZipModule = await (sevenZipFactory as any)({
                ...(this.wasmBinary ? { wasmBinary: this.wasmBinary } : {}),
                locateFile: (path: string) => path === "7zz.wasm" ? "/7zz.wasm" : path,
                quit: (code: number, error: any) => {
                    exitCode = code;
                    exitError = error;
                },
            });
        }
        catch (error) {
            if (error instanceof WebAssembly.RuntimeError) {
                throw new IOError("Couldn't load 7z-wasm", error);
            }
            throw error;
        }
        onProgress(strings.get("ts:import_loading_archive"));
        sevenZipModule.FS.chdir("/tmp");
        const fileName = gamePathLeaf(file.name);
        try {
            const fileDescriptor = sevenZipModule.FS.open(fileName, "w+");
            const reader = file.stream().getReader();
            let offset = 0;
            try {
                while (true) {
                    const chunk = await reader.read();
                    if (chunk.done) break;
                    if (!chunk.value?.byteLength) continue;
                    sevenZipModule.FS.write(fileDescriptor, chunk.value, 0, chunk.value.byteLength, offset, false);
                    offset += chunk.value.byteLength;
                }
            }
            finally {
                reader.releaseLock();
                sevenZipModule.FS.close(fileDescriptor);
            }
        }
        catch (error) {
            if (error instanceof DOMException) {
                throw new IOError(`File "${fileName}" could not be read (${error.name})`, error);
            }
            throw error;
        }
        onProgress(strings.get("ts:import_extracting_archive"));
        await sleep(100);
        // `x` preserves archive directories. The old `-x!*/` switch and the
        // root-only Emscripten listing silently flattened/ignored mod trees.
        sevenZipModule.callMain(["x", "-ssc-", fileName]);
        if (exitCode) {
            if (exitCode !== 1) {
                throw new InvalidArchiveError("7-Zip exited with code " + exitCode, { cause: exitError });
            }
            if (exitError?.message?.match(/out of memory|allocation/i)) {
                throw new RangeError("Out of memory", { cause: exitError });
            }
            throw new ArchiveExtractionError("Archive extraction failed with code " + exitCode, {
                cause: exitError,
            });
        }
        sevenZipModule.FS.unlink(fileName);
        const { files: extractedFiles, directories } = this.listExtractedFiles(sevenZipModule.FS);
        // Read the original archive path, but install and discover the mod at the game path.
        const targetPaths = stripCommonArchiveRoot(extractedFiles, directories);
        const sourcesByTarget = new Map<string, string>();
        for (let i = 0; i < extractedFiles.length; i++) {
            const key = gamePathKey(targetPaths[i]);
            if (key === INSTALLED_CONTENT_METADATA_FILE || key === CONTENT_IMPORT_IN_PROGRESS_FILE) {
                throw new BadModArchiveError("Archive contains a reserved content-library file");
            }
            if (sourcesByTarget.has(key)) throw new BadModArchiveError("Duplicate game path in mod archive");
            sourcesByTarget.set(key, extractedFiles[i]);
        }
        const modMeta = new ModMeta();
        const cleanup = () => {
            for (const filename of extractedFiles) {
                try {
                    sevenZipModule.FS.unlink(filename);
                }
                catch {
                    // Cleanup is best-effort; the module is discarded after
                    // this import and the next import gets a fresh instance.
                }
            }
        };
        let totalSize = 0;
        for (const filename of extractedFiles) {
            totalSize += sevenZipModule.FS.stat(filename).size;
        }
        if (this.storage?.estimate) {
            let estimate: { quota?: number; usage?: number } | undefined;
            try {
                estimate = await this.storage.estimate();
            }
            catch (error) {
                console.warn("Couldn't get storage estimate", [error]);
            }
            const quota = estimate?.quota;
            const usage = estimate?.usage;
            if (typeof quota === "number" && Number.isFinite(quota) && quota >= 0 &&
                typeof usage === "number" && Number.isFinite(usage) && usage >= 0) {
                const available = quota - usage;
                if (available < totalSize + 1024 * 1024) {
                    // An alert failure is not a missing estimate and must
                    // never turn this known refusal into an installation.
                    try {
                        await this.messageBoxApi.alert(strings.get("GUI:InstallModStorageFull", available / 1024 / 1024, totalSize / 1024 / 1024), strings.get("GUI:OK"));
                    }
                    finally {
                        cleanup();
                    }
                    return undefined;
                }
            }
        }
        try {
            const existingEntries = await modDirectory.listEntries();
            let modId: string;
            let profileDeclaration: PackageProfileDeclaration = {};
            const metaPath = sourcesByTarget.get(gamePathKey(ModManager.modMetaFileName));
            if (metaPath) {
                const metaFile = this.readFileFromEmFs(sevenZipModule.FS, metaPath);
                try {
                    const ini = new IniFile(metaFile.readAsString("utf-8"));
                    modMeta.fromIniFile(ini);
                    profileDeclaration = readPackageProfileDeclaration(ini.getSection("General"));
                }
                catch (error) {
                    throw new BadModArchiveError("Mod meta file is invalid");
                }
                modId = modMeta.id!;
                if (!overwrite && existingEntries.find((entry) => entry.toLowerCase() === modId.toLowerCase())) {
                    throw new DuplicateModError(`A mod with the id "${modMeta.id}" already exists`);
                }
            }
            else {
                if (!extractedFiles.some((filename) =>
                    ModImporter.modFileExtensions.includes(gamePathLeaf(filename).toLowerCase().split(".").pop()!) ||
                    isLooseVisualResource(gamePathLeaf(filename)))) {
                    throw new BadModArchiveError("Archive doesn't contain a valid mod");
                }
                if (!(await this.messageBoxApi.confirm(this.strings.get("GUI:ImportModUnsupportedWarn"), this.strings.get("GUI:Continue"), this.strings.get("GUI:Cancel")))) {
                    cleanup();
                    return undefined;
                }
                modId = await this.promptFolderName(existingEntries);
                if (!modId) {
                    cleanup();
                    return undefined;
                }
                modMeta.id = modId;
                modMeta.name = modId;
            }
            // Validate the package's explicit descriptor before touching an old
            // installation or copying any payload into its target directory.
            const profile = resolvePackageProfile(profileDeclaration, detectContentProfile(targetPaths));
            if (await modDirectory.containsEntry(modId)) {
                await modDirectory.deleteDirectory(modId, true);
            }
            const targetDirectory = await modDirectory.getOrCreateDirectory(modId);
            for (let i = 0; i < extractedFiles.length; i++) {
                const filename = extractedFiles[i];
                const destination = gamePathKey(targetPaths[i]) === gamePathKey(ModManager.modMetaFileName)
                    ? ModManager.modMetaFileName : targetPaths[i];
                onProgress(strings.get("ts:import_importing", destination));
                try {
                    const normalizedFilename = normalizeGamePath(filename);
                    const virtualFile = this.readFileFromEmFs(sevenZipModule.FS, normalizedFilename, destination);
                    await targetDirectory.writeFile(virtualFile);
                }
                catch (error) {
                    await modDirectory.deleteDirectory(targetDirectory.name, true);
                    throw error;
                }
                finally {
                    try {
                        sevenZipModule.FS.unlink(filename);
                    }
                    catch {
                        // The import target may already have failed and
                        // cleanup is best-effort for the temporary WASM FS.
                    }
                }
            }
            // The library only treats an installation as complete once this record
            // exists. Without it, a newly imported mod disappeared on cold start
            // or selected the wrong base game. Write last, never trust an archive's
            // own completion marker, and use the same profile detector as shell imports.
            modMeta.runtimeProfile = profile.runtimeProfile;
            modMeta.baseProfile = profile.baseProfile;
            modMeta.extensions = profile.extensions;
            const metadata = createInstalledContentMetadata({
                id: modId, name: modMeta.name, version: modMeta.version, sourceName: fileName,
                sourceKind: "archives", baseProfile: modMeta.baseProfile,
                runtimeProfile: profile.runtimeProfile, extensions: modMeta.extensions,
            });
            try {
                await targetDirectory.writeFile(VirtualFile.fromBytes(
                    new TextEncoder().encode(JSON.stringify(metadata, null, 2)), INSTALLED_CONTENT_METADATA_FILE,
                ));
            }
            catch (error) {
                await modDirectory.deleteDirectory(targetDirectory.name, true);
                throw error;
            }
            return modMeta;
        }
        catch (error) {
            cleanup();
            throw error;
        }
    }
    private listExtractedFiles(fs: EmscriptenFS): { files: string[]; directories: string[] } {
        const directories: string[] = [];
        const files: string[] = [];
        const root = fs.lookupPath(fs.cwd()).node;
        const visit = (node: any, prefix: string) => {
            for (const [name, child] of Object.entries<any>(node.contents ?? {})) {
                const path = prefix ? `${prefix}/${name}` : name;
                const childContents = child?.contents;
                const isDirectory = childContents && typeof childContents === "object" && !ArrayBuffer.isView(childContents);
                if (isDirectory) {
                    directories.push(path);
                    visit(child, path);
                }
                else {
                    files.push(path);
                }
            }
        };
        visit(root, "");
        return { files: files.sort((a, b) => a.localeCompare(b)), directories };
    }
    private readFileFromEmFs(fs: EmscriptenFS, filename: string, destination = filename): VirtualFile {
        const stat = fs.stat(filename);
        const fd = fs.open(filename, "r");
        try {
            const buffer = new Uint8Array(stat.size);
            let offset = 0;
            while (offset < buffer.length) {
                const bytesRead = fs.read(fd, buffer, offset, buffer.length - offset, offset);
                if (bytesRead <= 0) {
                    throw new IOError(`Couldn't read extracted file "${filename}"`);
                }
                offset += bytesRead;
            }
            return VirtualFile.fromBytes(buffer, destination);
        }
        finally {
            fs.close(fd);
        }
    }
    private async promptFolderName(existingEntries: string[]): Promise<string | undefined> {
        const baseName = "imported-mod";
        let counter = 1;
        let proposedName = baseName;
        const ids = new Set(existingEntries.map((entry) => gamePathKey(entry)));
        while (ids.has(gamePathKey(proposedName))) {
            proposedName = `${baseName}-${counter}`;
            counter++;
        }
        return proposedName;
    }
}
