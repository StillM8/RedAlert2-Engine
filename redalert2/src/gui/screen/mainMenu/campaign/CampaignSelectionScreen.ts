import { ChannelType } from "@/engine/sound/ChannelType";
import { MusicType } from "@/engine/sound/Music";
import { Engine } from "@/engine/Engine";
import { CampaignCatalogService } from "@/campaign/CampaignService";
import { createCampaignSession, DefaultCampaignSession } from "@/campaign/CampaignSession";
import { campaignLaunchToGameScreenParams } from "@/campaign/CampaignLaunch";
import type {
    CampaignCatalog,
    CampaignDefinition,
    CampaignDifficultyValue,
    CampaignLaunch,
    CampaignStringResolver,
} from "@/campaign/CampaignTypes";
import { HtmlView } from "@/gui/jsx/HtmlView";
import { jsx } from "@/gui/jsx/jsx";
import { MainMenuScreen } from "@/gui/screen/mainMenu/MainMenuScreen";
import { MainMenuScreenType, ScreenType } from "@/gui/screen/ScreenType";
import type { ErrorHandler } from "@/ErrorHandler";
import { CampaignSelection } from "./CampaignSelection";
import type { CampaignSelectionRouteParams } from "./CampaignRoute";

interface CampaignSelectionJsxRenderer {
    render(element: any): any[];
}

interface CampaignSelectionRootController {
    goToScreen(screenType: ScreenType, params?: any): void;
    goToScreenBlocking?(screenType: ScreenType, params?: any): Promise<void>;
}

interface CampaignSelectionSound {
    play(key: string, channel: ChannelType): unknown;
}

export interface CampaignSelectionScreenOptions {
    catalog?: CampaignCatalog;
    service?: CampaignCatalogService;
    errorHandler?: Pick<ErrorHandler, "handle">;
}

export class CampaignSelectionScreen extends MainMenuScreen {
    public readonly musicType: MusicType = MusicType.Intro;
    private catalog?: CampaignCatalog;
    private session?: DefaultCampaignSession;
    private component?: { applyOptions?: (callback: (options: any) => void) => void };
    private returnTo?: unknown;
    private lastLaunch?: CampaignLaunch;
    private startupId = 0;
    private navigationAttempt?: symbol;
    private navigationPromise?: Promise<void>;

    constructor(
        private readonly strings: CampaignStringResolver,
        private readonly jsxRenderer: CampaignSelectionJsxRenderer,
        private readonly rootController?: CampaignSelectionRootController,
        private readonly sound?: CampaignSelectionSound,
        private readonly options: CampaignSelectionScreenOptions = {},
    ) {
        super();
        this.title = strings.get("GUI:Campaign") || "Campaign";
    }

    async onEnter(params: CampaignSelectionRouteParams = {}): Promise<void> {
        const startupId = ++this.startupId;
        this.navigationAttempt = undefined;
        this.navigationPromise = undefined;
        this.catalog = undefined;
        this.session = undefined;
        this.component = undefined;
        this.lastLaunch = undefined;
        this.returnTo = params.returnTo;
        // MainMenuController clears the content pane before entering; clear
        // only stale sidebar actions here (also when retrying in-place).
        this.controller?.setSidebarButtons([]);
        let catalog: CampaignCatalog;
        try {
            catalog = await this.resolveCatalog(params.catalog);
        }
        catch (error) {
            // A catalog failure is not an empty catalog. Keep the native
            // menu usable, but never launch an incomplete or previous catalog.
            if (this.startupId !== startupId) return;
            this.controller?.toggleMainVideo(false);
            this.controller?.setSidebarButtons([
                {
                    label: this.strings.get("GUI:Retry") || "Retry",
                    onClick: () => {
                        if (this.startupId === startupId) return this.onEnter(params);
                    },
                },
                {
                    label: this.strings.get("GUI:Back") || "Back",
                    isBottom: true,
                    onClick: () => {
                        if (this.startupId === startupId) this.controller?.goToScreen(MainMenuScreenType.Home);
                    },
                },
            ]);
            this.controller?.showSidebarButtons();
            // Acknowledgment only dismisses the existing menu dialog. Retry
            // and Back own navigation, so an old OK cannot leave a new route.
            if (this.options.errorHandler) {
                this.options.errorHandler.handle(error, this.strings.get("GUI:CampaignLoadError"));
            }
            else {
                console.error("[CampaignSelectionScreen] Could not load campaigns:", error);
            }
            return;
        }
        if (this.startupId !== startupId) return;
        this.catalog = catalog;
        this.session = createCampaignSession(catalog);
        this.controller?.toggleMainVideo(false);
        this.renderView();
        this.refreshSidebarButtons();
        this.controller?.showSidebarButtons();
    }

    private async resolveCatalog(candidate: unknown): Promise<CampaignCatalog> {
        if (candidate && typeof candidate === "object" && Array.isArray((candidate as CampaignCatalog).campaigns)) {
            return candidate as CampaignCatalog;
        }
        if (this.options.catalog) {
            return this.options.catalog;
        }
        if (this.options.service) {
            return this.options.service.loadAsync();
        }
        return new CampaignCatalogService(
            Engine.vfs,
            Engine.getActiveProfile?.()?.id ?? "ra2",
            { strings: this.strings },
        ).loadAsync();
    }

