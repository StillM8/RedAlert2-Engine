import { Controller, Screen } from '../Controller';
import { MainMenuScreenType } from '../ScreenType';
import { EventDispatcher } from '../../../util/event';
import { SoundKey } from '../../../engine/sound/SoundKey';
import { ChannelType } from '../../../engine/sound/ChannelType';
export class MainMenuController extends Controller {
    private mainMenu: any;
    private sound?: any;
    private music?: any;
    private uiSoundSuppressionDepth: number = 0;
    private rerenderQueue: Promise<void> = Promise.resolve();
    private transitionGeneration = 0;
    private pendingSidebarHideCancellations = new Set<() => void>();
    constructor(mainMenu: any, sound?: any, music?: any) {
        super();
        this.mainMenu = mainMenu;
        this.sound = sound;
        this.music = music;
        // Follow the active route, including a stack pop from Choose Map and
        // a fresh root navigation. Rerendering form controls does not recreate
        // or hide the background.
        this.onScreenChange.subscribe((screenType) => {
            this.mainMenu?.setSkirmishBackdrop?.(screenType === MainMenuScreenType.Skirmish);
        });
        console.log('[MainMenuController] Initialized');
    }
    private async withUiSoundSuppressed(task: () => Promise<void> | void): Promise<void> {
        this.uiSoundSuppressionDepth += 1;
        try {
            await task();
        }
        finally {
            this.uiSoundSuppressionDepth = Math.max(0, this.uiSoundSuppressionDepth - 1);
        }
    }
    private shouldPlayUiSound(): boolean {
        return this.uiSoundSuppressionDepth === 0;
    }
    async goToScreenBlocking(screenType: MainMenuScreenType, params?: any): Promise<void> {
        return super.goToScreenBlocking(screenType, params);
    }
    goToScreen(screenType: MainMenuScreenType, params?: any): void {
        return super.goToScreen(screenType, params);
    }
    /**
     * The screen that is currently showing.
     *
     * It is exposed so the menus can be driven from the browser's console
     * and from the automated playtests, which cannot click the entries
     * drawn into the canvas.
     */
    getCurrentScreen(): Screen | undefined {
        return this.currentScreen;
    }
    async pushScreen(screenType: MainMenuScreenType, params?: any): Promise<void> {
        const generation = ++this.transitionGeneration;
        this.setMainComponent();
        this.setSidebarTitle("");
        const screen = this.screens.get(screenType);
        const ownsCompletion = () => this.transitionGeneration === generation &&
            this.getCurrentScreen() === screen;
        await super.pushScreen(screenType, params, ownsCompletion);
        if (!ownsCompletion()) return;
        if (screen?.title) {
            this.setSidebarTitle(screen.title);
        }
        if (screen && 'musicType' in screen && screen.musicType !== undefined && this.music) {
            console.log(`[MainMenuController] Playing music for screen ${screenType}: ${screen.musicType}`);
            try {
                await this.music.play(screen.musicType);
            }
            catch (error) {
                console.error(`[MainMenuController] Failed to play music for screen ${screenType}:`, error);
            }
        }
    }
    async popScreen(params?: any): Promise<void> {
        const generation = ++this.transitionGeneration;
        this.setMainComponent();
        this.setSidebarTitle("");
        await super.popScreen(params);
        if (this.transitionGeneration !== generation) return;
        const currentScreen = this.getCurrentScreen();
        if (currentScreen?.title) {
            this.setSidebarTitle(currentScreen.title);
        }
    }
    setSidebarButtons(buttons: any[], mpSlotEnabled?: boolean): void {
        console.log(`[MainMenuController] Setting ${buttons.length} sidebar buttons`);
        if (this.mainMenu && this.mainMenu.setButtons) {
            this.mainMenu.setButtons(buttons, !!mpSlotEnabled);
        }
    }
    showSidebarButtons(): void {
        console.log('[MainMenuController] Showing sidebar buttons');
        if (this.mainMenu && this.mainMenu.isSidebarCollapsed && this.mainMenu.isSidebarCollapsed()) {
            if (this.sound && this.shouldPlayUiSound()) {
                this.sound.play(SoundKey.GUIMoveInSound, ChannelType.Ui);
            }
            if (this.mainMenu.showButtons) {
                this.mainMenu.showButtons();
            }
        }
    }
    async hideSidebarButtons(): Promise<void> {
        console.log('[MainMenuController] Hiding sidebar buttons');
        if (this.mainMenu && this.mainMenu.isSidebarCollapsed && !this.mainMenu.isSidebarCollapsed()) {
            if (this.sound && this.shouldPlayUiSound()) {
                this.sound.play(SoundKey.GUIMoveOutSound, ChannelType.Ui);
            }
            // CSS/Three.js sidebar transitions do not dispatch their toggle
            // event while Android has the WebView hidden behind the lock
            // screen. Do the state change and resolve immediately so screen
            // navigation cannot remain suspended in the background.
            const visibilityDocument = typeof document !== 'undefined' ? document : undefined;
            if (visibilityDocument?.visibilityState === 'hidden') {
                this.mainMenu.hideButtons?.();
                return;
            }
            return new Promise((resolve, reject) => {
                if (this.mainMenu && this.mainMenu.onSidebarToggle) {
                    const toggle = this.mainMenu.onSidebarToggle;
                    let settled = false;
                    const cleanup = () => {
                        toggle.unsubscribe(handler);
                        visibilityDocument?.removeEventListener('visibilitychange', onVisibilityChange);
                        this.pendingSidebarHideCancellations.delete(cancel);
                    };
                    const finish = () => {
                        if (settled) return;
                        settled = true;
                        cleanup();
                        resolve();
                    };
                    const fail = (error: unknown) => {
                        if (settled) return;
                        settled = true;
                        cleanup();
                        reject(error);
                    };
                    const cancel = () => fail(new Error('Main menu destroyed during sidebar hide'));
                    const handler = (visible: boolean) => {
                        if (visible === false) finish();
                    };
                    const onVisibilityChange = () => {
                        // A page can become hidden AFTER slide-out started.
                        // The original menu is already collapsed by hideButtons;
                        // RAF may stop before its animation dispatches false.
                        if (visibilityDocument?.visibilityState === 'hidden') finish();
                    };
                    this.pendingSidebarHideCancellations.add(cancel);
                    try {
                        toggle.subscribe(handler);
                        visibilityDocument?.addEventListener('visibilitychange', onVisibilityChange);
                        this.mainMenu.hideButtons();
                        onVisibilityChange();
                    }
                    catch (error) {
                        fail(error);
                    }
                }
                else {
                    if (this.mainMenu && this.mainMenu.hideButtons) {
                        this.mainMenu.hideButtons();
                    }
                    setTimeout(resolve, 300);
                }
            });
        }
    }
    toggleMainVideo(show: boolean): void {
        console.log(`[MainMenuController] ${show ? 'Showing' : 'Hiding'} main video`);
        if (this.mainMenu && this.mainMenu.toggleVideo) {
            this.mainMenu.toggleVideo(show);
        }
    }
    showVersion(version: string): void {
        console.log(`[MainMenuController] Showing version: ${version}`);
        if (this.mainMenu && this.mainMenu.showVersion) {
            this.mainMenu.showVersion(version);
        }
    }
    hideVersion(): void {
        console.log('[MainMenuController] Hiding version');
        if (this.mainMenu && this.mainMenu.hideVersion) {
            this.mainMenu.hideVersion();
        }
    }
    setSidebarTitle(title: string): void {
        console.log(`[MainMenuController] Setting sidebar title: ${title}`);
        if (this.mainMenu && this.mainMenu.setSidebarTitle) {
            this.mainMenu.setSidebarTitle(title);
        }
    }
    setMainComponent(component?: any): void {
        if (this.mainMenu && this.mainMenu.setContentComponent) {
            this.mainMenu.setContentComponent(component);
        }
    }
    setSidebarMpContent(content: any): void {
        if (this.mainMenu && this.mainMenu.setSidebarMpContent) {
            this.mainMenu.setSidebarMpContent(content);
        }
    }
    toggleSidebarPreview(show: boolean): void {
        console.log(`[MainMenuController] ${show ? 'Showing' : 'Hiding'} sidebar preview`);
        if (this.mainMenu && this.mainMenu.toggleSidebarPreview) {
            this.mainMenu.toggleSidebarPreview(show);
        }
    }
    setSidebarPreview(preview?: any): void {
        if (this.mainMenu && this.mainMenu.setSidebarPreview) {
            this.mainMenu.setSidebarPreview(preview);
        }
    }
    getSidebarPreviewSize(): any {
        return this.mainMenu.getSidebarPreviewSize();
    }
    rerenderCurrentScreen(silent: boolean = false): void {
        console.log('[MainMenuController] Rerendering current screen', { silent });
        const currentScreen = this.getCurrentScreen();
        const currentScreenType = this.getCurrentScreenType();
        if (currentScreen && currentScreenType !== undefined) {
            this.rerenderQueue = this.rerenderQueue
                .catch(() => undefined)
                .then(async () => {
                if (this.getCurrentScreen() !== currentScreen || this.getCurrentScreenType() !== currentScreenType) {
                    return;
                }
                const rerender = async () => {
                    ++this.transitionGeneration;
                    await currentScreen.onLeave();
                    await currentScreen.onEnter();
                };
                if (silent) {
                    await this.withUiSoundSuppressed(rerender);
                    return;
                }
                await rerender();
            })
                .catch((error) => {
                console.error('[MainMenuController] Failed to rerender current screen', error);
            });
        }
    }
    destroy(): void {
        ++this.transitionGeneration;
        console.log('[MainMenuController] Destroying');
        // Reject before destroying screens: resuming an awaiting route would
        // re-enter a controller whose screen registry is already disposed.
        this.pendingSidebarHideCancellations.forEach(cancel => cancel());
        super.destroy();
    }
}
