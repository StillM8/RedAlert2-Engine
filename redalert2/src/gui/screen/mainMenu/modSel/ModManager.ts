import { IniFile } from "@/data/IniFile";
import { RouteHelper } from "@/RouteHelper";
import { Mod } from "@/gui/screen/mainMenu/modSel/Mod";
import { ModMeta } from "@/gui/screen/mainMenu/modSel/ModMeta";
import { INSTALLED_CONTENT_METADATA_FILE, isContentImportTransactionName, type InstalledContentMetadata } from "@/content/ContentIdentity";
import { persistContentSelection, parseContentSelectionId } from "@/content/ContentRegistry";
import { scanModDirectory, unavailableModScan, type ModCompatibilityScan, type ModScanDirectory } from "./ModCompatibilityInventory";
export type { ModCompatibilityScan } from "./ModCompatibilityInventory";
interface Directory extends ModScanDirectory {
    getEntries(): AsyncIterable<string>;
    containsEntry(name: string): Promise<boolean>;
    getDirectory(name: string, create: boolean): Promise<Directory>;
    getRawFile(name: string): Promise<RawFile>;
    deleteDirectory(name: string, recursive: boolean): Promise<void>;
}
type DirectoryResolver = () => Promise<Directory | undefined>;
interface RawFile {
    text(): Promise<string>;
}
interface AppResourceLoader {
    loadText(fileName: string): Promise<string>;
}
interface Location {
    href: string;
}

export class ModManager {
    public static readonly remoteListFileName = "mods.ini";
    public static readonly modMetaFileName = "modcd.ini";
    public static readonly generatedContentMetaFileName = INSTALLED_CONTENT_METADATA_FILE;
    public static readonly modIdRegex = /^[a-z0-9-_]+$/i;
    private location: Location;
    private modDir?: Directory;
    private appResourceLoader: AppResourceLoader;
    private modDirResolver?: DirectoryResolver;
    constructor(location: Location, modDir: Directory | undefined, appResourceLoader: AppResourceLoader, modDirResolver?: DirectoryResolver) {
        this.location = location;
        this.modDir = modDir;
        this.appResourceLoader = appResourceLoader;
        this.modDirResolver = modDirResolver;
    }
    async ensureModDir(): Promise<Directory | undefined> {
        if (!this.modDir && this.modDirResolver) {
            this.modDir = await this.modDirResolver();
        }
        return this.modDir;
    }
    getModDir(): Directory | undefined {
        return this.modDir;
    }
    async buildModList(localMods: ModMeta[], remoteMods?: ModMeta[]): Promise<Mod[]> {
        const mods: Mod[] = [];
        const remoteModsCopy = [...(remoteMods ?? [])];
        for (const localMod of localMods) {
            const remoteIndex = remoteModsCopy.findIndex((remote) => remote.id === localMod.id);
            const remoteMod = remoteIndex !== -1 ? remoteModsCopy.splice(remoteIndex, 1)[0] : undefined;
            mods.push(new Mod(localMod, remoteMod));
        }
        for (const remoteMod of remoteModsCopy) {
            mods.push(new Mod(undefined, remoteMod));
        }
        return mods;
    }
    async listRemote(): Promise<ModMeta[]> {
        const iniText = await this.appResourceLoader.loadText(ModManager.remoteListFileName);
        const iniFile = new IniFile(iniText);
        const generalSection = iniFile.getSection("General");
        if (!generalSection) {
            throw new Error(ModManager.remoteListFileName + " is missing the [General] section");
        }
        const mods: ModMeta[] = [];
        for (const modIdValue of generalSection.entries.values()) {
            const modIds = Array.isArray(modIdValue) ? modIdValue : [modIdValue];
            for (const modId of modIds) {
                const modSection = iniFile.getSection(modId);
                if (modSection) {
                    const modMeta = new ModMeta().fromIniSection(modSection);
                    mods.push(modMeta);
                }
                else {
                    console.warn(`Mod "${modId}" has no INI section`);
                }
            }
        }
        return mods;
    }
    async listLocal(): Promise<ModMeta[]> {
        const mods: ModMeta[] = [];
        if (this.modDir) {
            for await (const modId of this.modDir.getEntries()) {
                if (isContentImportTransactionName(modId)) continue;
                const modMeta = await this.loadModMeta(modId);
                mods.push(modMeta);
            }
        }
        mods.sort((a, b) => a.name!.localeCompare(b.name!));
        return mods;
    }
    async loadModMeta(modId: string): Promise<ModMeta> {
        const modMeta = new ModMeta();
        modMeta.id = modId;
        modMeta.name = modId;
        try {
            const modDirectory = await this.modDir?.getDirectory(modId, true);
            if (!modDirectory) {
                return modMeta;
            }
            const metaFile = (await modDirectory.containsEntry(ModManager.modMetaFileName))
                ? await modDirectory.getRawFile(ModManager.modMetaFileName)
                : undefined;
            if (metaFile) {
                try {
                    modMeta.fromIniFile(new IniFile(await metaFile.text()));
                }
                catch (error) {
                    console.warn(`Couldn't parse meta file in mod folder "${modId}"`);
                    modMeta.name = modId;
                }
                modMeta.id = modId;
            }
            else if (await modDirectory.containsEntry(ModManager.generatedContentMetaFileName)) {
                try {
                    const generated = JSON.parse(
                        await (await modDirectory.getRawFile(ModManager.generatedContentMetaFileName)).text(),
                    ) as Partial<InstalledContentMetadata>;
                    if (typeof generated.name === "string" && generated.name.trim()) {
                        modMeta.name = generated.name.trim();
                    }
                    if (typeof generated.version === "string" && generated.version.trim()) {
                        modMeta.version = generated.version.trim();
                    }
                    // Only ContentRegistry validates completion metadata and
                    // assigns the runtime/base/support status. Here we read
                    // display identity, never trust a stale runtime cast.
                }
                catch (error) {
                    console.warn(`Couldn't parse generated content metadata in mod folder "${modId}"`, error);
                }
            }
        }
        catch (error) {
            console.warn(error);
        }
        return modMeta;
    }
    async deleteModFiles(modId: string): Promise<void> {
        if (await this.modDir?.containsEntry(modId)) {
            await this.modDir!.deleteDirectory(modId, true);
        }
    }

    /** Inspect the installed package without mounting archives or running binaries. */
    async scanModCompatibility(modId: string, signal?: AbortSignal): Promise<ModCompatibilityScan> {
        if (signal?.aborted || !ModManager.modIdRegex.test(modId)) return unavailableModScan();
        try {
            const modDirectory = await this.modDir?.getDirectory(modId, false);
            return modDirectory ? await scanModDirectory(modDirectory, signal) : unavailableModScan();
        }
        catch {
            return unavailableModScan();
        }
    }

    loadMod(modId?: string): void {
        this.loadContent(modId ? `mod:${modId}` : undefined);
    }
    loadContent(contentId?: string): void {
        const url = new URL(this.location.href);
        const selectionId = parseContentSelectionId(contentId);
        if (selectionId) {
            persistContentSelection(selectionId);
            url.searchParams.set(RouteHelper.contentQueryStringName, selectionId);
        }
        else {
            persistContentSelection(undefined);
            url.searchParams.delete(RouteHelper.contentQueryStringName);
            url.searchParams.delete(RouteHelper.modQueryStringName);
        }
        url.searchParams.delete(RouteHelper.modQueryStringName);
        this.location.href = url.href;
    }
}
