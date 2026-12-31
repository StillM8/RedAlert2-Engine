import { jsx } from "@/gui/jsx/jsx";
import { HtmlView } from "@/gui/jsx/HtmlView";
import { MapSel, SortType } from "@/gui/screen/mainMenu/mapSel/component/MapSel";
import { MapPreviewRenderer } from "@/gui/screen/mainMenu/lobby/MapPreviewRenderer";
import { DownloadError } from "@/network/HttpRequest";
import { Task } from "@puzzl/core/lib/async/Task";
import { CancellationTokenSource, OperationCanceledError, CancellationToken } from "@puzzl/core/lib/async/cancellation";
import { MainMenuScreen } from "@/gui/screen/mainMenu/MainMenuScreen";
import { GameModeType } from "@/game/ini/GameModeType";
import { StorageKey } from "@/LocalPrefs";
import { MapFile } from "@/data/MapFile";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { MapSupport } from "@/engine/MapSupport";
import { IOError } from "@/data/vfs/IOError";
import { StorageQuotaError } from "@/data/vfs/StorageQuotaError";
import { FileNotFoundError } from "@/data/vfs/FileNotFoundError";
import { Engine } from "@/engine/Engine";
import { CompositeDisposable } from "@/util/disposable/CompositeDisposable";
import { MapManifest } from "@/engine/MapManifest";
import { NameNotAllowedError } from "@/data/vfs/NameNotAllowedError";
import { gamePathKey } from "@/engine/GamePath";
interface GameMode {
    id: number;
    label: string;
    type: GameModeType;
}
interface MapData {
    mapName: string;
    mapTitle: string;
    maxSlots: number;
    gameModes: {
        id: number;
    }[];
}
interface GameModes {
    getAll(): GameMode[];
}
interface MapListEntry {
    fileName: string;
    maxSlots: number;
    gameModes: {
        id: number;
    }[];
    getFullMapTitle(strings: any): string;
}
interface MapList {
    getAll(): MapListEntry[];
    getByName(name: string): MapListEntry | undefined;
    add(manifest: MapManifest): void;
}
interface MapFileLoader {
    load(mapName: string, cancellationToken?: CancellationToken): Promise<VirtualFile>;
}
interface ErrorHandler {
    handle(error: any, message: string, onClose: () => void): void;
}
interface MessageBoxApi {
    alert(message: string, buttonText: string): Promise<void>;
    confirm(message: string, confirmText: string, cancelText: string): Promise<boolean>;
    destroy(): void;
}
interface LocalPrefs {
    getItem(key: string): string | undefined;
    setItem(key: string, value: string): void;
}
interface MapDirectory {
    writeFile(file: VirtualFile): Promise<void>;
}
interface FsAccessLib {
    showOpenFilePicker(options: any): Promise<any>;
}
interface Sentry {
    captureException(error: Error): void;
}
interface LobbyType {
}
interface MapSelScreenParams {
    gameOpts: {
        gameMode: number;
        mapName: string;
    };
    usedSlots: () => number;
    lobbyType: LobbyType;
}
interface MapSelScreenResult {
    gameMode: GameMode;
    mapName: string;
    changedMapFile?: VirtualFile;
}
export class MapSelScreen extends MainMenuScreen {
    // A committed map list is shared across chooser instances. An admitted
    // native write is not cancellable, so reserve its canonical identity until
    // registration succeeds or the write rejects, even across view departure.
    private static readonly admittedImports = new WeakMap<MapList, Set<string>>();
    private strings: any;
    private jsxRenderer: any;
    private mapFileLoader: MapFileLoader;
    private errorHandler: ErrorHandler;
    private messageBoxApi: MessageBoxApi;
    private localPrefs: LocalPrefs;
    private mapList: MapList;
    private gameModes: GameModes;
    private mapDir: MapDirectory;
    private fsAccessLib: FsAccessLib;
    private sentry: Sentry;
    private disposables: CompositeDisposable;
    private availableGameModes?: GameMode[];
    private allMaps?: MapData[];
    private selectedGameMode!: GameMode;
    private selectedMapName!: string;
    private lobbyType!: LobbyType;
    private computeUsedSlots?: () => number;
    private form?: any;
    private mapFileUpdateTask?: Task<void>;
    private changedMapFile?: VirtualFile;
    private initialMapName?: string;
    private pendingSubmit?: CancellationTokenSource;
    private selectionRevision = 0;
    private importViewRevision = 0;
    private pendingImport?: CancellationTokenSource;
    constructor(strings: any, jsxRenderer: any, mapFileLoader: MapFileLoader, errorHandler: ErrorHandler, messageBoxApi: MessageBoxApi, localPrefs: LocalPrefs, mapList: MapList, gameModes: GameModes, mapDir: MapDirectory, fsAccessLib: FsAccessLib, sentry: Sentry) {
        super();
        this.strings = strings;
        this.jsxRenderer = jsxRenderer;
        this.mapFileLoader = mapFileLoader;
        this.errorHandler = errorHandler;
        this.messageBoxApi = messageBoxApi;
        this.localPrefs = localPrefs;
        this.mapList = mapList;
        this.gameModes = gameModes;
        this.mapDir = mapDir;
        this.fsAccessLib = fsAccessLib;
        this.sentry = sentry;
        this.title = this.strings.get("GUI:ChooseMap");
        this.disposables = new CompositeDisposable();
        this.handleSelectMap = (mapName: string, doubleClick: boolean) => {
            const isNewMap = this.selectedMapName !== mapName;
            this.selectedMapName = mapName;
            this.refreshMapInfo();
            if (isNewMap) {
                this.selectionRevision++;
                this.updateMapDeferred({ updatePreview: !doubleClick });
                this.initSidebar();
            }
            this.form.applyOptions((options: any) => {
                options.selectedMapName = mapName;
            });
            if (doubleClick) {
                this.handleSubmit();
            }
        };
        this.handleSelectGameMode = (gameMode: GameMode) => {
            if (gameMode.id !== this.selectedGameMode.id) this.selectionRevision++;
            this.selectedGameMode = gameMode;
            const availableMaps = this.computeAvailableMaps();
            if (!availableMaps.find((map) => map.mapName === this.selectedMapName)) {
                this.handleSelectMap(availableMaps[0].mapName, false);
            }
            this.refreshMapInfo();
            this.form.applyOptions((options: any) => {
                options.selectedGameMode = gameMode;
                options.maps = availableMaps;
            });
        };
        this.handleSelectSort = (sortType: SortType) => {
            this.localPrefs.setItem(StorageKey.LastSortMap, sortType);
        };
    }
    private handleSelectMap: (mapName: string, doubleClick: boolean) => void;
    private handleSelectGameMode: (gameMode: GameMode) => void;
    private handleSelectSort: (sortType: SortType) => void;
    async onEnter({ gameOpts, usedSlots, lobbyType }: MapSelScreenParams): Promise<void> {
        this.importViewRevision++;
        await Engine.loadMapList();
        this.updateMapsAndModes();
        this.selectedGameMode = this.availableGameModes!.find((mode) => mode.id === gameOpts.gameMode)!;
        this.initialMapName = this.selectedMapName = gameOpts.mapName;
        this.changedMapFile = undefined;
        this.lobbyType = lobbyType;
        this.computeUsedSlots = usedSlots;
        this.initSidebar();
        this.initForm();
    }
    private updateMapsAndModes(): void {
        const availableGameModes = this.gameModes
            .getAll()
            .filter((gameMode) => this.mapList
            .getAll()
            .find((map) => map.gameModes.some((mode) => mode.id === gameMode.id)));
        const allMaps = this.mapList.getAll().map((map) => ({
            mapName: map.fileName,
            mapTitle: map.getFullMapTitle(this.strings),
            maxSlots: map.maxSlots,
            gameModes: map.gameModes,
        }));
        this.availableGameModes = availableGameModes
            .filter((mode) => mode.type !== GameModeType.Cooperative)
            .sort((a, b) => a.id - b.id);
        this.allMaps = allMaps;
    }
    private initForm(): void {
        this.controller.setMainComponent(this.jsxRenderer.render(jsx(HtmlView, {
            innerRef: (ref: any) => (this.form = ref),
            component: MapSel,
            props: {
                strings: this.strings,
                maps: this.computeAvailableMaps(),
                gameModes: this.availableGameModes,
                selectedMapName: this.selectedMapName,
                selectedGameMode: this.selectedGameMode,
                initialSortType: this.readInitialSort(),
                onSelectMap: this.handleSelectMap,
                onSelectGameMode: this.handleSelectGameMode,
                onSelectSort: this.handleSelectSort,
            },
        }))[0]);
    }
    private readInitialSort(): SortType {
        let sortType = this.localPrefs.getItem(StorageKey.LastSortMap) as SortType;
        if (!sortType || !Object.values(SortType).includes(sortType)) {
            sortType = SortType.None;
        }
        return sortType;
    }
    private initSidebar(): void {
        const importViewRevision = this.importViewRevision;
        const buttons = [
            {
                label: this.strings.get("GUI:UseMap"),
                tooltip: this.strings.get("STT:ScenarioButtonUseMap"),
                onClick: () => {
                    this.handleSubmit();
                },
            },
            ...(this.mapDir
                ? [
                    {
                        label: this.strings.get("TS:ImportMap"),
                        tooltip: this.strings.get("STT:ImportMap"),
                        onClick: () => this.handleImport(importViewRevision),
                    },
                ]
                : []),
            {
                label: this.strings.get("GUI:Cancel"),
                tooltip: this.strings.get("STT:ScenarioButtonCancel"),
                isBottom: true,
                onClick: () => {
                    this.controller?.popScreen();
                },
            },
        ];
        this.controller.setSidebarButtons(buttons, true);
        this.refreshMapInfo();
        this.controller.showSidebarButtons();
    }
    private async handleImport(viewRevision: number): Promise<void> {
        // A rendered button belongs to the chooser that created it. Only one
        // import can be admitted for the current view, including a native picker.
        if (viewRevision !== this.importViewRevision || this.pendingImport || !this.form) return;
        const cancellationSource = this.pendingImport = new CancellationTokenSource();
        const cleanup = () => cancellationSource.cancel();
        this.disposables.add(cleanup);
        try {
            await this.importMap(cancellationSource.token);
        }
        catch (error) {
            if (!cancellationSource.token.isCancelled() && !(error instanceof OperationCanceledError)) {
                this.handleMapImportError(error);
            }
        }
        finally {
            this.disposables.remove(cleanup);
            if (this.pendingImport === cancellationSource) this.pendingImport = undefined;
        }
    }
    private async importMap(cancellationToken: CancellationToken): Promise<void> {
        let file: File;
        try {
            const fileHandle = await this.fsAccessLib.showOpenFilePicker({
                types: [
                    {
                        description: "RA2 Map",
                        accept: {
                            "text/plain": Engine.supportedMapTypes.map((type) => "." + type),
                        },
                    },
                ],
                excludeAcceptAllOption: true,
            });
            cancellationToken.throwIfCancelled();
            const handle = Array.isArray(fileHandle) ? fileHandle[0] : fileHandle;
            file = await handle.getFile();
            cancellationToken.throwIfCancelled();
        }
        catch (error: any) {
            cancellationToken.throwIfCancelled();
            if (error.name === "AbortError")
                return;
            if (error instanceof DOMException) {
                const err = new IOError(`File could not be read (${error.name})`);
                (err as any).cause = error;
                throw err;
            }
            throw error;
        }
        if (!Engine.supportedMapTypes.some((type) => file.name.toLowerCase().endsWith("." + type))) {
            await this.messageBoxApi.alert(this.strings.get("TS:ImportMapUnsupportedType", Engine.supportedMapTypes.map((type) => "*." + type).join(", ")), this.strings.get("GUI:Ok"));
            return;
        }
        if (this.mapList.getByName(file.name)) {
            await this.messageBoxApi.alert(this.strings.get("TS:ImportMapDuplicateError", file.name), this.strings.get("GUI:Ok"));
            return;
        }
        const virtualFile = await VirtualFile.fromRealFile(file);
        cancellationToken.throwIfCancelled();
        let mapFile: MapFile;
        let manifest: MapManifest;
        try {
            const input = await Engine.prepareSelectedProfileMap(virtualFile);
            cancellationToken.throwIfCancelled();
            mapFile = MapFile.fromProfileFile(input, Engine.getPhobosEdition(), Engine.getPhobosInheritance());
            const supportError = MapSupport.check(mapFile, this.strings);
            if (supportError) {
                await this.messageBoxApi.alert(supportError, this.strings.get("GUI:Ok"));
                return;
            }
            manifest = new MapManifest().fromMapFile(input, this.gameModes.getAll() as any);
        }
        catch (error) {
            cancellationToken.throwIfCancelled();
            if (error instanceof OperationCanceledError) throw error;
            console.error(error);
            await this.messageBoxApi.alert(this.strings.get("TXT_MAP_ERROR"), this.strings.get("GUI:Ok"));
            return;
        }
        if (mapFile.unknownActionTypes.size || mapFile.unknownEventTypes.size ||
            mapFile.incompleteEventTriggerIds.size || mapFile.incompleteActionTriggerIds.size) {
            const confirmed = await this.messageBoxApi.confirm(this.strings.get("TS:MapUnsupportedTriggers"), this.strings.get("GUI:Continue"), this.strings.get("GUI:Cancel"));
            cancellationToken.throwIfCancelled();
            if (!confirmed) return;
        }
        const gameModes = manifest.gameModes;
        if (!gameModes.length) {
            await this.messageBoxApi.alert(this.strings.get("TS:MapUnsupportedGameMode"), this.strings.get("GUI:Ok"));
            return;
        }
        // Do not start writing once the chooser has been left. A write that
        // was already admitted may finish and register its exact map, but
        // the cancelled continuation must not update a newer chooser.
        cancellationToken.throwIfCancelled();
        const key = gamePathKey(manifest.fileName);
        let admitted = MapSelScreen.admittedImports.get(this.mapList);
        if (this.mapList.getByName(manifest.fileName) || admitted?.has(key)) {
            await this.messageBoxApi.alert(this.strings.get("TS:ImportMapDuplicateError", file.name), this.strings.get("GUI:Ok"));
            return;
        }
        if (!admitted) {
            admitted = new Set<string>();
            MapSelScreen.admittedImports.set(this.mapList, admitted);
        }
        admitted.add(key);
        try {
            await this.mapDir.writeFile(virtualFile);
            this.mapList.add(manifest);
        }
        finally {
            admitted.delete(key);
            if (!admitted.size) MapSelScreen.admittedImports.delete(this.mapList);
        }
        cancellationToken.throwIfCancelled();
        this.updateMapsAndModes();
        this.form.applyOptions((options: any) => {
            options.gameModes = this.availableGameModes;
            options.maps = this.computeAvailableMaps();
        });
        if (!gameModes.some((mode) => this.selectedGameMode.id === mode.id)) {
            this.handleSelectGameMode(gameModes[0]);
        }
        this.handleSelectMap(virtualFile.filename, false);
    }
    private handleMapImportError(error: any): void {
        const strings = this.strings;
        let message = strings.get("TS:ImportMapError");
        if (error.name === "QuotaExceededError" || error instanceof StorageQuotaError) {
            message += "\n\n" + strings.get("ts:storage_quota_exceeded");
        }
        else if (error instanceof NameNotAllowedError) {
            message += "\n\n" + strings.get("TS:FileNameError");
        }
        else if (!(error instanceof IOError || error instanceof FileNotFoundError)) {
            this.sentry?.captureException(new Error("Map import failed " + (error.message ?? error.name), { cause: error }));
        }
        this.errorHandler.handle(error, message, () => { });
    }
    private async handleSubmit(): Promise<void> {
        if (this.pendingSubmit) return;
        const cancellationSource = this.pendingSubmit = new CancellationTokenSource();
        const cleanup = () => cancellationSource.cancel();
        this.disposables.add(cleanup);
        try {
            await this.submitMap(cancellationSource.token);
        }
        catch (error) {
            if (!(error instanceof OperationCanceledError)) {
                throw error;
            }
        }
        finally {
            this.disposables.remove(cleanup);
            if (this.pendingSubmit === cancellationSource) this.pendingSubmit = undefined;
        }
    }
    private async submitMap(cancellationToken: CancellationToken): Promise<void> {
        const name = this.selectedMapName, mode = this.selectedGameMode, form = this.form;
        const revision = this.selectionRevision;
        const stillSelected = () => this.selectionRevision === revision;
        // The original choice already has verified bytes in the lobby. Never
        // accept another map name without the matching read, even if a local
        // archive failed after its title was successfully listed.
        if (name !== this.initialMapName && !this.changedMapFile && !this.mapFileUpdateTask) {
            this.updateMapDeferred({ updatePreview: false });
        }
        const read = this.mapFileUpdateTask;
        let leaving = false;
        if (read) {
            form.hide();
            this.controller?.hideSidebarButtons();
        }
        try {
            let readError: unknown;
            try { await read?.wait(); } catch (error) { readError = error; }
            cancellationToken.throwIfCancelled();
            if (!stillSelected()) return;
            const file = this.changedMapFile;
            if (!file && name !== this.initialMapName) {
                await this.messageBoxApi.alert(this.strings.get(readError instanceof DownloadError ?
                    "TXT_DOWNLOAD_FAILED" : "TXT_MAP_ERROR"), this.strings.get("GUI:Ok"));
                return;
            }
            if (file) {
                try {
                    const input = await Engine.prepareSelectedProfileMap(file);
                    cancellationToken.throwIfCancelled();
                    if (!stillSelected()) return;
                    const map = MapFile.fromProfileFile(input, Engine.getPhobosEdition(), Engine.getPhobosInheritance());
                    const error = MapSupport.check(map, this.strings);
                    if (error) {
                        await this.messageBoxApi.alert(error, this.strings.get("GUI:Ok"));
                        return;
                    }
                } catch (error) {
                    if (error instanceof OperationCanceledError) throw error;
                    console.error(error);
                    await this.messageBoxApi.alert(this.strings.get("TXT_MAP_ERROR"), this.strings.get("GUI:Ok"));
                    return;
                }
            }
            const selectedMap = this.allMaps!.find(map => map.mapName === name)!;
            if (this.computeUsedSlots!() > selectedMap.maxSlots &&
                !(await this.messageBoxApi.confirm(this.strings.get("GUI:EjectPlayers"), this.strings.get("GUI:Ok"), this.strings.get("GUI:Cancel")))) return;
            cancellationToken.throwIfCancelled();
            if (!stillSelected()) return;
            await this.controller?.popScreen({ gameMode: mode, mapName: name, changedMapFile: file });
            leaving = true;
        } finally {
            if (read && !leaving && !cancellationToken.isCancelled() && this.form === form) {
                form.show();
                this.controller?.showSidebarButtons();
            }
        }
    }
    private computeAvailableMaps(): MapData[] {
        return this.allMaps!.filter((map) => map.gameModes.some((mode) => mode.id === this.selectedGameMode.id));
    }
    private refreshMapInfo(): void {
        const selectedMap = this.allMaps!.find((map) => map.mapName === this.selectedMapName);
        this.controller?.setSidebarMpContent({
            text: this.strings.get(this.selectedGameMode.label) +
                "\n\n" +
                selectedMap?.mapTitle,
        });
    }
    async onLeave(): Promise<void> {
        this.importViewRevision++;
        this.pendingImport?.cancel();
        this.pendingImport = undefined;
        this.computeUsedSlots = undefined;
        this.availableGameModes = undefined;
        this.allMaps = undefined;
        this.messageBoxApi.destroy();
        this.form = undefined;
        this.mapFileUpdateTask?.cancel();
        this.mapFileUpdateTask = undefined;
        this.pendingSubmit = undefined;
        this.changedMapFile = undefined;
        this.controller.setMainComponent();
        this.disposables.dispose();
        await this.controller.hideSidebarButtons();
    }
    private updateMapDeferred({ updatePreview }: {
        updatePreview: boolean;
    }): void {
        this.mapFileUpdateTask?.cancel();
        const name = this.selectedMapName;
        this.changedMapFile = undefined;
        const task = this.mapFileUpdateTask = new Task(async (token) => {
            if (!this.controller) return;
            if (updatePreview) this.controller.setSidebarPreview();
            const file = await this.mapFileLoader.load(name, token);
            // Local VFS reads cannot necessarily be interrupted. Ignore the
            // result of a superseded selection before it mutates any state.
            token.throwIfCancelled();
            this.changedMapFile = file;
            if (updatePreview) {
                const input = await Engine.prepareSelectedProfileMap(file);
                token.throwIfCancelled();
                const preview = new MapPreviewRenderer(this.strings).render(MapFile.fromProfileFile(input, Engine.getPhobosEdition(), Engine.getPhobosInheritance()), this.lobbyType as any, this.controller.getSidebarPreviewSize());
                this.controller.setSidebarPreview(preview);
            }
        });
        task.start().catch(error => {
            if (!(error instanceof OperationCanceledError)) console.warn("Map preview unavailable:", name, error);
        }).finally(() => {
            if (this.mapFileUpdateTask === task) this.mapFileUpdateTask = undefined;
        });
    }
}
