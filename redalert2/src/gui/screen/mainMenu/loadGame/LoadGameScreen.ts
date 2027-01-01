import {assertNoActiveStockCampaignPaidAiDemandSnapshot} from "@/game/state/StockCampaignPaidAiDemandPreflight";
import { jsx } from '@/gui/jsx/jsx';
import { HtmlView } from '@/gui/jsx/HtmlView';
import { ReplaySel } from '@/gui/screen/replay/ReplaySel';
import { ScreenType, MainMenuScreenType } from '@/gui/screen/ScreenType';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { MainMenuScreen } from '@/gui/screen/mainMenu/MainMenuScreen';
import { MainMenuRoute } from '@/gui/screen/mainMenu/MainMenuRoute';
import { Engine } from '@/engine/Engine';
import { isOfflineSoloCampaignReplayOpts } from '@/game/gameopts/CampaignReplayOpts';
import { hasSkirmishReplayContentMarker, isPreparedOfflineSkirmishReplayOpts } from '@/game/gameopts/SkirmishReplayOpts';
import { hasLanCanonicalHashMarker } from "@/game/gameopts/LanCanonicalHashPolicy";
import { version as appVersion } from '@/version';

interface SaveMeta {
    id: string;
    name: string;
    timestamp: number;
    keep?: boolean;
}

const SAVE_PREFIX = '[SAVE] ';

/**
 * Mid-match save selection. Saves are stored through the replay system (a
 * save is the action log up to the saved tick); loading resimulates the
 * recorded ticks and hands control back to the player.
 */
