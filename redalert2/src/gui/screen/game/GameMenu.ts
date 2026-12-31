import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { GameMenuController } from '@/gui/screen/game/gameMenu/GameMenuController';
import { ScreenType } from '@/gui/screen/game/gameMenu/ScreenType';
import { EventDispatcher } from '@/util/event';
import { Engine } from '@/engine/Engine';
import { CampaignCatalogService } from '@/campaign/CampaignService';
import { resolveCampaignGeneralBriefing } from '@/campaign/CampaignLoadingBriefing';
import type { CampaignMissionDefinition } from '@/campaign/CampaignTypes';

type MenuAction = 'cancel' | 'save' | 'observe' | 'quit';
interface MenuSession {
    controller: GameMenuController;
    phase: 'opening' | 'active' | 'closing' | 'quitting';
}
export class GameMenu {
    private _onOpen = new EventDispatcher<GameMenu, void>();
    private _onQuit = new EventDispatcher<GameMenu, void>();
    private _onObserve = new EventDispatcher<GameMenu, void>();
    private _onCancel = new EventDispatcher<GameMenu, void>();
    private _onSave = new EventDispatcher<GameMenu, void>();
    private _onToggleAlliance = new EventDispatcher<GameMenu, any>();
    private _onSendMessage = new EventDispatcher<GameMenu, any>();
    private disposables = new CompositeDisposable();
    private hudDisposables = new CompositeDisposable();
    private controller?: GameMenuController;
    private session?: MenuSession;
    private briefingMissionCache?: {scenario: string; mission?: CampaignMissionDefinition};
    get onOpen() {
        return this._onOpen.asEvent();
    }
    get onQuit() {
        return this._onQuit.asEvent();
    }
    get onObserve() {
        return this._onObserve.asEvent();
    }
    get onCancel() {
        return this._onCancel.asEvent();
    }
    get onSave() {
        return this._onSave.asEvent();
    }
    get onToggleAlliance() {
        return this._onToggleAlliance.asEvent();
    }
    get onSendMessage() {
        return this._onSendMessage.asEvent();
    }
    constructor(private screens: Map<number, any>, private game: any, private localPlayer: any, private chatHistory: any, private gservCon?: any, private isSinglePlayer: boolean = false, private isTournament: boolean = false) { }
    init(hud: any): void {
        const controller = this.controller = new GameMenuController(hud);
        for (const [screenType, screen] of this.screens) {
            screen.setController?.(controller);
            controller.addScreen(screenType, screen);
        }
        this.disposables.add(controller, () => (this.controller = undefined));
        this.bindHudEvents(hud);
    }
    private owns(session: MenuSession): boolean {
        return this.session === session && this.controller === session.controller;
    }
    private beginSession(): MenuSession | undefined {
        if (!this.controller || this.session) return;
        const session: MenuSession = {controller: this.controller, phase: 'opening'};
        this.session = session;
        try {
            this._onOpen.dispatch(this);
            return session;
        }
        catch (error) {
            console.error('[GameMenu] Unable to pause for menu:', error);
            if (this.owns(session)) this.dispatchClosedAction(session, 'cancel');
            return undefined;
        }
    }
    private async showSession(session: MenuSession, screenType: ScreenType, params: any): Promise<void> {
        if (!this.owns(session)) return;
        try {
            await session.controller.openSession(session, screenType, params);
            if (this.owns(session)) session.phase = 'active';
        }
        catch (error) {
            console.error('[GameMenu] Unable to open menu:', error);
            if (!this.owns(session)) return;
            // onOpen has already paused input. If a partly opened screen
            // exists, unwind it before releasing the pause.
            session.phase = 'active';
            if (session.controller.getCurrentScreen()) this.requestAction(session, 'cancel');
            else this.dispatchClosedAction(session, 'cancel');
        }
    }
    private requestAction(session: MenuSession, action: MenuAction, screens?: ScreenType[]): void {
        if (!this.owns(session) || session.phase !== 'active' || !session.controller.canAdmitAction(session)) return;
        if (screens && !screens.includes(session.controller.getCurrentScreenType() as ScreenType)) return;
        // Claim before the async close starts. Every callback from the same
        // menu (including a retained rendered button) now sees it closing.
        session.phase = 'closing';
        void this.closeSession(session, action);
    }
    private async closeSession(session: MenuSession, action: MenuAction): Promise<void> {
        try {
            await session.controller.close(session);
        }
        catch (error) {
            console.error('[GameMenu] Unable to close menu:', error);
            if (!this.owns(session)) return;
            if (session.controller.getCurrentScreen()) {
                // The live menu is still there. A new choice can retry
                // safely, without having admitted any gameplay action.
                session.phase = 'active';
            }
            else {
                // The menu is gone despite the rejection. Release the pause,
                // but do not claim that Save, Observe or Quit was admitted.
                this.dispatchClosedAction(session, 'cancel');
            }
            return;
        }
        if (this.owns(session)) this.dispatchClosedAction(session, action);
    }
    private dispatchClosedAction(session: MenuSession, action: MenuAction): void {
        if (!this.owns(session)) return;
        // Quit listeners may take time (e.g. the Score transition). Prevent a
        // new pause/open or another Quit during that terminal interval.
        session.phase = action === 'quit' ? 'quitting' : 'closing';
        session.controller.releaseSession(session);
        try {
            if (action === 'quit') this._onQuit.dispatch(this);
            else if (action === 'observe') this._onObserve.dispatch(this);
            else {
                // Existing GameScreen Save contract: release the pause first,
                // then construct the checkpoint, once, in this same session.
                this._onCancel.dispatch(this);
                if (action === 'save' && this.owns(session)) this._onSave.dispatch(this);
            }
        }
        catch (error) {
            console.error('[GameMenu] Menu action failed:', error);
        }
        finally {
            if (action !== 'quit' && this.owns(session)) this.session = undefined;
        }
    }
    open(): void {
        if (!this.controller || this.session) return;
        const missionBriefing = this.screens.has(ScreenType.MissionBriefing)
            ? resolveCampaignGeneralBriefing(this.game, this.localPlayer, this.isSinglePlayer,
                scenario => this.getBriefingMission(scenario))
            : undefined;
        const session = this.beginSession();
        if (!session) return;
        void this.showSession(session, ScreenType.Home, {
            missionBriefing: missionBriefing === undefined ? undefined : {
                mapTitle: this.game.gameOpts.mapTitle || this.game.gameOpts.mapName,
                mapName: this.game.gameOpts.mapName,
                text: missionBriefing,
            },
            observeAllowed: !(this.isTournament ||
                this.isSinglePlayer ||
                this.localPlayer === undefined ||
                this.localPlayer.isObserver ||
                this.localPlayer.defeated),
            onQuit: () => this.requestAction(session, 'quit', [ScreenType.QuitConfirm]),
            onObserve: () => this.requestAction(session, 'observe', [ScreenType.QuitConfirm]),
            onCancel: () => this.requestAction(session, 'cancel', [ScreenType.Home, ScreenType.QuitConfirm]),
            onSave: this.isSinglePlayer
                ? () => this.requestAction(session, 'save', [ScreenType.Home])
                : undefined
        });
    }
    private getBriefingMission(scenario: string): CampaignMissionDefinition | undefined {
        // The selected content is fixed for this live GameMenu instance.
        // Reopening pause must not repeatedly parse every active CSF table.
        if (this.briefingMissionCache?.scenario !== scenario)
            this.briefingMissionCache = {scenario, mission: new CampaignCatalogService(Engine.vfs, Engine.getActiveProfile()).getGeneralMission(scenario)};
        return this.briefingMissionCache.mission;
    }
    close(): void {
        const session = this.session;
        if (session?.controller.getCurrentScreen()) this.requestAction(session, 'cancel');
    }
    openDiplo(): void {
        const session = this.beginSession();
        if (!session) return;
        void this.showSession(session, ScreenType.Diplo, {
            game: this.game,
            localPlayer: this.localPlayer,
            isSinglePlayer: this.isSinglePlayer,
            chatHistory: this.chatHistory,
            gservCon: this.gservCon,
            onToggleAlliance: (player: any, enabled: boolean) => {
                if (this.owns(session) && session.phase === 'active') this._onToggleAlliance.dispatch(player, enabled);
            },
            onSendMessage: (message: any) => {
                if (this.owns(session) && session.phase === 'active') this._onSendMessage.dispatch(this, message);
            },
            onCancel: () => this.requestAction(session, 'cancel', [ScreenType.Diplo])
        });
    }
    openConnectionInfo(combatants: any, gservCon: any, chatNetHandler: any): void {
        const session = this.beginSession();
        if (!session) return;
        void this.showSession(session, ScreenType.ConnectionInfo, {
            players: combatants,
            localPlayer: this.localPlayer,
            chatHistory: this.chatHistory,
            gservCon: gservCon,
            chatNetHandler: chatNetHandler,
            onQuit: () => this.requestAction(session, 'quit', [ScreenType.QuitConfirm])
        });
    }
    handleHudChange(hud: any): void {
        if (!this.controller)
            return;
        this.controller.setHud(hud);
        this.bindHudEvents(hud);
        this.controller.rerenderCurrentScreen();
    }
    getCurrentScreen(): any {
        return this.controller?.getCurrentScreen();
    }
    dispose(): void {
        this.session = undefined;
        this.hudDisposables.dispose();
        this.disposables.dispose();
    }
    private bindHudEvents(hud: any): void {
        this.hudDisposables.dispose();
        const onOptions = () => this.open();
        const onDiplo = () => this.openDiplo();
        hud.onOptButtonClick.subscribe(onOptions);
        hud.onDiploButtonClick.subscribe(onDiplo);
        this.hudDisposables.add(
            () => hud.onOptButtonClick.unsubscribe(onOptions),
            () => hud.onDiploButtonClick.unsubscribe(onDiplo),
        );
    }
}
