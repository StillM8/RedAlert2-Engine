import { Controller } from '@/gui/screen/Controller';
interface SidebarButton {
    label: string;
    isBottom?: boolean;
    onClick: () => void;
}
interface Hud {
    showSidebarMenu(buttons: SidebarButton[]): void;
    hideSidebarMenu(): void;
    setMenuContentComponent(component?: any): void;
    toggleMenuContentVisibility(visible: boolean): void;
}
export class GameMenuController extends Controller {
    private hud: Hud;
    private contentAreaVisible = false;
    private sidebarButtons?: SidebarButton[];
    private mainContentComponent?: any;
    private mainViewFactory?: () => any;
    private liveSession?: object;
    private viewGeneration = 0;
    private navigating = false;
    private closing = false;
    constructor(hud: Hud) {
        super();
        this.hud = hud;
        this.contentAreaVisible = false;
    }
    // The first route belongs to the owning GameMenu, not to an ordinary
    // nested button. A retained old push cannot create an orphan first screen.
    async openSession(owner: object, screenType: any, params?: any): Promise<void> {
        if (this.liveSession || this.getCurrentScreen() || this.screenStack.length || this.navigating || this.closing)
            throw new Error("Game menu session already active");
        this.liveSession = owner;
        this.navigating = true;
        this.invalidateView();
        try {
            this.setMainComponent();
            await super.pushScreen(screenType, params);
        }
        finally {
            this.navigating = false;
        }
    }
    releaseSession(owner: object): void {
        if (this.liveSession !== owner) return;
        this.liveSession = undefined;
        this.invalidateView();
    }
    async goToScreenBlocking(screenType: any, params?: any): Promise<any> {
        if (!this.canAdmitAction()) return;
        this.navigating = true;
        this.invalidateView();
        try {
            while (this.getCurrentScreen() || this.screenStack.length) await this.popMenuScreen();
            await super.pushScreen(screenType, params);
        }
        finally {
            this.navigating = false;
        }
    }
    goToScreen(screenType: any, params?: any): void {
        super.goToScreen(screenType, params);
    }
    async pushScreen(screenType: any, params?: any): Promise<void> {
        if (!this.canAdmitAction()) return;
        this.navigating = true;
        this.invalidateView();
        try {
            this.setMainComponent();
            await super.pushScreen(screenType, params);
        }
        finally {
            this.navigating = false;
        }
    }
    async popScreen(result?: any): Promise<any> {
        if (!this.canAdmitAction()) return;
        this.navigating = true;
        this.invalidateView();
        try {
            return await this.popMenuScreen(result);
        }
        finally {
            this.navigating = false;
        }
    }
    private async popMenuScreen(result?: any): Promise<void> {
        this.invalidateView();
        this.setMainComponent();
        await super.popScreen(result);
    }
    private invalidateView(): void {
        ++this.viewGeneration;
    }
    canAdmitAction(owner?: object): boolean {
        return this.liveSession !== undefined && (owner === undefined || this.liveSession === owner) &&
            !this.navigating && !this.closing && this.getCurrentScreen() !== undefined;
    }
    // Capture the rendered screen, its view generation and exact owning
    // menu session, not merely the next screen with the same enum.
    captureViewAction(action: () => void): () => void {
        const owner = this.liveSession;
        const screen = this.getCurrentScreen();
        const generation = this.viewGeneration;
        return () => {
            if (owner && this.canAdmitAction(owner) && this.getCurrentScreen() === screen && this.viewGeneration === generation)
                action();
        };
    }
    async close(owner: object): Promise<void> {
        if (this.liveSession !== owner || this.navigating || this.closing) throw new Error("Game menu transition already active or abandoned");
        this.closing = true;
        this.invalidateView();
        try {
            while (this.getCurrentScreen() || this.screenStack.length) {
                const screen = this.getCurrentScreen();
                const buttons = this.sidebarButtons;
                const visible = this.contentAreaVisible;
                const factory = this.mainViewFactory;
                try {
                    // Only this owned close may pop while closing.
                    await this.popMenuScreen();
                }
                catch (error) {
                    // Restore the surviving screen's actual retry controls
                    // and visibility, not a departed screen or stale content.
                    if (this.liveSession === owner && screen && this.getCurrentScreen() === screen) {
                        if (buttons) {
                            this.setSidebarButtons(buttons);
                            this.showSidebarButtons();
                        }
                        this.toggleContentAreaVisibility(visible);
                        if (factory) this.setMainViewFactory(factory);
                    }
                    throw error;
                }
            }
            this.releaseSession(owner);
        }
        finally {
            this.closing = false;
        }
    }
    setHud(hud: Hud): void {
        this.hud = hud;
    }
    setSidebarButtons(buttons: SidebarButton[]): void {
        this.invalidateView();
        this.sidebarButtons = buttons;
    }
    showSidebarButtons(): void {
        if (this.sidebarButtons === undefined) {
            throw new Error("Sidebar buttons should be set first");
        }
        this.invalidateView();
        this.hud.showSidebarMenu(this.sidebarButtons.map(button => ({
            ...button,
            onClick: this.captureViewAction(button.onClick),
        })));
    }
    hideSidebarButtons(): void {
        this.invalidateView();
        this.sidebarButtons = undefined;
        this.hud.hideSidebarMenu();
    }
    setMainComponent(component?: any): void {
        this.mainViewFactory = undefined;
        this.mainContentComponent = component;
        this.hud.setMenuContentComponent(this.mainContentComponent);
    }
    // Navigation-bearing DOM views must bind fresh callbacks on HUD re-render,
    // rather than reuse a destroyed component or reactivate old closures.
    setMainViewFactory(factory: () => any): void {
        this.mainViewFactory = factory;
        this.mainContentComponent = factory();
        this.hud.setMenuContentComponent(this.mainContentComponent);
    }
    toggleContentAreaVisibility(visible: boolean): void {
        this.contentAreaVisible = visible;
        this.hud.toggleMenuContentVisibility(visible);
    }
    rerenderCurrentScreen(): void {
        this.invalidateView();
        if (this.sidebarButtons) this.showSidebarButtons();
        if (this.mainViewFactory) this.mainContentComponent = this.mainViewFactory();
        this.hud.setMenuContentComponent(this.mainContentComponent);
        this.hud.toggleMenuContentVisibility(this.contentAreaVisible);
    }
    destroy(): void {
        this.liveSession = undefined;
        this.invalidateView();
        this.sidebarButtons = undefined;
        super.destroy();
        this.setMainComponent(undefined);
    }
}
