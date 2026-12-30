import { jsx } from "@/gui/jsx/jsx";
import { HtmlView } from "@/gui/jsx/HtmlView";
import { ScoreTable } from "@/gui/screen/mainMenu/score/ScoreTable";
import { SideType } from "@/game/SideType";
import { expandAresMultiplayerScoreBars, resolveCampaignScorePresentation, resolveDefaultCampaignScoreArt, resolveMultiplayerScorePresentation, type CampaignScorePresentation, type MultiplayerScorePresentation, type SideDescriptor } from "@/extensions/ares/AresSides";
import { Engine } from "@/engine/Engine";
import { MusicType } from "@/engine/sound/Music";
import { MainMenuScreen } from "@/gui/screen/mainMenu/MainMenuScreen";
import { MainMenuRoute } from "@/gui/screen/mainMenu/MainMenuRoute";
import { MainMenuScreenType, ScreenType } from "@/gui/screen/ScreenType";
import { WolGameReportResult } from "@/network/WolGameReport";
import { Task } from "@puzzl/core/lib/async/Task";
import { OperationCanceledError } from "@puzzl/core/lib/async/cancellation/OperationCanceledError";
import { sleep } from "@puzzl/core/lib/async/sleep";
import {
    campaignLaunchToGameScreenParams,
    getCampaignLaunch,
    loadNextCampaignLaunch,
} from "@/campaign/CampaignLaunch";
import type {
    CampaignCatalog,
    CampaignLaunch,
} from "@/campaign/CampaignTypes";

interface Game {
    id: string;
    campaignResult?: any;
    getCampaignResult?: () => any;
}
interface Player {
    name?: string;
    defeated?: boolean;
    isObserver?: boolean;
    country?: {
        side: SideType;
        sideDefinition?: SideDescriptor;
    };
}
export interface ScoreScreenRoute {
    screenType: any;
    params?: any;
}
export interface ScoreScreenParams {
    game: Game;
    localPlayer: Player;
    singlePlayer: boolean;
    tournament: boolean;
    /** Player chose Abort/Quit before simulation reported an outcome. */
    aborted?: boolean;
    returnTo?: ScoreScreenRoute;
    campaignLaunch?: CampaignLaunch;
    campaign?: CampaignLaunch;
    campaignSession?: any;
    campaignState?: any;
    result?: any;
    nextScenario?: string;
    altNextScenario?: string;
    skipScore?: boolean;
    endOfGame?: boolean;
    catalog?: CampaignCatalog;
}
export interface ScoreScreenRootController {
    goToScreen(screenType: ScreenType, params?: any): void;
    goToScreenBlocking?(screenType: ScreenType, params?: any): Promise<void>;
}
export interface ScoreScreenOptions {
    catalog?: CampaignCatalog;
    catalogLoader?: () => CampaignCatalog | undefined | Promise<CampaignCatalog | undefined>;
}
interface GameReport {
    gameId: string;
    players?: any[];
}
interface WolService {
    getLastGameReport?(): GameReport | undefined;
}

function resolveScoreResult(game: any, localPlayer: any, singlePlayer: boolean, gameReport?: GameReport): WolGameReportResult | undefined {
    const reportPlayer = (gameReport as any)?.players?.find((player: any) =>
        player.name?.toLowerCase() === localPlayer?.name?.toLowerCase(),
    );
    if (reportPlayer?.resultType !== undefined) {
        return reportPlayer.resultType;
    }
    if (game.stalemateDetectTrait?.isStale?.() && game.stalemateDetectTrait.getCountdownTicks?.() === 0) {
        return WolGameReportResult.Draw;
    }
    if (localPlayer?.defeated) {
        if (!game.alliances
            ?.getAllies(localPlayer)
            ?.filter((ally: any) => !ally.isAi && !ally.defeated).length) {
            return WolGameReportResult.Loss;
        }
    }
    else if (!singlePlayer && !localPlayer?.isObserver) {
        return WolGameReportResult.Win;
    }
    else if (singlePlayer && !localPlayer?.isObserver) {
        return WolGameReportResult.Win;
    }
    return undefined;
}

