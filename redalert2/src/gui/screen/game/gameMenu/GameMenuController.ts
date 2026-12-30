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
    private navigating = false;
    private closing = false;
    constructor(hud: Hud) {
        super();
        this.hud = hud;
        this.contentAreaVisible = false;
    }
    async goToScreenBlocking(screenType: any, params?: any): Promise<any> {
        if (this.navigating || this.closing) throw new Error("Game menu transition already active");
        return super.goToScreenBlocking(screenType, params);
    }
    goToScreen(screenType: any, params?: any): void {
        super.goToScreen(screenType, params);
    }
    async pushScreen(screenType: any, params?: any): Promise<void> {
        if (this.navigating || this.closing) return;
        this.navigating = true;
        try {
            this.setMainComponent();
            await super.pushScreen(screenType, params);
        }
        finally {
            this.navigating = false;
        }
    }
    async popScreen(result?: any): Promise<any> {
        if (this.navigating || this.closing) return;
        this.navigating = true;
        try {
            return await this.popMenuScreen(result);
        }
        finally {
            this.navigating = false;
        }
    }
    private async popMenuScreen(result?: any): Promise<void> {
        this.setMainComponent();
        await super.popScreen(result);
    }
    canAdmitAction(): boolean {
        return !this.navigating && !this.closing && this.getCurrentScreen() !== undefined;
    }
    async close(): Promise<void> {
        if (this.navigating || this.closing) throw new Error("Game menu transition already active");
        this.closing = true;
        try {
            while (this.getCurrentScreen() || this.screenStack.length) {
                const screen = this.getCurrentScreen();
                const buttons = this.sidebarButtons;
                try {
                    // Only this owned close may pop while closing. Retained
                    // Options/Abort/Back buttons cannot race its stack unwind.
                    await this.popMenuScreen();
                }
                catch (error) {
                    // An onLeave failure can hide the live screen's buttons
                    // before rejecting. Restore only its own retry controls;
                    // never restore a departed screen or destroyed controller.
                    if (screen && this.getCurrentScreen() === screen && buttons && this.sidebarButtons !== buttons) {
                        this.setSidebarButtons(buttons);
                        this.showSidebarButtons();
                    }
                    throw error;
                }
            }
        }
        finally {
            this.closing = false;
        }
    }
    setHud(hud: Hud): void {
        this.hud = hud;
    }
    setSidebarButtons(buttons: SidebarButton[]): void {
        this.sidebarButtons = buttons;
    }
    showSidebarButtons(): void {
        if (this.sidebarButtons === undefined) {
            throw new Error("Sidebar buttons should be set first");
        }
        this.hud.showSidebarMenu(this.sidebarButtons);
    }
    hideSidebarButtons(): void {
        this.sidebarButtons = undefined;
        this.hud.hideSidebarMenu();
    }
    setMainComponent(component?: any): void {
        this.mainContentComponent = component;
        this.hud.setMenuContentComponent(this.mainContentComponent);
    }
    toggleContentAreaVisibility(visible: boolean): void {
        this.contentAreaVisible = visible;
        this.hud.toggleMenuContentVisibility(visible);
    }
    rerenderCurrentScreen(): void {
        if (this.sidebarButtons) {
            this.hud.showSidebarMenu(this.sidebarButtons);
        }
        this.hud.setMenuContentComponent(this.mainContentComponent);
        this.hud.toggleMenuContentVisibility(this.contentAreaVisible);
    }
    destroy(): void {
        super.destroy();
        this.setMainComponent(undefined);
    }
}
