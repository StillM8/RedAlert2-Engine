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
    private deleteAttempt?: symbol;
    constructor(private rootController: any, private strings: any, private jsxRenderer: any, private errorHandler: any, private messageBoxApi: any, private replayManager: any) {
        super();
        this.title = this.strings?.get('GUI:LoadGame') || 'Load Game';
    }
    private handleSelectSave(view: symbol, save: SaveMeta, doubleClick?: boolean): void {
        // React callbacks carry the exact rendered row and view. A removed or
        // replaced row (even with the same ID) cannot select/load a newer view.
        if (this.view !== view || !this.availableSaves.includes(save)) return;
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
        const view = this.view = Symbol('save-view');
        this.deleteAttempt = undefined;
        this.loadAttempt = undefined;
        this.selectedSave = undefined;
        this.availableSaves = [];
        this.form = undefined;
        this.controller?.toggleMainVideo(false);
        this.controller?.setMainComponent(this.jsxRenderer.render(jsx(HtmlView, {
            innerRef: (ref: any) => { if (this.view === view) this.form = ref; },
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
            if (this.view !== view) return;
            this.availableSaves = allReplays
                .filter((entry: SaveMeta) => entry.name.startsWith(SAVE_PREFIX))
                .map((entry: SaveMeta) => ({ ...entry, name: entry.name }));
        }
        catch (error: any) {
            if (this.view === view) this.errorHandler.handle(error, this.strings.get('GUI:ReplayListError'), () => {
                if (this.view === view) this.controller?.goToScreen(MainMenuScreenType.Home);
            });
            return;
        }
        this.selectedSave = this.availableSaves[0];
        this.form?.applyOptions((options: any) => {
            options.replays = this.availableSaves;
            options.selectedReplay = this.selectedSave;
        });
        this.updateSidebarButtons();
        this.controller?.showSidebarButtons();
    }
    private updateSidebarButtons(): void {
        const view = this.view;
        const saveForDelete = this.selectedSave;
        this.controller?.setSidebarButtons([
            {
                label: this.strings.get('GUI:LoadGame') || 'Load Game',
                disabled: !this.selectedSave,
                onClick: () => {
                    if (view && this.view === view && saveForDelete && this.selectedSave === saveForDelete) return this.loadSelectedSave();
                },
            },
            {
                label: this.strings.get('GUI:DeleteReplay') || 'Delete',
                disabled: !this.selectedSave,
                onClick: async () => {
                    const save = saveForDelete;
                    if (!view || this.view !== view || !save || this.selectedSave !== save || this.deleteAttempt) return;
                    const attempt = this.deleteAttempt = Symbol('delete-save');
                    const isCurrent = () => this.view === view && this.deleteAttempt === attempt;
                    try {
                        const confirmed = await this.messageBoxApi.confirm(this.strings.get('GUI:ConfirmDeleteReplay', save.name), this.strings.get('GUI:Ok'), this.strings.get('GUI:Cancel'));
                        // A confirmation which resolves after leaving is stale.
                        // Once admitted, only the explicitly confirmed ID is deleted.
                        if (!confirmed || !isCurrent()) return;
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
                onClick: () => {
                    if (view && this.view === view) this.controller?.goToScreen(MainMenuScreenType.Home);
                },
            },
        ]);
    }
    private async loadSelectedSave(): Promise<void> {
        const save = this.selectedSave;
        if (!save || this.loadAttempt) {
            return;
        }
        // Mounting deferred content can take time. A selected save must not
        // start a game after the player leaves or selects a different save.
        const attempt = this.loadAttempt = Symbol('load-save');
        const isCurrent = () => this.loadAttempt === attempt && this.selectedSave === save;
        try {
            // ReplayManager parses the real serialized Replay once. These
            // fields come from its binary header, not the editable list name
            // or a manifest entry that might refer to different bytes.
            const replay = await this.replayManager.loadReplay(save);
            if (!isCurrent()) return;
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
            this.rootController.goToScreen(ScreenType.Game, {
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
        }
    }
    private invalidateView(): void {
        this.view = undefined;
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
        this.destroy();
        this.controller?.setMainComponent();
        await this.controller?.hideSidebarButtons();
    }
}