    private renderView(): void {
        if (!this.catalog || !this.session || !this.jsxRenderer) {
            return;
        }
        const startupId = this.startupId;
        const [component] = this.jsxRenderer.render(jsx(HtmlView, {
            component: CampaignSelection,
            innerRef: (ref: any) => { if (this.startupId === startupId) this.component = ref; },
            props: {
                campaigns: this.catalog.campaigns,
                selected: this.session.selected,
                difficulty: this.session.difficulty,
                buildOffAlly: this.session.buildOffAlly,
                strings: this.strings,
                onSelect: (campaign: CampaignDefinition) => { if (this.startupId === startupId) this.selectCampaign(campaign); },
                onHover: (campaign: CampaignDefinition) => { if (this.startupId === startupId) this.playHoverSound(campaign); },
                onDifficultyChange: (difficulty: CampaignDifficultyValue) => { if (this.startupId === startupId) this.setDifficulty(difficulty); },
                onBuildOffAllyChange: (value: boolean) => { if (this.startupId === startupId) this.setBuildOffAlly(value); },
                onLaunch: () => { if (this.startupId === startupId) return this.startSelected(); },
            },
        }));
        this.component = component;
        this.controller?.setMainComponent(component);
    }

    private refreshSidebarButtons(): void {
        const startupId = this.startupId;
        this.controller?.setSidebarButtons([
            {
                label: this.strings.get("GUI:StartGame") || "Start",
                tooltip: this.strings.get("STT:CampaignLaunch") || "Launch campaign",
                disabled: !this.session?.selected || !!this.navigationAttempt,
                onClick: () => { if (this.startupId === startupId) return this.startSelected(); },
            },
            {
                label: this.strings.get("GUI:Back") || "Back",
                isBottom: true,
                disabled: !!this.navigationAttempt,
                onClick: () => {
                    if (this.startupId === startupId && !this.navigationAttempt) {
                        return this.navigate(() => this.controller?.popScreen());
                    }
                },
            },
        ]);
    }

    selectCampaign(campaign: CampaignDefinition | undefined): void {
        if (this.navigationAttempt || !this.session || !campaign) {
            return;
        }
        this.session.select(campaign);
        this.renderView();
        this.refreshSidebarButtons();
    }

    setDifficulty(difficulty: CampaignDifficultyValue): void {
        if (this.navigationAttempt) return;
        this.session?.setDifficulty(difficulty);
        this.renderView();
    }

    setBuildOffAlly(value: boolean): void {
        if (this.navigationAttempt) return;
        this.session?.setBuildOffAlly(value);
        this.renderView();
    }

    private playHoverSound(campaign: CampaignDefinition): void {
        if (!campaign.hoverSound || !this.sound) {
            return;
        }
        try {
            this.sound.play(campaign.hoverSound, ChannelType.Ui);
        }
        catch {
        }
    }

    private reportNavigationError(error: unknown): void {
        if (this.options.errorHandler) {
            this.options.errorHandler.handle(error, "Could not leave the campaign menu. Please try again.");
        } else {
            console.error("[CampaignSelectionScreen] Campaign navigation failed:", error);
        }
    }

    private navigate(task: () => void | Promise<void>): Promise<void> {
        if (this.navigationAttempt) return this.navigationPromise ?? Promise.resolve();
        const startupId = this.startupId;
        const attempt = this.navigationAttempt = Symbol("campaign-navigation");
        this.refreshSidebarButtons();
        const pending = (async () => {
            try {
                await task();
            } catch (error) {
                if (this.startupId === startupId && this.navigationAttempt === attempt) {
                    this.reportNavigationError(error);
                }
            } finally {
                if (this.startupId === startupId && this.navigationAttempt === attempt) {
                    this.navigationAttempt = undefined;
                    this.navigationPromise = undefined;
                    this.refreshSidebarButtons();
                }
            }
        })();
        this.navigationPromise = pending;
        return pending;
    }

    private startSelected(): Promise<void> | undefined {
        if (!this.launchSelected()) return;
        return this.navigationPromise;
    }

    launchSelected(): CampaignLaunch | undefined {
        if (this.navigationAttempt) return;
        const launch = this.session?.createLaunch();
        if (!launch) {
            return undefined;
        }
        this.lastLaunch = launch;
        const params = campaignLaunchToGameScreenParams(launch, { returnTo: this.returnTo });
        const root = this.rootController;
        this.navigate(() => root?.goToScreenBlocking
            ? root.goToScreenBlocking(ScreenType.Game, params)
            : root?.goToScreen(ScreenType.Game, params));
        return launch;
    }

    getLastLaunch(): CampaignLaunch | undefined {
        return this.lastLaunch;
    }

    getCatalog(): CampaignCatalog | undefined {
        return this.catalog;
    }

    private invalidateStartup(): void {
        ++this.startupId;
        this.navigationAttempt = undefined;
        this.navigationPromise = undefined;
        this.catalog = undefined;
        this.session = undefined;
        this.component = undefined;
    }

    async onLeave(): Promise<void> {
        const controller = this.controller;
        const catalog = this.catalog;
        const session = this.session;
        this.invalidateStartup();
        const generation = this.startupId;
        try {
            await controller?.hideSidebarButtons();
        } catch (error) {
            if (catalog && session && this.startupId === generation &&
                this.controller === controller && controller?.getCurrentScreen?.() === this) {
                // The controller cleared the content and title before leave.
                // Restore the exact in-memory campaign selection, but render
                // fresh callbacks so the departed controls cannot navigate.
                this.catalog = catalog;
                this.session = session;
                this.renderView();
                this.refreshSidebarButtons();
                controller.showSidebarButtons();
                controller.setSidebarTitle?.(this.title);
                this.reportNavigationError(error);
            }
            throw error;
        }
    }

    async onStack(): Promise<void> {
        await this.onLeave();
    }

    onUnstack(params?: CampaignSelectionRouteParams): Promise<void> {
        return this.onEnter(params);
    }

    destroy(): void {
        this.invalidateStartup();
    }
}
