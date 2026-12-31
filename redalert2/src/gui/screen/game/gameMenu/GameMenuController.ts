import { Controller, type Screen } from '@/gui/screen/Controller';
interface SidebarButton {
    label: string;
    isBottom?: boolean;
    onClick: () => void;
}
interface MenuViewSnapshot {
    owner: object | undefined;
    screen: Screen | undefined;
    buttons: SidebarButton[] | undefined;
    visible: boolean;
    factory: (() => any) | undefined;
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
        const previous = this.captureView();
        this.navigating = true;
        this.invalidateView();
        try {
            this.setMainComponent();
            await super.pushScreen(screenType, params);
        }
        catch (error) {
            // Rendered sidebar callers are fire-and-forget. Report a failure,
            // and rebind only the exact surviving live screen for a retry.
            console.error("[GameMenuController] Unable to enter nested menu:", error);
            this.restoreSurvivingView(previous);
        }
        finally {
            this.navigating = false;
        }
    }
    async popScreen(result?: any): Promise<any> {
        if (!this.canAdmitAction()) return;
        const previous = this.captureView();
        this.navigating = true;
        this.invalidateView();
        try {
            return await this.popMenuScreen(result);
        }
        catch (error) {
            console.error("[GameMenuController] Unable to leave nested menu:", error);
            this.restoreSurvivingView(previous);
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
    private captureView(): MenuViewSnapshot {
        return {
            owner: this.liveSession,
            screen: this.getCurrentScreen(),
            buttons: this.sidebarButtons,
            visible: this.contentAreaVisible,
            factory: this.mainViewFactory,
        };
    }
    private restoreSurvivingView(previous: MenuViewSnapshot): void {
        // Never reinstall old buttons/content into another screen, another
        // pause session, or a controller destroyed while awaiting lifecycle.
        if (!previous.owner || !previous.screen || this.liveSession !== previous.owner || this.getCurrentScreen() !== previous.screen) return;
        try {
            if (previous.buttons) {
                this.setSidebarButtons(previous.buttons);
                this.showSidebarButtons();
            }
            else this.hideSidebarButtons();
            this.toggleContentAreaVisibility(previous.visible);
            // Never reattach a component the old HUD has already destroyed.
            if (previous.factory) this.setMainViewFactory(previous.factory);
        }
        catch (error) {
            console.error("[GameMenuController] Unable to restore nested menu view:", error);
        }
    }
    async close(owner: object): Promise<void> {
        if (this.liveSession !== owner || this.navigating || this.closing) throw new Error("Game menu transition already active or abandoned");
        this.closing = true;
        this.invalidateView();
        try {
            while (this.getCurrentScreen() || this.screenStack.length) {
                const previous = this.captureView();
                try {
                    // Only this owned close may pop while closing.
                    await this.popMenuScreen();
                }
                catch (error) {
                    this.restoreSurvivingView(previous);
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
