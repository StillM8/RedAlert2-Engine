import React from "react";
import { jsx } from "@/gui/jsx/jsx";
import { HtmlView } from "@/gui/jsx/HtmlView";
import { ScreenType } from "@/gui/screen/ScreenType";
import { ScreenType as MainMenuScreenType } from "@/gui/screen/mainMenu/ScreenType";
import { CompositeDisposable } from "@/util/disposable/CompositeDisposable";
import { StorageQuotaError } from "@/data/vfs/StorageQuotaError";
import { MainMenuScreen } from "@/gui/screen/mainMenu/MainMenuScreen";
import { IOError } from "@/data/vfs/IOError";
import { FileNotFoundError } from "@/data/vfs/FileNotFoundError";
import { ModSel } from "@/gui/screen/mainMenu/modSel/ModSel";
import { Engine } from "@/engine/Engine";
import { FileSystemUtil } from "@/engine/gameRes/FileSystemUtil";
import { ModImporter } from "@/gui/screen/mainMenu/modSel/ModImporter";
import { InvalidArchiveError } from "@/engine/gameRes/importError/InvalidArchiveError";
import { ArchiveExtractionError } from "@/engine/gameRes/importError/ArchiveExtractionError";
import { BadModArchiveError } from "@/gui/screen/mainMenu/modSel/BadModArchiveError";
import { DuplicateModError } from "@/gui/screen/mainMenu/modSel/DuplicateModError";
import { Mod } from "@/gui/screen/mainMenu/modSel/Mod";
import { ModMeta } from "@/gui/screen/mainMenu/modSel/ModMeta";
import { ModStatus } from "@/gui/screen/mainMenu/modSel/ModStatus";
import { CancellationTokenSource, OperationCanceledError } from "@puzzl/core/lib/async/cancellation";
import { ModDownloadPrompt } from "@/gui/screen/mainMenu/modSel/ModDownloadPrompt";
import type { ArchiveSource } from "@/data/ArchiveSource";
import { canImportModFromShell, downloadModFromShell, getNativeModImportKinds, importModFromShell, NativeModImportError } from "@/shell/nativeShell";
import { ContentRegistry, type ContentLibraryItem } from "@/content/ContentRegistry";
import { EngineType } from "@/engine/EngineType";
import { unavailableModScan, type ModCompatibilityScan } from "./ModCompatibilityInventory";
import { PackageProfileError } from "@/content/PackageProfile";
import { packageProfileIssueText } from "./ModProfileDiagnostics";
interface ModManager {
    listLocal(): Promise<any[]>;
    listRemote(): Promise<any[]>;
    buildModList(local: any[], remote?: any[]): Promise<Mod[]>;
    ensureModDir?(): Promise<any>;
    deleteModFiles(modId: string): Promise<void>;
    loadMod(modId?: string): void;
    loadContent(contentId?: string): void;
    getModDir(): any;
    scanModCompatibility(modId: string, signal?: AbortSignal): Promise<ModCompatibilityScan>;
}
interface RootController {
    goToScreen(screenType: any): void;
}
interface ErrorHandler {
    handle(error: any, message: string, onClose: () => void): void;
}
interface MessageBoxApi {
    show(message: React.ReactElement | string, buttonText?: string, onClose?: () => void): void;
    confirm(message: React.ReactElement | string, confirmText: string, cancelText: string): Promise<boolean>;
    alert(message: string, buttonText: string): Promise<void>;
    destroy(): void;
    updateText(text: string): void;
}
interface ModResourceLoader {
    loadResources(resources: any[], cancellationToken: any, onProgress?: (progress: number) => void): Promise<any>;
    getResourceFileName(resource: any): string;
}
interface FsAccessLib {
    showOpenFilePicker(options: any): Promise<any>;
}
interface Sentry {
    captureException(error: Error): void;
}
export class ModSelScreen extends MainMenuScreen {
    private rootController: RootController;
    private strings: any;
    private jsxRenderer: any;
    private errorHandler: ErrorHandler;
    private messageBoxApi: MessageBoxApi;
    private modManager: ModManager;
    private activeModId: string;
    private modSdkUrl?: string;
    private modResourceLoader: ModResourceLoader;
    private fsAccessLib: FsAccessLib;
    private sentry: Sentry;
    private disposables: CompositeDisposable;
    private availableMods: Mod[] = [];
    private activeMod?: Mod;
    private selectedMod?: Mod;
    private compatibilityScan?: ModCompatibilityScan;
    private scanGeneration = 0;
    private scanAbort?: AbortController;
    private contentRegistry: ContentRegistry;
    private form?: any;
    constructor(rootController: RootController, strings: any, jsxRenderer: any, errorHandler: ErrorHandler, messageBoxApi: MessageBoxApi, modManager: ModManager, activeModId: string, modSdkUrl: string | undefined, modResourceLoader: ModResourceLoader, fsAccessLib: FsAccessLib, sentry: Sentry) {
        super();
        this.rootController = rootController;
        this.strings = strings;
        this.jsxRenderer = jsxRenderer;
        this.errorHandler = errorHandler;
        this.messageBoxApi = messageBoxApi;
        this.modManager = modManager;
        this.activeModId = activeModId;
        this.contentRegistry = new ContentRegistry();
        this.modSdkUrl = modSdkUrl;
        this.modResourceLoader = modResourceLoader;
        this.fsAccessLib = fsAccessLib;
        this.sentry = sentry;
        this.title = this.strings.get("GUI:Mods");
        this.disposables = new CompositeDisposable();
        this.handleSelectMod = async (mod: Mod, doubleClick: boolean) => {
            // Ignore stale list events, or rebind the selection to the current
            // row when an asynchronous refresh replaced the same package.
            const current = this.availableMods.find(entry => entry.id === mod.id);
            if (!current) return;
            mod = current;
            const scanGeneration = ++this.scanGeneration;
            this.scanAbort?.abort();
            this.scanAbort = undefined;
            const isNewSelection = this.selectedMod !== mod;
            this.selectedMod = mod;
            this.compatibilityScan = undefined;
            if (isNewSelection) {
                this.updateSidebarButtons();
            }
            this.form?.applyOptions((options: any) => {
                options.selectedMod = mod;
                options.compatibilityScan = undefined;
            });
            if (mod.isInstalled() && !mod.id.startsWith("builtin:")) {
                // Best-effort advisory scan of the installed mod's loose INIs.
                // Failures are non-fatal: the scan is a diagnostic, not a gate.
                this.scanAbort = new AbortController();
                this.modManager.scanModCompatibility(mod.id, this.scanAbort.signal)
                    .catch(() => unavailableModScan())
                    .then((scan) => {
                        if (this.scanGeneration === scanGeneration && this.selectedMod?.id === mod.id) {
                            this.compatibilityScan = scan;
                            this.form?.applyOptions((options: any) => {
                                options.compatibilityScan = scan;
                            });
                        }
                    });
            }
            if (doubleClick &&
                !this.isActiveMod(mod) &&
                mod.status === ModStatus.Installed &&
                mod.supported) {
                await this.loadOrUnloadMod(mod);
            }
        };
    }
    private handleSelectMod: (mod: Mod, doubleClick: boolean) => Promise<void>;
    async onEnter(): Promise<void> {
        this.availableMods = [];
        try {
            // Protect the content actually mounted in this running match/menu.
            // Merely opening Mods must not persist a new route if a directory
            // has changed since boot. The real switch is loadContent's reload.
            const mountedMod = Engine.getActiveMod();
            if (mountedMod) this.activeModId = mountedMod;
            else if (Engine.vfs) this.activeModId = `builtin:${Engine.getActiveProfile().id}`;
            else {
                const selection = await this.contentRegistry.resolveSelection({
                    location: window.location, persist: false,
                });
                this.activeModId = selection.kind === "mod" ? (selection.modId ?? "") : selection.id;
            }
        }
        catch (error) {
            console.warn("[ModSelScreen] Could not resolve active content selection", error);
        }
        this.controller.toggleMainVideo(false);
        this.initForm();
        if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
            await this.modManager.ensureModDir?.();
        }
        const mods = await this.loadAvailableMods();
        if (mods) {
            this.availableMods = mods;
            this.rebindActiveMod();
            this.selectedMod = this.activeMod;
            this.form.applyOptions((options: any) => {
                options.mods = this.availableMods;
                options.activeMod = this.activeMod;
                options.selectedMod = this.selectedMod;
            });
            this.initSidebar();
            if (this.selectedMod) void this.handleSelectMod(this.selectedMod, false);
        }
    }
    private async loadAvailableMods(): Promise<Mod[] | undefined> {
        try {
            const [localMods, remoteMods, library] = await Promise.all([
                this.modManager.listLocal(),
                this.modManager.listRemote().catch((error) => {
                    console.warn("Failed to fetch remote mods", [error]);
                    return undefined;
                }),
                this.contentRegistry.listLibrary(),
            ]);
            const localContent = new Map(
                library
                    .filter((item) => item.kind === "mod")
                    .map((item) => [item.modId ?? item.id.slice("mod:".length), item]),
            );
            for (const localMod of localMods) {
                this.applyLibraryProfile(localMod, localContent.get(localMod.id!));
            }
            const builtins = library
                .filter((item) => item.kind === "builtin")
                .map((item) => this.createBuiltinMod(item));
            return [...builtins, ...(await this.modManager.buildModList(localMods, remoteMods))];
        }
        catch (error: any) {
            if (!(error instanceof IOError ||
                error instanceof FileNotFoundError ||
                error instanceof StorageQuotaError)) {
                this.sentry?.captureException(new Error(`Failed to load mod list (${error.name ?? error.message})`, { cause: error }));
            }
            this.handleError(error, this.strings.get("GUI:ModListError"));
            return undefined;
        }
    }
    private applyLibraryProfile(meta: ModMeta, item?: ContentLibraryItem): void {
        // A valid SDK display manifest is not a completed/validated import.
        // Never enable Load for a stale or partially copied local package.
        meta.baseProfile = item?.baseProfile;
        meta.runtimeProfile = item?.profileId;
        meta.extensions = item?.extensions;
        meta.metadataIssue = item?.metadataIssue ?? (!item ? "invalid-record" : undefined);
        meta.supported = item?.status === "ready";
        if (item?.baseProfile && !meta.description) {
            meta.description = `${item.baseProfile?.toUpperCase()} base required`;
        }
    }
    private createBuiltinMod(item: ContentLibraryItem): Mod {
        const meta = new ModMeta();
        meta.id = item.id;
        meta.name = item.name;
        meta.version = item.status === "ready" ? "installed" : "base files required";
        meta.description = `${item.baseProfile?.toUpperCase()} base${item.extensions.length ? ` + ${item.extensions.join(", ")}` : ""}`;
        meta.supported = item.status === "ready";
        meta.baseProfile = item.baseProfile;
        meta.runtimeProfile = item.profileId;
        meta.extensions = item.extensions;
        return new Mod(meta, undefined);
    }
    private initForm(): void {
        this.controller.setMainComponent(this.jsxRenderer.render(jsx(HtmlView, {
            innerRef: (ref: any) => (this.form = ref),
            component: ModSel,
            props: {
                strings: this.strings,
                mods: undefined,
                activeMod: undefined,
                selectedMod: undefined,
                compatibilityScan: undefined,
                onSelectMod: this.handleSelectMod,
            },
        }))[0]);
    }
    private initSidebar(): void {
        this.updateSidebarButtons();
        this.controller.showSidebarButtons();
    }
    private isActiveMod(mod?: Mod): boolean {
        return !!mod && mod.id === this.activeModId;
    }
    private rebindActiveMod(): void {
        this.activeMod = this.availableMods.find(mod => this.isActiveMod(mod));
    }
    private isCurrentSelection(mod?: Mod): mod is Mod {
        return !!mod && mod === this.selectedMod && this.availableMods.includes(mod);
    }
    private canUninstallMod(mod?: Mod): mod is Mod {
        return this.isCurrentSelection(mod) && mod.isInstalled() &&
            !mod.id.startsWith("builtin:") && !this.isActiveMod(mod) && mod.id !== Engine.getActiveMod();
    }
    private canUseModAction(mod?: Mod): mod is Mod {
        // A running mod may become unsupported on disk after a replacement;
        // unloading it to its base is still safe and should remain possible.
        return !!mod && (mod.supported || (mod.isInstalled() &&
            !mod.id.startsWith("builtin:") && this.isActiveMod(mod)));
    }
    private updateSidebarButtons(): void {
        // Capture the actual current row for any queued click/confirmation;
        // later selections must not change which package an old action targets.
        const selected = this.selectedMod;
        const nativeImportKinds = getNativeModImportKinds();
        this.controller?.setSidebarButtons([
            {
                label: this.selectedMod && this.isActiveMod(this.selectedMod)
                    ? this.selectedMod.id.startsWith("builtin:")
                        ? this.strings.get("GUI:LoadMod")
                        : this.strings.get("GUI:UnloadMod")
                    : this.selectedMod?.isInstalled()
                        ? this.strings.get("GUI:LoadMod")
                        : this.strings.get("GUI:ModActionInstall"),
                disabled: !this.canUseModAction(selected),
                onClick: async () => {
                    const mod = selected;
                    if (!this.isCurrentSelection(mod) || !this.canUseModAction(mod)) return;
                    if (mod.status === ModStatus.Installed || this.isActiveMod(mod)) {
                        await this.loadOrUnloadMod(mod);
                    }
                    else {
                        const sizeMb = (mod.meta.downloadSize || 0) / 1024 / 1024;
                        if (mod.meta.manualDownload) {
                            const isUpdate = mod.status === ModStatus.UpdateAvailable;
                            const promptElement = React.createElement(ModDownloadPrompt, {
                                url: mod.meta.download,
                                sizeMb: sizeMb,
                                isUpdate: isUpdate,
                                strings: this.strings,
                                onClick: () => this.messageBoxApi.destroy(),
                            });
                            if (isUpdate) {
                                if (!(await this.messageBoxApi.confirm(promptElement, this.strings.get("GUI:Close"), this.strings.get("GUI:ModActionLoadAnyway")))) {
                                    await this.loadOrUnloadMod(mod);
                                }
                            }
                            else {
                                this.messageBoxApi.show(promptElement, this.strings.get("GUI:Close"), () => { });
                            }
                        }
                        else {
                            let shouldLoadAfterInstall = false;
                            if (mod.status === ModStatus.UpdateAvailable) {
                                if (!(await this.messageBoxApi.confirm(this.strings.get("GUI:ModUpdateAvail") +
                                    "\n\n" +
                                    this.strings.get("GUI:UpdateModPrompt", mod.latestVersion, sizeMb), this.strings.get("GUI:ModActionUpdate"), this.strings.get("GUI:ModActionLoadAnyway")))) {
                                    await this.loadOrUnloadMod(mod);
                                    return;
                                }
                                shouldLoadAfterInstall = true;
                            }
                            else if (sizeMb > 10 &&
                                !(await this.messageBoxApi.confirm(this.strings.get("GUI:InstallModDownloadPrompt", sizeMb), this.strings.get("GUI:Continue"), this.strings.get("GUI:Cancel")))) {
                                return;
                            }
                            let downloadedFile: ArchiveSource;
                            try {
                                downloadedFile = await this.downloadMod(mod);
                            }
                            catch (error) {
                                if (error instanceof OperationCanceledError) {
                                    return;
                                }
                                this.errorHandler.handle(error, this.strings.get("GUI:DownloadFailed"), () => { });
                                return;
                            }
                            this.messageBoxApi.destroy();
                            try {
                                await this.importModFromFile(downloadedFile, mod.status === ModStatus.UpdateAvailable);
                            }
                            catch (error) {
                                this.handleModImportError(error);
                                return;
                            }
                            if (shouldLoadAfterInstall) {
                                await this.loadOrUnloadMod(mod);
                            }
                        }
                    }
                },
            },
            ...(nativeImportKinds.length ? nativeImportKinds.map(kind => ({
                label: this.strings.get(kind === "archives" ? "GUI:ImportModArchive" : "GUI:ImportModFolder"),
                tooltip: this.strings.get(kind === "archives" ? "STT:ImportModArchive" : "STT:ImportModFolder"),
                onClick: async () => { await this.importFromShell(kind); },
            })) : [{
                label: this.strings.get("GUI:ImportMod"),
                tooltip: this.strings.get("STT:ImportMod"),
                onClick: async () => {
                    if (canImportModFromShell()) {
                        await this.importFromShell("auto");
                        return;
                    }
                    try {
                        let file: File;
                        try {
                            const fileHandle = await FileSystemUtil.showArchivePicker(this.fsAccessLib);
                            file = await fileHandle.getFile();
                        }
                        catch (error: any) {
                            if (error.name === "AbortError")
                                return;
                            if (error instanceof DOMException) {
                                throw new IOError(`File could not be read (${error.name})`, error);
                            }
                            throw error;
                        }
                        await this.importModFromFile(file, false);
                    }
                    catch (error) {
                        this.handleModImportError(error);
                    }
                },
            }]),
            {
                label: this.strings.get("GUI:UninstallMod"),
                tooltip: this.strings.get("STT:UninstallMod"),
                disabled: !this.canUninstallMod(selected),
                onClick: async () => {
                    const mod = selected;
                    if (!this.canUninstallMod(mod)) return;
                    if (await this.messageBoxApi.confirm(this.strings.get("GUI:ConfirmUninstallMod", mod.name), this.strings.get("GUI:Ok"), this.strings.get("GUI:Cancel"))) {
                        // UI disabled state is not the destructive-action gate.
                        // A row may have changed while the confirmation was open.
                        if (!this.canUninstallMod(mod)) return;
                        this.messageBoxApi.show(this.strings.get("GUI:WorkingPleaseWait"));
                        try {
                            await this.modManager.deleteModFiles(mod.id);
                        }
                        catch (error: any) {
                            const message = error instanceof StorageQuotaError
                                ? this.strings.get("ts:storage_quota_exceeded")
                                : this.strings.get("GUI:UninstallModError");
                            this.errorHandler.handle(error, message, () => { });
                            return;
                        }
                        finally {
                            this.messageBoxApi.destroy();
                        }
                        const updatedMods = await this.loadAvailableMods();
                        if (updatedMods) {
                            this.availableMods = updatedMods;
                            this.rebindActiveMod();
                            this.selectedMod = undefined;
                            ++this.scanGeneration;
                            this.scanAbort?.abort();
                            this.scanAbort = undefined;
                            this.compatibilityScan = undefined;
                            this.form?.applyOptions((options: any) => {
                                options.mods = this.availableMods;
                                options.activeMod = this.activeMod;
                                options.selectedMod = undefined;
                                options.compatibilityScan = undefined;
                            });
                            this.updateSidebarButtons();
                        }
                    }
                },
            },
            {
                label: this.strings.get("GUI:BrowseMod"),
                tooltip: this.strings.get("STT:BrowseMod"),
                onClick: () => {
                    this.controller?.pushScreen(MainMenuScreenType.OptionsStorage, {
                        startIn: Engine.rfsSettings.modDir +
                            (this.selectedMod?.isInstalled() && !this.selectedMod.id.startsWith("builtin:") ? "/" + this.selectedMod.id : ""),
                    });
                },
            },
            ...(this.modSdkUrl
                ? [
                    {
                        label: this.strings.get("GUI:ModSDK"),
                        tooltip: this.strings.get("STT:ModSDK"),
                        onClick: () => {
                            window.open(this.modSdkUrl, "_blank");
                        },
                    },
                ]
                : []),
            {
                label: this.strings.get("GUI:Back"),
                isBottom: true,
                onClick: () => {
                    this.controller?.popScreen();
                },
            },
        ]);
    }
    private async loadOrUnloadMod(mod: Mod): Promise<void> {
        // A successful update can replace the old Mod instance while leaving
        // its package ID unchanged. Recheck the current installation/status.
        const current = this.availableMods.find(entry => entry.id === mod.id);
        if (!this.canUseModAction(current) || !current.isInstalled()) return;
        mod = current;
        await this.controller?.hideSidebarButtons();
        if (mod.id.startsWith("builtin:")) {
            this.modManager.loadContent(mod.id);
            return;
        }
        if (!this.isActiveMod(mod)) {
            this.modManager.loadContent(`mod:${mod.id}`);
            return;
        }
        const baseContent = Engine.getActiveEngine() === EngineType.YurisRevenge
            ? "builtin:yr"
            : "builtin:ra2";
        this.modManager.loadContent(baseContent);
    }
    private async importFromShell(kind: "auto" | "directory" | "archives"): Promise<void> {
        try {
            this.messageBoxApi.show(this.strings.get("ts:import_preparing_for_import"));
            const imported = await importModFromShell(undefined, (progress) => {
                this.messageBoxApi.updateText(progress);
            }, kind);
            this.messageBoxApi.destroy();
            if (imported) {
                await this.refreshImportedMod(imported);
            }
        }
        catch (error) {
            this.messageBoxApi.destroy();
            this.handleModImportError(error);
        }
    }
    private async downloadMod(mod: Mod): Promise<ArchiveSource> {
        const downloadUrl = mod.meta.download;
        if (!downloadUrl) {
            throw new Error("Mod meta is missing download");
        }
        const cancellationSource = new CancellationTokenSource();
        this.messageBoxApi.show(this.strings.get("TS:Downloading"), this.strings.get("GUI:Cancel"), () => cancellationSource.cancel());
        const resource = {
            id: "archive",
            src: downloadUrl,
            type: "binary",
            sizeHint: mod.meta.downloadSize,
        };
        // Android WebView cannot fetch several community archive hosts because
        // they do not emit CORS headers. Let the shell download absolute URLs
        // natively, then feed the resulting File through the same 7-Zip
        // importer used by desktop/iOS. Relative catalog URLs still use the
        // normal configured CDN path.
        if (/^https?:\/\//i.test(downloadUrl)) {
            const nativeDownload = downloadModFromShell(
                downloadUrl,
                this.modResourceLoader.getResourceFileName(resource),
                cancellationSource.token,
                (progress) => this.messageBoxApi.updateText(this.strings.get("TS:DownloadingPg", progress)),
            );
            if (nativeDownload) {
                return await nativeDownload;
            }
        }
        const resources = await this.modResourceLoader.loadResources([resource], cancellationSource.token, (progress: number) => {
            this.messageBoxApi.updateText(this.strings.get("TS:DownloadingPg", progress));
        });
        const archiveData = resources.pop("archive");
        return new File([archiveData], this.modResourceLoader.getResourceFileName(resource));
    }
    private async importModFromFile(file: ArchiveSource, overwrite: boolean): Promise<void> {
        this.messageBoxApi.show(this.strings.get("ts:import_preparing_for_import"));
        const onProgress = (message: string) => {
            this.messageBoxApi.updateText(message);
        };
        let modMeta: any;
        const modDir = this.modManager.getModDir();
        if (!modDir) {
            this.messageBoxApi.destroy();
            // The importer normally owns archive disposal, but this early
            // refusal never hands it the source (which may be a native temp file).
            try {
                await file.dispose?.();
            }
            catch (error) {
                console.warn("Could not dispose an unconsumed mod archive", error);
            }
            this.handleError(new IOError("The Android mod storage is not ready yet"), this.strings.get("GUI:ImportModError"));
            return;
        }
        try {
            modMeta = await new ModImporter(this.strings, this.messageBoxApi, navigator.storage).import(file, modDir, overwrite, onProgress);
        }
        finally {
            this.messageBoxApi.destroy();
        }
        if (modMeta?.id) {
            await this.refreshImportedMod(modMeta);
        }
    }
    private async refreshImportedMod(modMeta: any): Promise<void> {
        const localMeta = new ModMeta();
        Object.assign(localMeta, modMeta);
        const item = (await this.contentRegistry.listLibrary())
            .find((entry) => entry.kind === "mod" && entry.modId === localMeta.id);
        this.applyLibraryProfile(localMeta, item);
        const mod = new Mod(localMeta, undefined);
        const existingIndex = this.availableMods.findIndex((m) => m.id === mod.id);
        if (existingIndex !== -1) {
            this.availableMods.splice(existingIndex, 1, mod);
        }
        else {
            this.availableMods.unshift(mod);
        }
        this.rebindActiveMod();
        this.form?.applyOptions((options: any) => {
            options.mods = this.availableMods;
            options.activeMod = this.activeMod;
        });
        await this.handleSelectMod(mod, false);
        this.updateSidebarButtons();
    }
    private handleModImportError(error: any): void {
        const strings = this.strings;
        let message = strings.get("GUI:ImportModError");
        if (error instanceof NativeModImportError) {
            // Android's local staging reports the rejected ZIP and its reason.
            // Show that text so a player can replace the offending package.
            message += "\n\n" + error.message;
        }
        else if (error instanceof PackageProfileError) {
            message += "\n\n" + packageProfileIssueText(strings, error.issue);
        }
        else if (error instanceof BadModArchiveError) {
            message += "\n\n" + strings.get("GUI:ImportModBadArchive");
        }
        else if (error instanceof DuplicateModError) {
            message += "\n\n" + strings.get("GUI:ImportDuplicateModError");
        }
        else if (error instanceof InvalidArchiveError) {
            message += "\n\n" + strings.get("ts:import_invalid_archive");
        }
        else if (error instanceof ArchiveExtractionError) {
            if ((error.cause as Error | undefined)?.message?.match(/out of memory|allocation/i)) {
                message += "\n\n" + strings.get("ts:import_out_of_memory");
            }
            else {
                message += "\n\n" + strings.get("ts:import_archive_extract_failed");
            }
        }
        else if (error?.message?.match(/out of memory|allocation/i)) {
            message += "\n\n" + strings.get("ts:import_out_of_memory");
        }
        else if (error.name === "QuotaExceededError" || error instanceof StorageQuotaError) {
            message += "\n\n" + strings.get("ts:storage_quota_exceeded");
        }
        else if (!(error instanceof IOError || error instanceof FileNotFoundError)) {
            this.sentry?.captureException(new Error("Mod import failed " + (error.message ?? error.name), { cause: error }));
        }
        this.errorHandler.handle(error, message, () => { });
    }
    async onStack(): Promise<void> {
        await this.onLeave();
    }
    onUnstack(): void {
        this.onEnter();
    }
    async onLeave(): Promise<void> {
        ++this.scanGeneration;
        this.scanAbort?.abort();
        this.scanAbort = undefined;
        this.compatibilityScan = undefined;
        this.availableMods.length = 0;
        this.form = undefined;
        this.messageBoxApi.destroy();
        this.disposables.dispose();
        this.controller.setMainComponent();
        await this.controller.hideSidebarButtons();
    }
    private handleError(error: any, message: string): void {
        this.errorHandler.handle(error, message, () => {
            this.rootController.goToScreen(ScreenType.MainMenuRoot);
        });
    }
}
