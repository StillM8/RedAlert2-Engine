import { expect, test } from "bun:test";
import { MainMenuController } from "@/gui/screen/mainMenu/MainMenuController";
import { MainMenuScreenType } from "@/gui/screen/ScreenType";
import { EventDispatcher } from "@/util/event";

class VisibilityDocument extends EventTarget {
    visibilityState: DocumentVisibilityState = "visible";
    listeners = new Set<EventListenerOrEventListenerObject>();
    override addEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions) {
        if (type === "visibilitychange" && listener) this.listeners.add(listener);
        super.addEventListener(type, listener, options);
    }
    override removeEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions) {
        if (type === "visibilitychange" && listener) this.listeners.delete(listener);
        super.removeEventListener(type, listener, options);
    }
    change(visibility: DocumentVisibilityState) {
        this.visibilityState = visibility;
        this.dispatchEvent(new Event("visibilitychange"));
    }
}
function fixture() {
    const document = new VisibilityDocument();
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, "document");
    Object.defineProperty(globalThis, "document", { configurable: true, value: document });
    const dispatcher = new EventDispatcher<object, boolean>();
    const listeners = new Set<(visible: boolean, source: object) => void>();
    let collapsed = false, hides = 0, hideError: Error | undefined;
    const menu = {
        isSidebarCollapsed: () => collapsed,
        hideButtons() { hides++; if (hideError) throw hideError; collapsed = true; },
        onSidebarToggle: {
            subscribe(handler: (visible: boolean, source: object) => void) { listeners.add(handler); dispatcher.subscribe(handler); },
            unsubscribe(handler: (visible: boolean, source: object) => void) { listeners.delete(handler); dispatcher.unsubscribe(handler); },
        },
    };
    const controller = new MainMenuController(menu);
    return { controller, document, listeners, count: () => hides, toggle: (visible: boolean) => dispatcher.dispatch(menu, visible),
        failHide(error: Error) { hideError = error; },
        dispose() {
            dispatcher.dispatch(menu, false);
            controller.destroy();
            if (descriptor) Object.defineProperty(globalThis, "document", descriptor);
            else delete (globalThis as any).document;
        },
    };
}
const drain = async () => { for (let n = 0; n < 12; n++) await Promise.resolve(); };

test("ordinary original-shell slide-out waits for its actual hidden toggle and cleans both listeners", async () => {
    const f = fixture();
    try {
        let settled = false;
        const wait = f.controller.hideSidebarButtons().then(() => { settled = true; });
        await drain();
        expect(f.count()).toBe(1);
        expect(settled).toBe(false);
        expect(f.listeners.size).toBe(1);
        expect(f.document.listeners.size).toBe(1);
        f.toggle(true);
        f.document.change("visible");
        await drain();
        expect(settled).toBe(false);
        f.toggle(false);
        await wait;
        expect(f.listeners.size).toBe(0);
        expect(f.document.listeners.size).toBe(0);
        f.document.change("hidden");
        expect(f.count()).toBe(1);
    } finally { f.dispose(); }
});

test("locking or hiding during a genuine awaited main-menu route transition releases navigation without waiting for RAF", async () => {
    const f = fixture();
    try {
        const visits: string[] = [];
        f.controller.addScreen(MainMenuScreenType.Home, {
            onEnter() { visits.push("home"); },
            async onLeave() { await f.controller.hideSidebarButtons(); visits.push("left"); },
        });
        f.controller.addScreen(MainMenuScreenType.ModSelection, {
            onEnter() { visits.push("next"); }, onLeave() {},
        });
        await f.controller.goToScreenBlocking(MainMenuScreenType.Home);
        let settled = false;
        const route = f.controller.goToScreenBlocking(MainMenuScreenType.ModSelection).then(() => { settled = true; });
        await drain();
        expect(visits).toEqual(["home"]);
        expect(f.count()).toBe(1);
        expect(f.listeners.size).toBe(1);
        f.document.change("hidden");
        await drain();
        expect(settled).toBe(true);
        await route;
        expect(visits).toEqual(["home", "left", "next"]);
        expect(f.controller.getCurrentScreenType()).toBe(MainMenuScreenType.ModSelection);
        expect(f.listeners.size).toBe(0);
        expect(f.document.listeners.size).toBe(0);
        f.document.change("visible");
        f.toggle(false);
        expect(visits).toEqual(["home", "left", "next"]);
    } finally { f.dispose(); }
});

test("an already hidden document retains the existing immediate collapse with no listeners", async () => {
    const f = fixture();
    try {
        f.document.change("hidden");
        await f.controller.hideSidebarButtons();
        expect(f.count()).toBe(1);
        expect(f.listeners.size).toBe(0);
        expect(f.document.listeners.size).toBe(0);
        await f.controller.hideSidebarButtons();
        expect(f.count()).toBe(1);
    } finally { f.dispose(); }
});

test("an exception during synchronous collapse rejects and removes both attached listeners", async () => {
    const f = fixture();
    try {
        f.failHide(new Error("synthetic collapse rejection"));
        await expect(f.controller.hideSidebarButtons()).rejects.toThrow("synthetic collapse rejection");
        expect(f.listeners.size).toBe(0);
        expect(f.document.listeners.size).toBe(0);
    } finally { f.dispose(); }
});

test("destroying the controller during a visible pending slide rejects navigation and detaches both listeners", async () => {
    const f = fixture();
    try {
        const visits: string[] = [];
        f.controller.addScreen(MainMenuScreenType.Home, {
            onEnter() { visits.push("home"); },
            async onLeave() { await f.controller.hideSidebarButtons(); visits.push("left"); },
            destroy() { visits.push("home-destroyed"); },
        });
        f.controller.addScreen(MainMenuScreenType.ModSelection, {
            onEnter() { visits.push("next"); }, onLeave() {},
            destroy() { visits.push("next-destroyed"); },
        });
        await f.controller.goToScreenBlocking(MainMenuScreenType.Home);
        let outcome: unknown;
        const route = f.controller.goToScreenBlocking(MainMenuScreenType.ModSelection).then(
            () => { outcome = "resolved"; }, error => { outcome = error; },
        );
        await drain();
        expect(f.count()).toBe(1);
        expect(f.listeners.size).toBe(1);
        expect(f.document.listeners.size).toBe(1);
        f.controller.destroy();
        await drain();
        expect(outcome).toBeInstanceOf(Error);
        expect((outcome as Error).message).toBe("Main menu destroyed during sidebar hide");
        await route;
        expect(f.listeners.size).toBe(0);
        expect(f.document.listeners.size).toBe(0);
        expect(f.controller.getCurrentScreenType()).toBeUndefined();
        f.document.change("hidden");
        f.toggle(false);
        await drain();
        expect(visits).toEqual(["home", "home-destroyed", "next-destroyed"]);
        expect(f.controller.getCurrentScreenType()).toBeUndefined();
        expect(f.count()).toBe(1);
    } finally { f.dispose(); }
});