function hasCampaignResult(value: any): boolean {
    if (value && typeof value === "object") {
        return ["victory", "outcome", "scripted", "nextScenario", "altNextScenario", "endOfGame", "skipScore"]
            .some((key) => key in value);
    }
    if (typeof value === "string") {
        return ["win", "won", "victory", "lose", "lost", "loss", "defeat"]
            .includes(value.trim().toLocaleLowerCase("en-US"));
    }
    return false;
}

function isCampaignContext(params: ScoreScreenParams): boolean {
    return Boolean(
        params.campaignLaunch ||
        params.campaign ||
        params.campaignSession ||
        params.campaignState ||
        hasCampaignResult(params.result) ||
        params.nextScenario ||
        params.altNextScenario ||
        params.skipScore === true ||
        params.endOfGame === true,
    );
}

function campaignResult(params: ScoreScreenParams): any {
    const candidates = [
        params.result,
        params.campaignState?.result,
        params.campaignSession?.result,
        hasCampaignResult(params.campaignState) ? params.campaignState : undefined,
        hasCampaignResult(params.campaignSession) ? params.campaignSession : undefined,
        params.game?.campaignResult,
    ];
    for (const candidate of candidates) {
        if (candidate !== undefined && candidate !== null) {
            return candidate;
        }
    }
    try {
        const result = params.game?.getCampaignResult?.();
        if (result !== undefined && result !== null) {
            return result;
        }
    }
    catch {
    }
    return undefined;
}

function resultVictory(result: any): boolean | undefined {
    if (typeof result === "boolean") {
        return result;
    }
    if (typeof result === "string") {
        const outcome = result.trim().toLocaleLowerCase("en-US");
        if (["win", "won", "victory"].includes(outcome)) {
            return true;
        }
        if (["lose", "lost", "loss", "defeat"].includes(outcome)) {
            return false;
        }
    }
    if (typeof result?.victory === "boolean") {
        return result.victory;
    }
    if (typeof result?.victory === "number") {
        return result.victory !== 0;
    }
    if (typeof result?.outcome === "string") {
        const outcome = result.outcome.toLocaleLowerCase("en-US");
        if (["win", "won", "victory"].includes(outcome)) {
            return true;
        }
        if (["lose", "lost", "loss", "defeat"].includes(outcome)) {
            return false;
        }
    }
    return undefined;
}

export function getScoreCampaignResult(params: ScoreScreenParams): any {
    return campaignResult(params);
}

export function getScoreCampaignVictory(params: ScoreScreenParams): boolean | undefined {
    const result = campaignResult(params);
    const scriptedResult = resultVictory(result);
    if (scriptedResult !== undefined) {
        return scriptedResult;
    }
    if (isCampaignContext(params)) {
        return !params.localPlayer?.defeated && !params.localPlayer?.isObserver;
    }
    return undefined;
}

/**
 * Antares' mission par time, in seconds.
 *
 * The retail campaign INI authors a `Par` value per mission; Ares compares
 * the elapsed mission time against it to pick the under-par or over-par
 * score theme.
 */
function getCampaignParTimeSeconds(params: ScoreScreenParams): number | undefined {
    const values = params.campaignLaunch?.campaign?.mission?.values;
    const raw = values?.Par ?? values?.par;
    const text = Array.isArray(raw) ? raw[0] : raw;
    if (text === undefined) return undefined;
    const parsed = Number(String(text).trim());
    if (!Number.isFinite(parsed) || parsed < 0) return undefined;
    return parsed;
}

/**
 * Antares `CampaignScore.UnderParTheme`/`CampaignScore.OverParTheme`.
 *
 * The theme is selected by comparing the elapsed mission time against the
 * mission's par time. Without an authored par time the under-par theme is
 * used, matching Antares' behaviour when a mission has no par.
 */
export function resolveAresCampaignScoreTheme(
    params: ScoreScreenParams,
    presentation: CampaignScorePresentation | undefined,
    elapsedSeconds: number | undefined,
): string | undefined {
    if (!presentation) return undefined;
    const par = getCampaignParTimeSeconds(params);
    if (par === undefined || elapsedSeconds === undefined) {
        return presentation.underParTheme;
    }
    return elapsedSeconds > par
        ? presentation.overParTheme
        : presentation.underParTheme;
}

/** A score entry owns its catalog result and every campaign navigation
 * callback. A newer entry, leave or destruction revokes that ownership. */
