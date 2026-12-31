import { ScreenType } from '@/gui/screen/game/gameMenu/ScreenType';
import { FullScreen } from '@/gui/FullScreen';
import { getHumanReadableKey } from '@/gui/screen/options/component/getHumanReadableKey';
import { GameMenuScreen } from '@/gui/screen/game/GameMenuScreen';
import { jsx } from '@/gui/jsx/jsx';
import { HtmlView } from '@/gui/jsx/HtmlView';
import { MissionBriefingShortcut } from './MissionBriefingScreen';
interface Strings {
    get(key: string, ...args: any[]): string;
}
interface GameMenuHomeParams {
    onCancel: () => void;
    onQuit?: () => void;
    onObserve?: () => void;
    onSave?: () => void;
    observeAllowed?: boolean;
    missionBriefing?: {mapTitle: string; mapName: string; text: string};
}
interface SidebarButton {
    label: string;
    isBottom?: boolean;
    tooltip?: string;
    disabled?: boolean;
    onClick: () => void;
}
interface GameMenuController {
    toggleContentAreaVisibility(visible: boolean): void;
    setSidebarButtons(buttons: SidebarButton[]): void;
    showSidebarButtons(): void;
    hideSidebarButtons(): void;
    setMainViewFactory(factory: () => any): void;
    captureViewAction(action: () => void): () => void;
    pushScreen?(screenType: ScreenType, params?: any): Promise<void>;
}
export class GameMenuHomeScreen extends GameMenuScreen {
    private strings: Strings;
    private fullScreen: FullScreen;
    private params?: GameMenuHomeParams;
    declare controller?: GameMenuController;
    constructor(strings: Strings, fullScreen: FullScreen, private jsxRenderer?: {render(element:any):any[]}) {
        super();
        this.strings = strings;
        this.fullScreen = fullScreen;
    }
    onEnter(params: GameMenuHomeParams): void {
        this.params = params;
        this.controller?.toggleContentAreaVisibility(true);
        this.initView(params);
    }
    private initView(params: GameMenuHomeParams): void {
        const strings = this.strings;
        const buttons: SidebarButton[] = [
            {
                label: strings.get("GUI:Options"),
                onClick: () => {
                    this.controller?.pushScreen?.(ScreenType.Options);
                },
            },
            ...(params.onSave
                ? [{
                    label: strings.get("GUI:SaveGame") || "Save Game",
                    tooltip: "Save this match to continue it later",
                    onClick: params.onSave,
                }]
                : []),
            {
                label: strings.get("GUI:Fullscreen", getHumanReadableKey(FullScreen.hotKey)),
                tooltip: strings.get("STT:Fullscreen"),
                disabled: !this.fullScreen.isAvailable(),
                onClick: () => this.fullScreen.toggle(),
            },
            {
                label: strings.get("GUI:AbortMission"),
                onClick: () => {
                    this.controller?.pushScreen?.(ScreenType.QuitConfirm, this.params);
                },
            },
            {
                label: strings.get("GUI:ResumeMission"),
                isBottom: true,
                onClick: params.onCancel,
            },
        ];
        this.controller?.setSidebarButtons(buttons);
        this.controller?.showSidebarButtons();
        if (params.missionBriefing && this.jsxRenderer && this.controller) {
            const renderer = this.jsxRenderer;
            const controller = this.controller;
            controller.setMainViewFactory(() => {
                const onOpen = controller.captureViewAction(() => {
                    // The controller claims this exact view synchronously
                    // before awaiting navigation; a failed transition can
                    // therefore expose a fresh retry without a local latch.
                    controller.pushScreen?.(ScreenType.MissionBriefing, params.missionBriefing);
                });
                const [component] = renderer.render(jsx(HtmlView, {
                    width: "100%", height: "100%", component: MissionBriefingShortcut,
                    props: {label: strings.get("GUI:MissionBriefing"), onOpen},
                }));
                return component;
            });
        }
    }
    async onLeave(): Promise<void> {
        this.controller?.hideSidebarButtons();
        this.controller?.toggleContentAreaVisibility(false);
    }
    async onStack(): Promise<void> {
        this.controller?.hideSidebarButtons();
    }
    onUnstack(): void {
        if (this.params) {
            this.initView(this.params);
        }
    }
}
