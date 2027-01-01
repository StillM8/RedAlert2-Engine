import {assertNoActiveStockCampaignPaidAiDemandSnapshot} from "@/game/state/StockCampaignPaidAiDemandPreflight";
import { replaySeedTimestamp } from "@/network/gamestate/ReplaySeedTimestamp";
import { jsx } from '@/gui/jsx/jsx';
import { HtmlView } from '@/gui/jsx/HtmlView';
import { ReplaySel } from '@/gui/screen/replay/ReplaySel';
import { Replay } from '@/network/gamestate/Replay';
import { ScreenType } from '@/gui/screen/ScreenType';
import { KeepReplayBox } from '@/gui/screen/replay/KeepReplayBox';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { ReplayKeepRecoveryError, ReplayStorageError } from '@/gui/replay/ReplayStorageError';
import { ResourceLoader } from '@/engine/ResourceLoader';
import { Engine } from '@/engine/Engine';
import { isOfflineSoloCampaignReplayOpts } from '@/game/gameopts/CampaignReplayOpts';
import { hasSkirmishReplayContentMarker, isPreparedOfflineSkirmishReplayOpts } from '@/game/gameopts/SkirmishReplayOpts';
import { canonicalLanReplaySeed, canonicalLanReplayHistory } from "@/game/gameopts/LanCanonicalHashPolicy";
import { StorageQuotaError } from '@/data/vfs/StorageQuotaError';
import { Task } from '@puzzl/core/lib/async/Task';
import { Parser } from '@/network/gameopt/Parser';
import { GameSpeed } from '@/game/GameSpeed';
import { ReplayExistsError } from '@/gui/replay/ReplayExistsError';
import { MainMenuScreen } from '@/gui/screen/mainMenu/MainMenuScreen';
import { OperationCanceledError } from '@puzzl/core/lib/async/cancellation';
import { IOError } from '@/data/vfs/IOError';
import { FileNotFoundError } from '@/data/vfs/FileNotFoundError';
import { RouteHelper } from '@/RouteHelper';
import { GameOptRandomGen } from '@/game/gameopts/GameOptRandomGen';
import { OBS_COUNTRY_ID } from '@/game/gameopts/constants';
interface ReplayMeta {
    id: string;
    name: string;
    timestamp: number;
    keep?: boolean;
}
interface ReplayDetails {
    engineVersion: string;
    durationSeconds?: number;
    gameId: string;
    gameTimestamp?: number;
    mapName?: string;
    players?: Array<{
        name: string;
        color: string;
    }>;
}
interface Strings {
    get(key: string, ...args: any[]): string;
}
interface ErrorHandler {
    handle(error: any, message: string, onClose?: () => void): void;
}
interface MessageBoxApi {
    show(message: string, buttonText?: string, onClose?: () => void): void;
    confirm(message: string, okText: string, cancelText: string): Promise<boolean>;
    destroy(): void;
}
interface ReplayManager {
    loadList(includeTemp?: boolean): Promise<ReplayMeta[]>;
    importReplay(file: File): Promise<void>;
    loadSerializedReplay(replay: ReplayMeta): Promise<string | Blob>;
    keepReplay(id: string, name: string): Promise<void>;
    deleteReplay(replay: ReplayMeta): Promise<void>;
    loadReplay(replay: ReplayMeta): Promise<any>;
}
interface JsxRenderer {
    render(jsx: any): any[];
}
interface UiScene {
    viewport: any;
    add(object: any): void;
    remove(object: any): void;
}
interface Rules {
    getMultiplayerColors(): Map<number, any>;
}
interface RootController {
    goToScreen(screenType: ScreenType, params?: any): void;
}
interface GameOpts {
    mapName: string;
    mapTitle?: string;
    mapDigest: string;
    mapOfficial: boolean;
    humanPlayers: Array<{
        name: string;
        countryId: number;
        colorId: number;
    }>;
}
interface ReplayHeader {
    gameId: string;
    gameTimestamp?: number;
    engineVersion: string;
    modHash: string;
    gameOptsSerialized: string;
}
export class ReplaySelScreen extends MainMenuScreen {
    declare public title: string;
    private disposables: CompositeDisposable;
    private availableReplays: ReplayMeta[] = [];
    private selectedReplay?: ReplayMeta;
    private form?: any;
    private fileInput?: HTMLInputElement;
    private clientVersions?: Record<string, string>;
    private currentReplayUrl?: string;
    private replayDetailsTask?: Task<void>;
    private loadAttempt?: symbol;
    private view?: symbol;
    private deleteAttempt?: symbol;
    private exportAttempt?: symbol;
    private listRefresh?: symbol;
    constructor(private engineVersion: string, private engineModHash: string, private activeMod?: string, private oldClientsBaseUrl?: string, private rootController?: RootController, private strings?: Strings, private jsxRenderer?: JsxRenderer, private errorHandler?: ErrorHandler, private messageBoxApi?: MessageBoxApi, private replayManager?: ReplayManager, private uiScene?: UiScene, private rules?: Rules, private sentry?: any) {
        super();
        this.title = this.strings?.get("GUI:Replays") || "Replays";
        this.disposables = new CompositeDisposable();
    }
    private handleSelectReplay(view: symbol, replay: ReplayMeta, doubleClick?: boolean): void {
        if (this.view !== view || !this.availableReplays.includes(replay)) return;
        const isNewSelection = this.selectedReplay !== replay;
        this.selectedReplay = replay;
        if (isNewSelection) {
            this.loadAttempt = undefined;
            if (doubleClick) this.replayDetailsTask?.cancel();
            this.updateSidebarButtons();
        }
        this.form?.applyOptions((options: any) => {
            options.selectedReplay = replay;
            options.selectedReplayDetails = undefined;
        });
        if (doubleClick) {
            this.loadSelectedReplay();
        }
        else {
            this.loadReplayDetails(replay);
        }
    }
    async onEnter(): Promise<void> {
        if (this.view) this.releaseView();
        const view = this.view = Symbol("replay-view");
        this.deleteAttempt = undefined;
        this.loadAttempt = undefined;
        this.selectedReplay = undefined;
        this.availableReplays = [];
        this.form = undefined;
        this.controller?.toggleMainVideo(false);
        this.initForm(view);
        try {
            const list = await this.replayManager!.loadList(true);
            if (this.view !== view) return;
            this.availableReplays = list.map(entry => ({ ...entry }));
        }
        catch (error: any) {
            if (this.view !== view) return;
            if (!(error instanceof IOError) &&
                !(error instanceof FileNotFoundError) &&
                !(error instanceof StorageQuotaError)) {
                this.sentry?.captureException(new Error(`Failed to load replay list (${error.name ?? error.message})`, { cause: error }));
            }
            this.handleError(error, this.strings!.get("GUI:ReplayListError"), view);
            return;
        }
        this.selectedReplay = this.availableReplays[0];
        this.form?.applyOptions((options: any) => {
            options.replays = this.availableReplays;
            options.selectedReplay = this.selectedReplay;
        });
        if (this.selectedReplay !== undefined) {
            this.loadReplayDetails(this.selectedReplay);
        }
        this.initSidebar();
        this.initFileInput(view);
    }
    private initForm(view: symbol): void {
        this.controller?.setMainComponent(this.jsxRenderer!.render(jsx(HtmlView, {
            innerRef: (ref: any) => { if (this.view === view) this.form = ref; },
            component: ReplaySel,
            props: {
                strings: this.strings,
                replays: undefined,
                selectedReplay: undefined,
                selectedReplayDetails: undefined,
                onSelectReplay: (replay: ReplayMeta, doubleClick?: boolean) => this.handleSelectReplay(view, replay, doubleClick)
            }
        }))[0]);
    }
    private initFileInput(view: symbol): void {
        const input = this.fileInput = document.createElement("input");
        input.setAttribute("type", "file");
        input.setAttribute("accept", Replay.extension);
        input.setAttribute("style", "display: none");
        document.body.appendChild(input);
        const handleChange = async (): Promise<void> => {
            const file = input.files?.[0];
            if (this.view !== view || this.fileInput !== input || !file)
                return;
            try {
                await this.replayManager!.importReplay(file);
                if (this.view !== view) return;
                await this.reloadReplayRows(view);
            }
            catch (error: any) {
                if (this.view !== view) return;
                let message: string;
                if (error instanceof StorageQuotaError) {
                    message = this.strings!.get("ts:storage_quota_exceeded");
                }
                else if (error instanceof ReplayStorageError) {
                    message = this.strings!.get("GUI:SaveReplayError");
                }
                else {
                    message = this.strings!.get("GUI:ImportReplayError");
                }
                this.errorHandler!.handle(error, message, () => { });
            }
        };
        input.addEventListener("change", handleChange);
        this.disposables.add(() => {
            input.removeEventListener("change", handleChange);
            input.remove();
            if (this.fileInput === input) this.fileInput = undefined;
        });
    }
    private async reloadReplayRows(view: symbol, preserveUnchangedSelection = false, forceRefresh = false): Promise<void> {
        if (this.view !== view) return;
        const refresh = this.listRefresh = Symbol("replay-list-refresh");
        try {
            const list = await this.replayManager!.loadList(forceRefresh);
            if (this.view === view && this.listRefresh === refresh) {
                this.refreshReplayRows(view, list, preserveUnchangedSelection);
            }
        }
        catch (error) {
            if (this.view === view && this.listRefresh === refresh) {
                this.listRefresh = undefined;
                throw error;
            }
        }
    }