interface ScoreView {
    params: ScoreScreenParams;
    campaign: boolean;
    victory: boolean;
    launch?: CampaignLaunch;
    nextLaunch?: CampaignLaunch;
    nextResolved: boolean;
    navigationStarted: boolean;
}

export class ScoreScreen extends MainMenuScreen {
    private strings: any;
    private jsxRenderer: any;
    private wolService?: WolService;
    private scoreTable?: any;
    private reportUpdateTask?: Task<void>;
    private scorePresentation?: MultiplayerScorePresentation;
    private campaignScorePresentation?: CampaignScorePresentation;
    private music?: { play(type: MusicType): Promise<void> };
    private rootController?: ScoreScreenRootController;
    private options: ScoreScreenOptions;
    private view?: ScoreView;
    private viewGeneration = 0;
    constructor(
        strings: any,
        jsxRenderer: any,
        wolService: WolService,
        music?: { play(type: MusicType): Promise<void> },
        rootControllerOrOptions?: ScoreScreenRootController | ScoreScreenOptions,
        options: ScoreScreenOptions = {},
    ) {
        super();
        this.strings = strings;
        this.jsxRenderer = jsxRenderer;
        this.wolService = wolService;
        this.music = music;
        if (rootControllerOrOptions && typeof (rootControllerOrOptions as ScoreScreenRootController).goToScreen === "function") {
            this.rootController = rootControllerOrOptions as ScoreScreenRootController;
            this.options = options;
        }
        else {
            this.options = (rootControllerOrOptions as ScoreScreenOptions | undefined) ?? options;
        }
        this.musicType = MusicType.Score;
    }
    async onEnter(params: ScoreScreenParams): Promise<void> {
        ++this.viewGeneration;
        const view: ScoreView = {
            params,
            campaign: isCampaignContext(params),
            victory: getScoreCampaignVictory(params) ?? true,
            launch: getCampaignLaunch(params),
            nextResolved: false,
            navigationStarted: false,
        };
        this.view = view;
        if (view.campaign && view.launch && view.victory) {
            const next = await this.resolveNextCampaignLaunch(params, view.launch);
            if (this.view !== view) return;
            view.nextLaunch = next;
        }
        view.nextResolved = true;
        if (view.campaign && view.victory && this.resolveSkipScore(params, view.launch)) {
            // Do not await the root transition from its own entry. If it
            // rejects before leaving this exact score, show its manual action.
            this.continueCampaign(view, () => this.renderScore(view));
            return;
        }
        this.renderScore(view);
    }
    private renderScore(view: ScoreView): void {
        if (this.view !== view) return;
        const { params, campaign } = view;
        this.title = params.singlePlayer
            ? this.strings.get("GUI:SkirmishScore")
            : this.strings.get("GUI:MultiplayerScore");
        this.controller.toggleMainVideo(false);
        this.scorePresentation = resolveMultiplayerScorePresentation(
            params.localPlayer.country?.sideDefinition,
            params.localPlayer.country?.side ?? SideType.GDI,
        );
        // Antares `CampaignScore.*`: the campaign score screen uses its own
        // background and transition art and its own score themes.
        this.campaignScorePresentation = resolveCampaignScorePresentation(
            params.localPlayer.country?.sideDefinition,
        );
        this.updateScoreMusic(params, undefined);
        this.initView(view);
        if (!params.singlePlayer && !campaign) {
            this.loadGameReport(params.game, params);
        }
    }
    private resolveSkipScore(params: ScoreScreenParams, launch?: CampaignLaunch): boolean {
        const result = campaignResult(params);
        const values = [
            params.skipScore,
            result?.skipScore,
            (launch as any)?.skipScore,
            params.campaignState?.skipScore,
            params.campaignSession?.skipScore,
        ];
        for (const value of values) {
            if (typeof value === "boolean") {
                return value;
            }
            if (typeof value === "number") {
                return value !== 0;
            }
            if (typeof value === "string") {
                const normalized = value.trim().toLocaleLowerCase("en-US");
                if (["yes", "y", "true", "1", "on"].includes(normalized)) {
                    return true;
                }
                if (["no", "n", "false", "0", "off"].includes(normalized)) {
                    return false;
                }
            }
        }
        return false;
    }
    private async resolveNextCampaignLaunch(params: ScoreScreenParams, launch: CampaignLaunch): Promise<CampaignLaunch | undefined> {
        try {
            return await loadNextCampaignLaunch(launch, {
                catalog: params.catalog ?? this.options.catalog,
                loadCatalog: this.options.catalogLoader,
                nextScenario: params.nextScenario,
                altNextScenario: params.altNextScenario,
                endOfGame: params.endOfGame ?? (launch as any)?.endOfGame,
                nextMission: params.campaignState?.nextMission,
                result: campaignResult(params),
                campaignState: params.campaignState,
                campaignSession: params.campaignSession,
            });
        }
        catch {
            return undefined;
        }
    }
    private getSidebarButtons(view: ScoreView): any[] {
        const { params, campaign, victory } = view;
        if (campaign) {
            if (!victory) {
                return [
                    {
                        label: this.strings.get("GUI:Retry") || "Retry",
                        tooltip: this.strings.get("STT:MPScoreButtonContinue"),
                        onClick: () => this.retryCampaign(view),
                    },
                    {
                        label: this.strings.get("GUI:Return") || "Return",
                        tooltip: this.strings.get("GUI:Back"),
                        isBottom: true,
                        onClick: () => this.returnFromScore(view),
                    },
                ];
            }
            const label = view.nextLaunch
                ? this.strings.get("GUI:NextMission") || this.strings.get("GUI:Continue") || "Next Mission"
                : this.strings.get("GUI:Continue") || "Continue";
            return [
                {
                    label,
                    tooltip: this.strings.get("STT:MPScoreButtonContinue"),
                    isBottom: true,
                    onClick: () => this.continueCampaign(view),
                },
            ];
        }
        const returnTo = params.returnTo ?? {
            screenType: MainMenuScreenType.Home,
            params: undefined,
        };
        return [
            {
                label: this.strings.get("GUI:Continue"),
                tooltip: this.strings.get("STT:MPScoreButtonContinue"),
                isBottom: true,
                onClick: () => this.controller?.goToScreen(returnTo.screenType, returnTo.params),
            },
        ];
    }
    private beginCampaignNavigation(view: ScoreView, action: () => void | Promise<void>, onFailure?: () => void): void {
        if (this.view !== view || view.navigationStarted) return;
        view.navigationStarted = true;
        const failed = (error: unknown) => {
            console.error("[ScoreScreen] Campaign navigation failed:", error);
            // A transition may already have disposed/replaced the score. In
            // that case never re-enter or mutate the old view.
            if (this.view !== view) return;
            view.navigationStarted = false;
            try {
                onFailure?.();
            }
            catch (renderError) {
                console.error("[ScoreScreen] Could not restore campaign score actions:", renderError);
            }
        };
        try {
            Promise.resolve(action()).catch(failed);
        }
        catch (error) {
            failed(error);
        }
    }
    private navigate(controller: any, screenType: number, params?: any): void | Promise<void> {
        if (typeof controller?.goToScreenBlocking === "function") {
            return controller.goToScreenBlocking(screenType, params);
        }
        if (typeof controller?.goToScreen === "function") {
            return controller.goToScreen(screenType, params);
        }
        throw new Error("Campaign score navigation controller unavailable");
    }
    private continueCampaign(view: ScoreView, onFailure?: () => void): void {
        this.beginCampaignNavigation(view, () => {
            if (view.nextLaunch) {
                return this.launchCampaign(view.nextLaunch, view.params, true);
            }
            const route = new MainMenuRoute(MainMenuScreenType.CampaignSelection, {
                returnTo: new MainMenuRoute(MainMenuScreenType.Home, undefined),
            });
            return this.navigate(this.controller, route.screenType, route.params);
        }, onFailure);
    }
    private retryCampaign(view: ScoreView): void {
        const launch = view.launch;
        if (!launch) return;
        this.beginCampaignNavigation(view, () => this.launchCampaign(launch, view.params));
    }
    private launchCampaign(launch: CampaignLaunch, params: ScoreScreenParams, saveMissionStart = false): void | Promise<void> {
        const screenParams = campaignLaunchToGameScreenParams(launch, {
            returnTo: params.returnTo,
        });
        return this.navigate(this.rootController ?? this.controller, ScreenType.Game,
            saveMissionStart ? { ...screenParams, saveMissionStart: true } : screenParams);
    }
    private returnFromScore(view: ScoreView): void {
        const returnTo = view.params.returnTo ?? {
            screenType: MainMenuScreenType.Home,
            params: undefined,
        };
        this.beginCampaignNavigation(view, () => this.navigate(this.controller, returnTo.screenType, returnTo.params));
    }
    private initView(view: ScoreView): void {
        const { params, campaign } = view;
        this.controller.setSidebarButtons(this.getSidebarButtons(view));
        this.controller.showSidebarButtons();
        const { game, localPlayer, singlePlayer, tournament } = params;
        const side = localPlayer.country?.side ?? SideType.GDI;
        const scorePresentation = this.scorePresentation ?? resolveMultiplayerScorePresentation(
            localPlayer.country?.sideDefinition,
            side,
        );
        const fallbackPresentation = resolveMultiplayerScorePresentation(undefined, side);
        const hasAssetPair = (image: string, palette: string): boolean => {
            try {
                return !!Engine.vfs?.fileExists(image) && !!Engine.vfs?.fileExists(palette);
            }
            catch {
                return false;
            }
        };
        const customAssetsAvailable = hasAssetPair(scorePresentation.image, scorePresentation.palette);
        const fallbackAssetsAvailable = hasAssetPair(fallbackPresentation.image, fallbackPresentation.palette);
        // The authored/default campaign pair is exclusive to campaigns.
        // An explicit missing image/palette never substitutes default art
        // or recolors it with a multiplayer palette. Only old authored images
        // with an omitted palette retain the implicit ordinary-palette
        // fallback when the documented campaign default pair is unavailable.
        const defaultCampaignArt = campaign
            ? resolveDefaultCampaignScoreArt(localPlayer.country?.sideDefinition, side)
            : undefined;
        const authoredCampaignImage = campaign ? this.campaignScorePresentation?.background : undefined;
        const authoredCampaignPalette = campaign ? this.campaignScorePresentation?.palette : undefined;
        const campaignBackground = authoredCampaignImage ?? defaultCampaignArt?.image;
        const campaignPalette = authoredCampaignPalette ?? (defaultCampaignArt &&
            (!authoredCampaignImage || hasAssetPair(authoredCampaignImage, defaultCampaignArt.palette))
            ? defaultCampaignArt.palette : scorePresentation.palette);
        const campaignBackgroundAvailable = campaignBackground
            ? hasAssetPair(campaignBackground, campaignPalette)
            : false;
        const assets = campaignBackgroundAvailable
            ? { img: campaignBackground!, pal: campaignPalette }
            : customAssetsAvailable
                ? { img: scorePresentation.image, pal: scorePresentation.palette }
                : fallbackAssetsAvailable
                    ? { img: fallbackPresentation.image, pal: fallbackPresentation.palette }
                    : undefined;
        const resolveExistingBars = (presentation: MultiplayerScorePresentation): string[] =>
            expandAresMultiplayerScoreBars(presentation.bars).filter((filename) => {
                try {
                    return !!Engine.vfs?.fileExists(filename);
                }
                catch {
                    return false;
                }
            });
        const customBars = resolveExistingBars(scorePresentation);
        const fallbackBars = resolveExistingBars(fallbackPresentation);
        const scoreBars = customBars.length === expandAresMultiplayerScoreBars(scorePresentation.bars).length
            ? customBars
            : fallbackBars.length === expandAresMultiplayerScoreBars(fallbackPresentation.bars).length
                ? fallbackBars
                : customBars.length ? customBars : fallbackBars;
        console.info('[ScoreScreen] Faction presentation', {
            side,
            image: assets?.img ?? scorePresentation.image,
            palette: assets?.pal ?? scorePresentation.palette,
            imageAvailable: customAssetsAvailable || fallbackAssetsAvailable,
            paletteAvailable: customAssetsAvailable || fallbackAssetsAvailable,
            usingFallback: !customAssetsAvailable && fallbackAssetsAvailable,
            scoreBars: scoreBars.length,
        });
        const [component] = this.jsxRenderer.render(jsx("container", { width: "100%", height: "100%" }, assets
            ? jsx("sprite", { image: assets.img, palette: assets.pal })
            : [], jsx(HtmlView, {
            width: "100%",
            height: "100%",
            component: ScoreTable,
            innerRef: (ref: any) => (this.scoreTable = ref),
            props: {
                game: game,
                singlePlayer: singlePlayer,
                localPlayer: localPlayer,
                tournament: tournament,
                aborted: params.aborted,
                campaignVictory: campaign ? resultVictory(campaignResult(params)) : undefined,
                strings: this.strings,
                scoreBars: !singlePlayer ? scoreBars : undefined,
            },
        })));
        this.controller.setMainComponent(component);
    }
    private loadGameReport(game: Game, params: ScoreScreenParams): void {
        this.reportUpdateTask?.cancel();
        const task = (this.reportUpdateTask = new Task(async (cancellationToken) => {
            while (true) {
                if (cancellationToken.isCancelled())
                    return;
                const report = this.wolService?.getLastGameReport?.();
                if (report?.gameId === game.id) {
                    this.scoreTable.applyOptions((options: any) => {
                        options.gameReport = report;
                    });
                    this.updateScoreMusic(params, report);
                    return;
                }
                await sleep(1000, cancellationToken);
            }
        }));
        task.start().catch((error) => {
            if (!(error instanceof OperationCanceledError)) {
                console.error(error);
            }
        });
    }
    private updateScoreMusic(params: ScoreScreenParams, report?: GameReport): void {
        const result = resolveScoreResult(params.game, params.localPlayer, params.singlePlayer, report);
        const theme = !params.singlePlayer
            ? result === WolGameReportResult.Win
                ? this.scorePresentation?.winTheme
                : result === WolGameReportResult.Loss
                    ? this.scorePresentation?.loseTheme
                    : undefined
            : resolveAresCampaignScoreTheme(
                params,
                this.campaignScorePresentation,
                this.resolveElapsedMissionSeconds(params),
            );
        const nextMusicType = (theme || MusicType.Score) as MusicType;
        if (this.musicType === nextMusicType) {
            return;
        }
        this.musicType = nextMusicType;
        this.music?.play(nextMusicType).catch((error) => {
            console.warn(`[ScoreScreen] Failed to play score theme "${String(nextMusicType)}"`, error);
        });
    }
    /** The elapsed mission time in seconds, when the game exposes it. */
    private resolveElapsedMissionSeconds(params: ScoreScreenParams): number | undefined {
        const currentTime = (params.game as any)?.currentTime;
        if (!Number.isFinite(currentTime)) return undefined;
        const speed = (params.game as any)?.speed?.value ?? 1;
        return Math.floor(currentTime / 1000 / (speed || 1));
    }
    private invalidateView(): void {
        ++this.viewGeneration;
        this.view = undefined;
        if (this.reportUpdateTask) {
            this.reportUpdateTask.cancel();
            this.reportUpdateTask = undefined;
        }
    }
    async onLeave(): Promise<void> {
        const view = this.view;
        const controller = this.controller;
        this.invalidateView();
        const generation = this.viewGeneration;
        try {
            await controller.hideSidebarButtons();
        }
        catch (error) {
            // MainMenuController has already cleared content/title before
            // attempting the hide. Only a failed leave of this still-current
            // campaign score may restore its view, with fresh callbacks.
            if (view?.campaign && this.viewGeneration === generation &&
                this.controller === controller && controller.getCurrentScreen?.() === this) {
                const restored = { ...view, navigationStarted: false };
                this.view = restored;
                if (!restored.nextResolved && restored.launch && restored.victory) {
                    // A leave can fail even while the old catalog is pending.
                    // Resolve independently for the fresh view, never reuse
                    // that abandoned result or automatically launch again.
                    const next = await this.resolveNextCampaignLaunch(restored.params, restored.launch);
                    if (this.view !== restored || this.viewGeneration !== generation ||
                        controller.getCurrentScreen?.() !== this) throw error;
                    restored.nextLaunch = next;
                    restored.nextResolved = true;
                }
                this.renderScore(restored);
                controller.setSidebarTitle(this.title ?? "");
            }
            throw error;
        }
    }
    destroy(): void {
        this.invalidateView();
    }
    async onStack(): Promise<void> {
        await this.onLeave();
    }
    onUnstack(): void {
    }
}