export class LoadGameScreen extends MainMenuScreen {
    declare public title: string;
    private disposables = new CompositeDisposable();
    private availableSaves: SaveMeta[] = [];
    private selectedSave?: SaveMeta;
    private form?: any;
    private loadAttempt?: symbol;
    private view?: symbol;
    private viewGeneration = 0;
    private navigationAttempt?: symbol;
    private deleteAttempt?: symbol;
    constructor(private rootController: any, private strings: any, private jsxRenderer: any, private errorHandler: any, private messageBoxApi: any, private replayManager: any) {
        super();
        this.title = this.strings?.get('GUI:LoadGame') || 'Load Game';
    }
    private handleSelectSave(view: symbol, save: SaveMeta, doubleClick?: boolean): void {
        // React callbacks carry the exact rendered row and view. A removed or
        // replaced row (even with the same ID) cannot select/load a newer view.
        if (this.view !== view || this.navigationAttempt || !this.availableSaves.includes(save)) return;
        if (save !== this.selectedSave) {
            this.loadAttempt = undefined;
        }
        this.selectedSave = save;
        this.updateSidebarButtons();
        this.form?.applyOptions((options: any) => {
            options.selectedReplay = save;
            options.selectedReplayDetails = undefined;
        });
        if (doubleClick) {
            this.loadSelectedSave();
        }
    }
    async onEnter(): Promise<void> {
        await this.enterView();
    }
    private async enterView(preferredSaveId?: string, recoveryController?: any): Promise<symbol | undefined> {
        ++this.viewGeneration;
        const view = this.view = Symbol('save-view');
        const ownsView = () => this.view === view && (!recoveryController ||
            (this.controller === recoveryController && recoveryController.getCurrentScreen?.() === this));
        this.navigationAttempt = undefined;
        this.deleteAttempt = undefined;
        this.loadAttempt = undefined;
        this.selectedSave = undefined;
        this.availableSaves = [];
        this.form = undefined;
        this.controller?.toggleMainVideo(false);
        this.controller?.setMainComponent(this.jsxRenderer.render(jsx(HtmlView, {
            innerRef: (ref: any) => { if (ownsView()) this.form = ref; },
            component: ReplaySel,
            props: {
                strings: this.strings,
                replays: undefined,
                selectedReplay: undefined,
                selectedReplayDetails: undefined,
                onSelectReplay: (save: SaveMeta, doubleClick?: boolean) => this.handleSelectSave(view, save, doubleClick),
            },
        }))[0]);
        try {
            const allReplays = await this.replayManager.loadList(true);
            if (!ownsView()) return;
            this.availableSaves = allReplays
                .filter((entry: SaveMeta) => entry.name.startsWith(SAVE_PREFIX))
                .map((entry: SaveMeta) => ({ ...entry, name: entry.name }));
        }
        catch (error: any) {
            if (ownsView()) {
                // Even if refreshing the index fails after a refused leave,
                // provide a fresh Back button instead of an empty dead menu.
                if (recoveryController) {
                    this.updateSidebarButtons();
                    this.controller?.showSidebarButtons();
                    recoveryController.setSidebarTitle?.(this.title);
                }
                this.errorHandler.handle(error, this.strings.get('GUI:ReplayListError'), () => {
                    if (!recoveryController && ownsView()) this.controller?.goToScreen(MainMenuScreenType.Home);
                });
            }
            return;
        }
        this.selectedSave = this.availableSaves.find(entry => entry.id === preferredSaveId) ?? this.availableSaves[0];
        this.form?.applyOptions((options: any) => {
            options.replays = this.availableSaves;
            options.selectedReplay = this.selectedSave;
        });
        this.updateSidebarButtons();
        this.controller?.showSidebarButtons();
        return view;
    }
    private updateSidebarButtons(): void {
        const view = this.view;
        const saveForDelete = this.selectedSave;
        this.controller?.setSidebarButtons([
            {
                label: this.strings.get('GUI:LoadGame') || 'Load Game',
                disabled: !this.selectedSave || !!this.navigationAttempt,
                onClick: () => {
                    if (view && this.view === view && !this.navigationAttempt && saveForDelete && this.selectedSave === saveForDelete) return this.loadSelectedSave();
                },
            },
            {
                label: this.strings.get('GUI:DeleteReplay') || 'Delete',
                disabled: !this.selectedSave || !!this.navigationAttempt,
                onClick: async () => {
                    const save = saveForDelete;
                    if (!view || this.view !== view || this.navigationAttempt || !save || this.selectedSave !== save || this.deleteAttempt) return;
                    const attempt = this.deleteAttempt = Symbol('delete-save');
                    const isCurrent = () => this.view === view && this.deleteAttempt === attempt;
                    try {
                        const confirmed = await this.messageBoxApi.confirm(this.strings.get('GUI:ConfirmDeleteReplay', save.name), this.strings.get('GUI:Ok'), this.strings.get('GUI:Cancel'));
                        // A confirmation which resolves after leaving is stale.
                        // Once admitted, only the explicitly confirmed ID is deleted.
                        if (!confirmed || !isCurrent() || this.navigationAttempt) return;
                        await this.replayManager.deleteReplay(save);
                        if (!isCurrent()) return;
                        this.availableSaves = this.availableSaves.filter(entry => entry.id !== save.id);
                        if (this.selectedSave?.id === save.id) {
                            this.selectedSave = undefined;
                            this.loadAttempt = undefined;
                        }
                        this.form?.applyOptions((options: any) => {
                            options.replays = this.availableSaves;
                            options.selectedReplay = this.selectedSave;
                            options.selectedReplayDetails = undefined;
                        });
                        this.updateSidebarButtons();
                    }
                    catch (error: any) {
                        if (isCurrent()) this.errorHandler.handle(error, this.strings.get('GUI:DeleteReplayError'), () => { });
                    }
                    finally {
                        if (isCurrent()) this.deleteAttempt = undefined;
                    }
                },
            },
            {
                label: this.strings.get('GUI:Back'),
                isBottom: true,
                disabled: !!this.navigationAttempt,
                onClick: async () => {
                    if (!view || this.view !== view || this.navigationAttempt) return;
                    this.loadAttempt = undefined;
                    const controller = this.controller;
                    const attempt = this.navigationAttempt = Symbol('back-save');
                    try {
                        await this.navigate(controller, MainMenuScreenType.Home);
                    }
                    catch (error) {
                        if (this.view === view && this.controller === controller && this.navigationAttempt === attempt) {
                            this.errorHandler.handle(error, this.strings.get('GUI:ReplayError'), () => {});
                        }
                    }
                    finally {
                        if (this.navigationAttempt === attempt) this.navigationAttempt = undefined;
                    }
                },
            },
        ]);
    }
    private navigate(controller: any, screenType: number, params?: any): void | Promise<void> {
        // Real controllers own a promise-bearing transition. Retain the
        // legacy injected controller compatibility used by admission fixtures.
        if (typeof controller?.goToScreenBlocking === 'function') return controller.goToScreenBlocking(screenType, params);
        if (typeof controller?.goToScreen === 'function') return controller.goToScreen(screenType, params);
        throw new Error('Save navigation controller unavailable');
    }
    private async loadSelectedSave(): Promise<void> {
        const save = this.selectedSave;
        const view = this.view;
        if (!save || this.loadAttempt || this.navigationAttempt) {
            return;
        }
        // Mounting deferred content can take time. A selected save must not
        // start a game after the player leaves or selects a different save.
        const attempt = this.loadAttempt = Symbol('load-save');
        const isCurrent = () => this.view === view && this.loadAttempt === attempt && this.selectedSave === save;
        try {
            // ReplayManager parses the real serialized Replay once. These
            // fields come from its binary header, not the editable list name
            // or a manifest entry that might refer to different bytes.
            const replay = await this.replayManager.loadReplay(save);
            if (!isCurrent()) return;
            assertNoActiveStockCampaignPaidAiDemandSnapshot(undefined,replay.worldState);
            if (typeof replay?.engineVersion !== 'string' || !replay.engineVersion.trim() ||
                typeof replay.modHash !== 'string' || !replay.modHash.trim()) {
                throw new Error('Save has no valid engine/content identity');
            }
            // GameScreen records the full app version. Engine.getVersion()
            // is only the major/minor input to the content fingerprint and
            // is insufficient to identify a compatible save format/runtime.
            if (replay.engineVersion !== appVersion) {
                this.messageBoxApi.show(this.strings.get('GUI:ReplayVersionMismatch', replay.engineVersion), this.strings.get('GUI:Ok'));
                return;
            }
            // The menu's initial hash can change when deferred archives are
            // mounted. Compare the identity of the prepared match graph,
            // never a stale menu-only hash or a bare historical CRC.
            let currentIdentity: string;
            if (hasLanCanonicalHashMarker(replay.gameOpts)) throw new Error("Canonical LAN replays are not solo saves");
            const preparedSkirmish = isPreparedOfflineSkirmishReplayOpts(replay.gameOpts);
            if (hasSkirmishReplayContentMarker(replay.gameOpts) && !preparedSkirmish) {
                throw new Error('Invalid offline skirmish replay content marker');
            }
            if (isOfflineSoloCampaignReplayOpts(replay.gameOpts) || preparedSkirmish) {
                currentIdentity = await Engine.prepareCampaignReplayContentIdentity();
            } else {
                await Engine.prepareMatchContent();
                if (!isCurrent()) return;
                currentIdentity = Engine.getContentIdentity();
            }
            if (!isCurrent()) return;
            if (typeof currentIdentity !== 'string' || !currentIdentity.trim()) {
                throw new Error('Current match content identity unavailable');
            }
            currentIdentity=Engine.resolveOrdinaryNavalAiReplayIdentity(currentIdentity,replay.gameOpts);
            if (replay.modHash !== currentIdentity) {
                this.messageBoxApi.show(this.strings.get('GUI:ReplayModMismatch'), this.strings.get('GUI:Ok'));
                return;
            }
            const playerName = replay.gameOpts?.humanPlayers?.[0]?.name;
            if (!playerName) {
                throw new Error('Save has no human player');
            }
            // The selected save owns the admission until the actual root
            // transition settles; a second click or selection cannot launch
            // another game while leaving this menu.
            this.navigationAttempt = attempt;
            await this.navigate(this.rootController, ScreenType.Game, {
                create: true,
                gameId: replay.gameId,
                timestamp: replay.gameTimestamp * 1000,
                playerName,
                gameOpts: replay.gameOpts,
                singlePlayer: true,
                tournament: false,
                mapTransfer: false,
                createPrivateGame: false,
                gservUrl: '',
                resumeReplay: replay,
                returnTo: new MainMenuRoute(MainMenuScreenType.Home, {}),
            });
        }
        catch (error: any) {
            if (isCurrent()) {
                this.errorHandler.handle(error, this.strings.get('GUI:ReplayError'), () => { });
            }
        }
        finally {
            if (this.loadAttempt === attempt) {
                this.loadAttempt = undefined;
            }
            if (this.navigationAttempt === attempt) this.navigationAttempt = undefined;
        }
    }
    private invalidateView(): void {
        ++this.viewGeneration;
        this.view = undefined;
        this.navigationAttempt = undefined;
        this.deleteAttempt = undefined;
        this.loadAttempt = undefined;
    }
    destroy(): void {
        this.invalidateView();
        this.selectedSave = undefined;
        this.availableSaves = [];
        this.form = undefined;
        this.disposables.dispose();
    }
    async onLeave(): Promise<void> {
        const view = this.view, preferredSaveId = this.selectedSave?.id, controller = this.controller;
        this.destroy();
        const generation = this.viewGeneration;
        controller?.setMainComponent();
        try {
            await controller?.hideSidebarButtons();
        }
        catch (error) {
            // The real MainMenuController has cleared the component/title,
            // but its current screen is unchanged if leaving rejects. Restore
            // only that still-live Load Game screen, with a fresh list/view
            // and fresh row identities; departed controls remain invalid.
            if (view && this.viewGeneration === generation && this.controller === controller &&
                controller?.getCurrentScreen?.() === this) {
                const restored = await this.enterView(preferredSaveId, controller);
                if (restored && this.view === restored && this.controller === controller &&
                    controller.getCurrentScreen?.() === this) {
                    controller.setSidebarTitle?.(this.title);
                    this.errorHandler.handle(error, this.strings.get('GUI:ReplayError'), () => {});
                }
            }
            throw error;
        }
    }
}