    // Existing import/rename list refreshes publish new row identities. A
    // post-delete refresh also includes newly added/renamed rows, but leaves
    // an unchanged surviving selection (and its details/load) intact.
    private refreshReplayRows(view: symbol, list: ReplayMeta[], preserveUnchangedSelection = false): void {
        if (this.view !== view) return;
        const previous = this.selectedReplay;
        const selected = previous && list.find(entry => entry.id === previous.id);
        const unchanged = preserveUnchangedSelection && !!previous && !!selected &&
            selected.name === previous.name && selected.keep === previous.keep && selected.timestamp === previous.timestamp;
        this.availableReplays = list.map(entry => unchanged && entry === selected ? previous! : { ...entry });
        this.selectedReplay = this.availableReplays.find(entry => entry.id === previous?.id);
        if (!unchanged) {
            this.loadAttempt = undefined;
            this.replayDetailsTask?.cancel();
        }
        this.form?.applyOptions((options: any) => {
            options.replays = this.availableReplays;
            options.selectedReplay = this.selectedReplay;
            if (!unchanged) options.selectedReplayDetails = undefined;
        });
        if (!unchanged && this.selectedReplay) this.loadReplayDetails(this.selectedReplay);
        this.updateSidebarButtons();
        this.listRefresh = undefined;
    }

    private initSidebar(): void {
        this.updateSidebarButtons();
        this.controller?.showSidebarButtons();
    }
    private updateSidebarButtons(): void {
        const replayMeta = this.getSelectedReplayMeta();
        const view = this.view;
        const isCurrentRow = () => !!view && this.view === view && !!replayMeta &&
            this.selectedReplay === replayMeta && this.availableReplays.includes(replayMeta);
        this.controller?.setSidebarButtons([
            {
                label: this.strings!.get("GUI:LoadReplay"),
                disabled: !this.selectedReplay,
                onClick: () => {
                    if (isCurrentRow()) this.loadSelectedReplay();
                }
            },
            {
                label: this.strings!.get(replayMeta?.keep ? "GUI:RenameReplay" : "GUI:KeepReplay"),
                tooltip: replayMeta?.keep ? undefined : this.strings!.get("STT:KeepReplay"),
                disabled: !this.selectedReplay,
                onClick: () => {
                    if (!isCurrentRow()) return;
                    this.showKeepReplayBox(replayMeta!.name, async (name: string) => {
                        if (!isCurrentRow()) return;
                        try {
                            await this.replayManager!.keepReplay(replayMeta!.id, name);
                            if (this.view !== view) return;
                            await this.reloadReplayRows(view!);
                        }
                        catch (error: any) {
                            if (this.view !== view) return;
                            let message: string;
                            if (error instanceof ReplayKeepRecoveryError) {
                                message = error.message;
                                // A failed rollback has no verified index. Never
                                // invoke the legacy auto-repair path for it.
                                if (error.outcome === "saved-cleanup-uncertain") {
                                    try {
                                        await this.reloadReplayRows(view!, true, true);
                                    }
                                    catch {
                                        message += " The list could not be refreshed. Leave and reopen the replay list before making further changes.";
                                    }
                                    if (this.view !== view) return;
                                }
                            }
                            else if (error instanceof ReplayExistsError) {
                                message = this.strings!.get("GUI:ReplayExistsError");
                            }
                            else {
                                message = this.strings!.get("GUI:SaveReplayError");
                            }
                            this.errorHandler!.handle(error, message, () => { });
                        }
                    });
                }
            },
            {
                label: this.strings!.get("GUI:ImportReplay"),
                tooltip: this.strings!.get("STT:ImportReplay"),
                onClick: () => {
                    if (!view || this.view !== view) return;
                    if (this.fileInput?.click !== undefined) {
                        this.fileInput.click();
                    }
                    else {
                        const event = document.createEvent("Event");
                        event.initEvent("click", true, true);
                        this.fileInput?.dispatchEvent(event);
                    }
                }
            },
            {
                label: this.strings!.get("GUI:ExportReplay"),
                tooltip: this.strings!.get("STT:ExportReplay"),
                disabled: !this.selectedReplay,
                onClick: () => {
                    if (isCurrentRow()) return this.exportCurrentReplay(view!, replayMeta!);
                }
            },
            {
                label: this.strings!.get("GUI:DeleteReplay"),
                disabled: !this.selectedReplay,
                onClick: async () => {
                    if (!isCurrentRow() || !replayMeta || this.deleteAttempt) return;
                    const attempt = this.deleteAttempt = Symbol("delete-replay");
                    const isCurrent = () => this.view === view && this.deleteAttempt === attempt;
                    let deleted = false;
                    try {
                        const confirmed = await this.messageBoxApi!.confirm(
                            this.strings!.get("GUI:ConfirmDeleteReplay", replayMeta.name),
                            this.strings!.get("GUI:Ok"), this.strings!.get("GUI:Cancel"));
                        // A refreshed/replaced row or departed view has no
                        // authority to admit an old confirmation. Once
                        // admitted, only the exact confirmed ID is deleted.
                        if (!confirmed || !isCurrent() || !this.availableReplays.includes(replayMeta)) return;
                        await this.replayManager!.deleteReplay(replayMeta);
                        deleted = true;
                        if (!isCurrent()) return;
                        // A list read begun before this deletion may still
                        // contain its row; it cannot republish it afterward.
                        this.listRefresh = undefined;
                        this.availableReplays = this.availableReplays.filter(entry => entry.id !== replayMeta.id);
                        const removedSelected = this.selectedReplay?.id === replayMeta.id;
                        if (removedSelected) {
                            this.selectedReplay = undefined;
                            this.loadAttempt = undefined;
                            this.replayDetailsTask?.cancel();
                            this.replayDetailsTask = undefined;
                        }
                        this.form?.applyOptions((options: any) => {
                            options.replays = this.availableReplays;
                            options.selectedReplay = this.selectedReplay;
                            if (removedSelected) options.selectedReplayDetails = undefined;
                        });
                        this.updateSidebarButtons();
                        // A prior import/keep operation may have completed
                        // while its list read was pending. Read the actual new
                        // manifest rather than losing those unrelated rows.
                        await this.reloadReplayRows(view!, true);
                    }
                    catch (error: any) {
                        if (isCurrent()) {
                            const message = deleted
                                ? this.strings!.get("GUI:ReplayListError")
                                : error instanceof StorageQuotaError
                                    ? this.strings!.get("ts:storage_quota_exceeded")
                                    : this.strings!.get("GUI:DeleteReplayError");
                            this.errorHandler!.handle(error, message, () => { });
                        }
                    }
                    finally {
                        if (isCurrent()) this.deleteAttempt = undefined;
                    }
                }
            },
            {
                label: this.strings!.get("GUI:Back"),
                isBottom: true,
                onClick: () => {
                    if (view && this.view === view) this.controller?.popScreen();
                }
            }
        ]);
    }
    private async loadSelectedReplay(): Promise<void> {
        const replay = this.selectedReplay;
        if (!replay || this.loadAttempt) return;
        const attempt = this.loadAttempt = Symbol("load-replay");
        const isCurrent = () => this.loadAttempt === attempt && this.selectedReplay === replay;
        try {
            const serialized = await this.replayManager!.loadSerializedReplay(replay);
            const replayHeader: ReplayHeader = await new Replay().parseHeader(serialized);
            if (!isCurrent()) return;
            if (replayHeader.engineVersion !== this.engineVersion) {
                if (!this.clientVersions && this.oldClientsBaseUrl) {
                    this.messageBoxApi!.show(this.strings!.get("GUI:LoadingEx"));
                    try {
                        const loader = new ResourceLoader(this.oldClientsBaseUrl);
                        const versions = await loader.loadJson("versions.json");
                        if (!isCurrent()) return;
                        this.clientVersions = versions;
                    } catch (error) {
                        console.warn("Couldn't download client version list", error);
                    } finally {
                        if (isCurrent()) this.messageBoxApi!.destroy();
                    }
                }
                if (!isCurrent()) return;
                const clientVersion = this.clientVersions?.[replayHeader.engineVersion];
                if (clientVersion) {
                    const confirmed = await this.messageBoxApi!.confirm(this.strings!.get("GUI:ReplayOpenOldClient", replayHeader.engineVersion), this.strings!.get("TXT_CONTINUE"), this.strings!.get("GUI:Close"));
                    if (confirmed && isCurrent()) {
                        const modQuery = this.activeMod
                            ? `?${RouteHelper.modQueryStringName}=${this.activeMod}`
                            : "";
                        window.open(`${this.oldClientsBaseUrl}v${clientVersion}/${modQuery}#/replay/${replay.id}`, "_blank");
                    }
                } else {
                    this.messageBoxApi!.show(this.strings!.get("GUI:ReplayVersionMismatch", replayHeader.engineVersion), this.strings!.get("GUI:Ok"));
                }
                return;
            }
            const opts = JSON.parse(replayHeader.gameOptsSerialized);
            const preparedSkirmish = isPreparedOfflineSkirmishReplayOpts(opts);
            if (hasSkirmishReplayContentMarker(opts) && !preparedSkirmish) {
                throw new Error("Invalid offline skirmish replay content marker");
            }
            const preparedLan = canonicalLanReplaySeed(opts, replayHeader.gameTimestamp) !== undefined;
            const preparedIdentity = preparedLan ? await Engine.prepareLanMatchContentIdentity()
                : isOfflineSoloCampaignReplayOpts(opts) || preparedSkirmish
                    ? await Engine.prepareCampaignReplayContentIdentity()
                    : this.engineModHash;
            const currentIdentity=Engine.resolveOrdinaryNavalAiReplayIdentity(preparedIdentity,opts);
            if (!isCurrent()) return;
            if (!currentIdentity || replayHeader.modHash !== currentIdentity) {
                this.messageBoxApi!.show(this.strings!.get("GUI:ReplayModMismatch"), this.strings!.get("GUI:Ok"));
                return;
            }
            const loadedReplay = await this.replayManager!.loadReplay(replay);
            if (!isCurrent()) return;
            assertNoActiveStockCampaignPaidAiDemandSnapshot(undefined,loadedReplay.worldState);
            // Ensure the actual record is still the one whose header and
            // identity were checked; editing/replacing a replay during a
            // deferred content mount must not bypass admission.
            if (loadedReplay.engineVersion !== replayHeader.engineVersion ||
                loadedReplay.modHash !== replayHeader.modHash ||
                JSON.stringify(loadedReplay.gameOpts) !== JSON.stringify(opts)) {
                throw new Error("Replay changed during preparation");
            }
            if (preparedLan) {
                if (loadedReplay.gameTimestamp !== replayHeader.gameTimestamp || loadedReplay.gameId !== replayHeader.gameId) {
                    throw new Error("LAN replay changed during preparation");
                }
                canonicalLanReplayHistory(loadedReplay);
            }
            this.rootController!.goToScreen(ScreenType.Replay, { replay: loadedReplay });
        } catch (error: any) {
            if (isCurrent()) this.errorHandler!.handle(error, this.strings!.get("GUI:ReplayError"), () => {});
        } finally {
            if (this.loadAttempt === attempt) this.loadAttempt = undefined;
        }
    }
    private showKeepReplayBox(defaultName: string, onSubmit: (name: string) => void): void {
        const [component] = this.jsxRenderer!.render(jsx(HtmlView, {
            component: KeepReplayBox,
            props: {
                defaultName,
                strings: this.strings,
                onSubmit: (name: string) => {
                    onSubmit(name);
                    component.destroy();
                },
                onDismiss: () => {
                    component.destroy();
                },
                viewport: this.uiScene!.viewport
            }
        }));
        this.uiScene!.add(component);
        this.disposables.add(component, () => this.uiScene!.remove(component));
    }
    private async exportCurrentReplay(view: symbol, replay: ReplayMeta): Promise<void> {
        const attempt = this.exportAttempt = Symbol("export-replay");
        const isCurrent = () => this.view === view && this.exportAttempt === attempt &&
            this.selectedReplay === replay && this.availableReplays.includes(replay);
        if (!isCurrent()) return;
        try {
            const serialized = await this.replayManager!.loadSerializedReplay(replay);
            if (!isCurrent()) return;
            const blob = new Blob([serialized], { type: "application/octet-stream" });
            const url = URL.createObjectURL(blob);
            let link: HTMLAnchorElement | undefined;
            let retained = false;
            try {
                link = document.createElement("a");
                link.setAttribute("href", url);
                link.setAttribute("download", replay.name + Replay.extension);
                document.body.appendChild(link);
                link.click();
                // Only a successful, still-current export may replace the
                // previous view-owned URL.
                if (isCurrent()) {
                    const previous = this.currentReplayUrl;
                    this.currentReplayUrl = url;
                    retained = true;
                    if (previous) URL.revokeObjectURL(previous);
                }
            }
            finally {
                try { link?.remove(); }
                finally { if (!retained) URL.revokeObjectURL(url); }
            }
        }
        catch (error: any) {
            if (isCurrent()) this.errorHandler!.handle(error, this.strings!.get("GUI:ReplayError"), () => { });
        }
        finally {
            if (this.exportAttempt === attempt) this.exportAttempt = undefined;
        }
    }
    private getSelectedReplayMeta(): ReplayMeta | undefined {
        if (!this.selectedReplay)
            return undefined;
        return this.availableReplays.find(replay => replay === this.selectedReplay);
    }
    private releaseView(): void {
        this.view = undefined;
        this.deleteAttempt = undefined;
        this.exportAttempt = undefined;
        this.listRefresh = undefined;
        this.loadAttempt = undefined;
        this.selectedReplay = undefined;
        if (this.currentReplayUrl) {
            URL.revokeObjectURL(this.currentReplayUrl);
            this.currentReplayUrl = undefined;
        }
        this.clientVersions = undefined;
        this.availableReplays = [];
        this.form = undefined;
        this.messageBoxApi?.destroy();
        this.disposables.dispose();
        this.replayDetailsTask?.cancel();
        this.replayDetailsTask = undefined;
    }
    async onLeave(): Promise<void> {
        this.releaseView();
        this.controller?.setMainComponent();
        await this.controller?.hideSidebarButtons();
    }
    async onStack(): Promise<void> {
        await this.onLeave();
    }
    onUnstack(): Promise<void> {
        return this.onEnter();
    }
    destroy(): void {
        if (this.view) this.releaseView();
    }
    private loadReplayDetails(replay: ReplayMeta): void {
        const view = this.view;
        const isCurrent = () => this.view === view && this.selectedReplay === replay;
        this.replayDetailsTask?.cancel();
        this.replayDetailsTask = new Task(async (cancellationToken) => {
            const serialized = await this.replayManager!.loadSerializedReplay(replay);
            const header = await new Replay().parseHeader(serialized);
            cancellationToken.throwIfCancelled();
            let gameOpts: GameOpts | undefined;
            let durationSeconds: number | undefined;
            if (header.engineVersion === this.engineVersion) {
                const replayInstance = new Replay();
                const content = typeof serialized === "string"
                    ? serialized
                    : await serialized.text();
                replayInstance.unserialize(content, replay);
                cancellationToken.throwIfCancelled();
                gameOpts = replayInstance.gameOpts;
                durationSeconds = Math.floor(replayInstance.endTick / GameSpeed.BASE_TICKS_PER_SECOND);
            }
            else {
                try {
                    gameOpts = new Parser().parseOptions(header.gameOptsSerialized);
                }
                catch (error) {
                    console.warn("Replay couldn't be parsed", error);
                }
            }
            let players: Array<{
                name: string;
                color: string;
            }> | undefined;
            if (gameOpts) {
                const seedTimestamp = header.engineVersion === this.engineVersion
                    ? replaySeedTimestamp(header.gameId, header.gameTimestamp, gameOpts) : header.gameTimestamp;
                const randomGen = GameOptRandomGen.factory(header.gameId, seedTimestamp);
                const generatedColors = randomGen.generateColors(gameOpts as any);
                const availableColors = this.getAvailablePlayerColors();
                players = gameOpts.humanPlayers
                    .filter(player => player.countryId !== OBS_COUNTRY_ID)
                    .map(player => ({
                    name: player.name,
                    color: availableColors[generatedColors.get(player) ?? player.colorId]
                }));
            }
            const details: ReplayDetails = {
                gameId: header.gameId,
                gameTimestamp: header.gameTimestamp,
                engineVersion: header.engineVersion,
                durationSeconds,
                mapName: gameOpts?.mapTitle,
                players
            };
            if (isCurrent()) this.form?.applyOptions((options: any) => {
                options.selectedReplayDetails = details;
            });
        });
        this.replayDetailsTask.start().catch((error: any) => {
            if (isCurrent() && !(error instanceof OperationCanceledError)) {
                console.error(error);
            }
        });
    }
    private getAvailablePlayerColors(): string[] {
        return [...this.rules!.getMultiplayerColors().values()].map((color: any) => color.asHexString());
    }
    private handleError(error: any, message: string, view: symbol): void {
        this.errorHandler!.handle(error, message, () => {
            if (this.view === view) this.rootController!.goToScreen(ScreenType.MainMenuRoot);
        });
    }
}
