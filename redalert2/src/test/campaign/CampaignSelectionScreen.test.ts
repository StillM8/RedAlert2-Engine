import { describe, expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { parseCampaignIni } from "@/campaign/CampaignIniParser";
import { CampaignCatalogService } from "@/campaign/CampaignService";
import type { CampaignCatalog } from "@/campaign/CampaignTypes";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { MemArchive } from "@/data/vfs/MemArchive";
import { VirtualFileSystem } from "@/data/vfs/VirtualFileSystem";
import { IniSourceLoader, PhobosIncludeError } from "@/engine/IniSourceLoader";
import { ErrorHandler } from "@/ErrorHandler";
import { CampaignSelectionScreen } from "@/gui/screen/mainMenu/campaign/CampaignSelectionScreen";
import { MainMenuScreenType, ScreenType } from "@/gui/screen/ScreenType";
import { MainMenuRoute } from "@/gui/screen/mainMenu/MainMenuRoute";
import { MainMenuController } from "@/gui/screen/mainMenu/MainMenuController";
import { RootController } from "@/gui/screen/RootController";
import { EventDispatcher } from "@/util/event";

function catalog() {
    return parseCampaignIni({
        battle: [{ fileName: "battlemd.ini", ini: new IniFile("[Battles]\n1=ALL1\n[ALL1]\nScenario=all01.map\n") }],
        battleClients: [],
        mission: [],
        mapSelection: [],
        ui: [],
    });
}

describe("campaign selection screen", () => {
    test("renders a catalog, updates options, and hands a launch to GameScreen", async () => {
        const strings = {
            get: (key: string) => key === "GUI:Campaign" ? "Campaign" : key,
            has: () => false,
        };
        const rendered: any[] = [];
        const controller = {
            toggleMainVideo: () => undefined,
            setMainComponent: (component: any) => rendered.push(component),
            setSidebarButtons: () => undefined,
            showSidebarButtons: () => undefined,
        };
        const rootController = {
            calls: [] as Array<{ screenType: ScreenType; params: any }>,
            goToScreen(screenType: ScreenType, params: any) {
                this.calls.push({ screenType, params });
            },
        };
        const screen = new CampaignSelectionScreen(
            strings,
            { render: () => [{}] },
            rootController,
            undefined,
            { catalog: catalog() },
        );
        (screen as any).controller = controller;
        await screen.onEnter({});
        expect(screen.getCatalog()?.campaigns).toHaveLength(1);
        screen.setDifficulty("hard");
        const launch = screen.launchSelected();
        expect(launch?.difficulty).toBe("hard");
        expect(rootController.calls[0].screenType).toBe(ScreenType.Game);
        expect(rootController.calls[0].params.campaignLaunch).toBe(launch);
        expect(rootController.calls[0].params.gameOpts.difficulty).toBe("hard");
        expect(MainMenuScreenType.CampaignSelection).toBe(23);
    });
});

function mount(vfs: VirtualFileSystem, id: string, files: Record<string, string>) {
    const archive = new MemArchive();
    for (const [name, text] of Object.entries(files)) {
        archive.addFile(VirtualFile.fromBytes(new TextEncoder().encode(text), name));
    }
    vfs.addArchive(archive, id);
}

function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
}

type Button = { label: string; disabled?: boolean; onClick: () => unknown };
function recoveryFixture(service: CampaignCatalogService) {
    const dialogs: Array<{ text: string; button?: string; dismiss?: () => void }> = [];
    const errors: unknown[] = [];
    const menus: Button[][] = [];
    const rendered: any[] = [];
    const props: any[] = [];
    const routes: MainMenuScreenType[] = [];
    const launches: Array<{ type: ScreenType; params: any }> = [];
    const strings = {
        get: (key: string) => key === "GUI:CampaignLoadError" ? "Could not load campaigns. Retry." : key,
    };
    const errorHandler = new ErrorHandler({
        show: (text, button, dismiss) => dialogs.push({ text, button, dismiss }),
    }, strings);
    const screen = new CampaignSelectionScreen(
        strings,
        { render: element => { props.push(element.props.props); return [{}]; } },
        { goToScreen: (type, params) => launches.push({ type, params }) },
        undefined,
        { service, errorHandler: { handle: (error, message, callback) => {
            errors.push(error); errorHandler.handle(error, message, callback);
        } } },
    );
    screen.setController({
        toggleMainVideo: () => {},
        setMainComponent: (el: unknown) => rendered.push(el),
        setSidebarButtons: (items: Button[]) => menus.push(items),
        showSidebarButtons: () => {},
        hideSidebarButtons: async () => {},
        goToScreen: (type: MainMenuScreenType) => routes.push(type),
        popScreen: () => { throw Error("unexpected pop instead of safe failure recovery"); },
    });
    const buttons = () => menus.at(-1) ?? [];
    const click = (label: string) => {
        const item = buttons().find(b => b.label === label);
        if (!item || item.disabled) throw Error("missing enabled menu button: " + label);
        return item.onClick();
    };
    return { screen, dialogs, errors, menus, rendered, props, routes, launches, buttons, click };
}

function queuedService() {
    const service = new CampaignCatalogService();
    const pending: ReturnType<typeof deferred<CampaignCatalog>>[] = [];
    service.loadAsync = () => {
        const next = deferred<CampaignCatalog>();
        pending.push(next);
        return next.promise;
    };
    return { service, pending };
}

function namedCatalog(id: string) {
    return parseCampaignIni({
        battle: [{ fileName: "battle.ini", ini: new IniFile("[Battles]\n1=" + id + "\n[" + id + "]\nScenario=" + id + ".map") }],
        battleClients: [], mission: [], mapSelection: [], ui: [],
    });
}

describe("campaign catalog startup recovery", () => {
    test("a real effective-INI dependency failure stays explicit and retries only after content is repaired", async () => {
        const vfs = new VirtualFileSystem(undefined, { info() {}, warn() {}, error() {} });
        mount(vfs, "campaign-startup-authored-root", {
            "battle.ini": "[$Include]\n1=campaign-dependency.ini",
        });
        // The supported strict include loader is selected explicitly; stock
        // catalog loading keeps its existing default include policy.
        const service = new CampaignCatalogService(vfs, "ra2", {
            iniSourceLoader: new IniSourceLoader(vfs, () => false, () => true),
        });
        const f = recoveryFixture(service);
        const returnTo = new MainMenuRoute(MainMenuScreenType.Home, { authored: "home-fallback" });
        await f.screen.onEnter({ returnTo });
        expect(f.errors).toHaveLength(1);
        expect(f.errors[0]).toBeInstanceOf(PhobosIncludeError);
        expect((f.errors[0] as PhobosIncludeError).code).toBe("PHOBOS_INCLUDE_MISSING");
        expect(f.dialogs.map(d => [d.text, d.button])).toEqual([["Could not load campaigns. Retry.", "GUI:Ok"]]);
        expect(f.screen.getCatalog()).toBeUndefined();
        expect(f.screen.launchSelected()).toBeUndefined();
        expect(f.rendered).toEqual([]);
        expect(f.buttons().map(b => b.label)).toEqual(["GUI:Retry", "GUI:Back"]);
        f.dialogs[0].dismiss!();
        expect(f.routes).toEqual([]);
        const oldRetry = f.buttons()[0].onClick, oldBack = f.buttons()[1].onClick;
        mount(vfs, "campaign-startup-authored-repaired", {
            "campaign-dependency.ini": "[Battles]\n1=RECOVERED\n[RECOVERED]\nScenario=entry.map",
        });
        await f.click("GUI:Retry");
        expect(f.screen.getCatalog()?.campaigns.map(c => c.id)).toEqual(["RECOVERED"]);
        expect(f.buttons().map(b => b.label)).toEqual(["GUI:StartGame", "GUI:Back"]);
        expect(f.rendered).toHaveLength(1);
        expect(f.errors).toHaveLength(1);
        oldRetry(); oldBack();
        expect(f.routes).toEqual([]);
        f.click("GUI:StartGame");
        expect(f.launches).toHaveLength(1);
        expect(f.launches[0].type).toBe(ScreenType.Game);
        expect(f.launches[0].params.campaignLaunch.mapFile).toBe("entry.map");
        expect(f.launches[0].params.returnTo).toBe(returnTo);
    });

    test("a current rejection still offers safe Home recovery after native OK", async () => {
        const { service, pending } = queuedService(), f = recoveryFixture(service);
        const entry = f.screen.onEnter();
        pending[0].reject(Error("authored catalog unavailable"));
        await entry;
        expect(f.buttons().map(b => b.label)).toEqual(["GUI:Retry", "GUI:Back"]);
        f.dialogs[0].dismiss!();
        f.click("GUI:Back");
        expect(f.routes).toEqual([MainMenuScreenType.Home]);
        expect(f.launches).toEqual([]);
    });

    for (const rejectOld of [false, true]) {
        test("an abandoned catalog " + (rejectOld ? "rejection" : "completion") + " cannot replace a newer campaign", async () => {
            const { service, pending } = queuedService(), f = recoveryFixture(service);
            const old = f.screen.onEnter();
            await f.screen.onLeave();
            const next = f.screen.onEnter();
            pending[1].resolve(namedCatalog("NEW"));
            await next;
            if (rejectOld) pending[0].reject(Error("abandoned old request"));
            else pending[0].resolve(namedCatalog("OLD"));
            await old;
            expect(f.screen.getCatalog()?.campaigns[0].id).toBe("NEW");
            expect(f.rendered).toHaveLength(1);
            expect(f.errors).toEqual([]);
            expect(f.dialogs).toEqual([]);
            expect(f.screen.launchSelected()?.mapFile).toBe("NEW.map");
        });
    }

    test("a stale view and native modal OK cannot navigate from a newer startup", async () => {
        const { service, pending } = queuedService(), f = recoveryFixture(service);
        const old = f.screen.onEnter();
        pending[0].resolve(namedCatalog("OLD"));
        await old;
        const oldProps = f.props[0], oldStart = f.buttons()[0].onClick;
        await f.screen.onLeave();
        const failure = f.screen.onEnter();
        pending[1].reject(Error("current catalog unavailable"));
        await failure;
        expect(f.dialogs).toHaveLength(1);
        expect(f.screen.getCatalog()).toBeUndefined();
        expect(f.screen.launchSelected()).toBeUndefined();
        const retry = f.click("GUI:Retry");
        pending[2].resolve(namedCatalog("NEW"));
        await retry;
        oldProps.onSelect(namedCatalog("WRONG").campaigns[0]);
        oldProps.onDifficultyChange("hard");
        oldProps.onLaunch();
        oldStart();
        f.dialogs[0].dismiss!();
        expect(f.routes).toEqual([]);
        expect(f.launches).toEqual([]);
        const launch = f.screen.launchSelected();
        expect(launch?.mapFile).toBe("NEW.map");
        expect(launch?.difficulty).toBe("normal");
    });

    for (const rejectOld of [false, true]) {
        test("destroy invalidates an outstanding catalog " + (rejectOld ? "rejection" : "completion"), async () => {
            const { service, pending } = queuedService(), f = recoveryFixture(service);
            const entry = f.screen.onEnter();
            f.screen.destroy();
            if (rejectOld) pending[0].reject(Error("destroyed old request"));
            else pending[0].resolve(namedCatalog("OLD"));
            await entry;
            expect(f.screen.getCatalog()).toBeUndefined();
            expect(f.rendered).toEqual([]);
            expect(f.dialogs).toEqual([]);
            expect(f.screen.launchSelected()).toBeUndefined();
        });
    }
});


async function actualCampaignMenu(beforeRootLeave?: () => Promise<void>) {
    const errors: string[] = [], contents: unknown[] = [], titles: string[] = [], launches: any[] = [];
    const toggle = new EventDispatcher<object, boolean>();
    let buttons: Button[] = [], props: any, collapsed = false, failHide = false;
    const menu = {
        setSidebarTitle: (title: string) => titles.push(title),
        setContentComponent: (value: unknown) => contents.push(value),
        setButtons: (value: Button[]) => { buttons = value; },
        isSidebarCollapsed: () => collapsed,
        onSidebarToggle: toggle,
        hideButtons() {
            if (failHide) { failHide = false; throw new Error("authored hide refusal"); }
            collapsed = true; toggle.dispatch(menu, false);
        },
        showButtons() { collapsed = false; },
    };
    const root = new RootController(), controller = new MainMenuController(menu);
    const fixtureCatalog = parseCampaignIni({
        battle: [{ fileName: "battle.ini", ini: new IniFile(
            "[Battles]\n1=FIRST\n2=SECOND\n[FIRST]\nScenario=first.map\n[SECOND]\nScenario=second.map") }],
        battleClients: [], mission: [], mapSelection: [], ui: [],
    });
    const route = new MainMenuRoute(MainMenuScreenType.Home, { authored: "return" });
    const screen = new CampaignSelectionScreen({ get: key => key },
        { render: element => { props = element.props.props; return [{}]; } }, root, undefined,
        { catalog: fixtureCatalog, errorHandler: { handle: (_error, message) => errors.push(message) } });
    screen.setController(controller);
    controller.addScreen(MainMenuScreenType.CampaignSelection, screen);
    controller.addScreen(MainMenuScreenType.Home, { title: "Home sentinel", onEnter: () => {},
        onLeave() {}, onStack() {}, onUnstack() {} });
    root.addScreen(ScreenType.MainMenuRoot, {
        async onEnter() {
            await controller.pushScreen(MainMenuScreenType.Home);
            await controller.pushScreen(MainMenuScreenType.CampaignSelection, { returnTo: route });
        },
        async onLeave() {
            if (beforeRootLeave) await beforeRootLeave();
            while (controller.getCurrentScreen()) await controller.leaveCurrentScreen();
        },
    });
    root.addScreen(ScreenType.Game, { onEnter: params => { launches.push(params); }, onLeave() {} });
    await root.pushScreen(ScreenType.MainMenuRoot);
    return { root, controller, screen, fixtureCatalog, route, errors, contents, titles, launches,
        props: () => props, buttons: () => buttons, button: (label: string) => buttons.find(b => b.label === label)!,
        failNextHide: () => { failHide = true; }, destroy() { controller.destroy(); root.destroy(); } };
}

describe("campaign actual controller navigation ownership", () => {
    test("actual campaign launch hide refusal restores selected mission and fresh retry controls", async () => {
        const f = await actualCampaignMenu();
        try {
            f.screen.selectCampaign(f.fixtureCatalog.campaigns[1]);
            f.screen.setDifficulty("hard");
            f.screen.setBuildOffAlly(true);
            const oldProps = f.props(), oldStart = f.button("GUI:StartGame"), oldBack = f.button("GUI:Back");
            f.failNextHide();
            await oldStart.onClick();
            expect(f.root.getCurrentScreenType()).toBe(ScreenType.MainMenuRoot);
            expect(f.controller.getCurrentScreen()).toBe(f.screen);
            expect(f.contents.at(-1)).toBeDefined();
            expect(f.titles.at(-1)).toBe("GUI:Campaign");
            expect(f.props()).not.toBe(oldProps);
            expect(f.props().selected).toBe(f.fixtureCatalog.campaigns[1]);
            expect(f.props().difficulty).toBe("hard");
            expect(f.props().buildOffAlly).toBe(true);
            expect(f.errors).toHaveLength(1);
            await oldStart.onClick(); await oldBack.onClick(); oldProps.onLaunch();
            expect(f.launches).toEqual([]);
            await f.button("GUI:StartGame").onClick();
            expect(f.root.getCurrentScreenType()).toBe(ScreenType.Game);
            expect(f.launches).toHaveLength(1);
            expect(f.launches[0].campaignLaunch).toBe(f.screen.getLastLaunch());
            expect(f.launches[0].campaignLaunch).toMatchObject({ mapFile: "second.map", difficulty: "hard", buildOffAlly: true });
            expect(f.launches[0].returnTo).toBe(f.route);
        } finally { f.destroy(); }
    });

    test("pending campaign departure admits one launch and ignores competing controls", async () => {
        const gate = deferred<void>(), entered = deferred<void>();
        const f = await actualCampaignMenu(() => { entered.resolve(); return gate.promise; });
        try {
            const old = f.props(), start = f.button("GUI:StartGame"), back = f.button("GUI:Back");
            const pending = start.onClick();
            await entered.promise;
            await start.onClick(); await back.onClick(); old.onLaunch();
            old.onSelect(f.fixtureCatalog.campaigns[1]); old.onDifficultyChange("hard"); old.onBuildOffAllyChange(true);
            expect(f.screen.launchSelected()).toBeUndefined();
            expect(f.launches).toEqual([]);
            gate.resolve(); await pending;
            expect(f.launches).toHaveLength(1);
            expect(f.launches[0].campaignLaunch).toMatchObject({ mapFile: "first.map", difficulty: "normal", buildOffAlly: false });
            expect(f.errors).toEqual([]);
        } finally { f.destroy(); }
    });

    test("stale campaign departure rejection cannot report or replace a newer view", async () => {
        const gate = deferred<void>(), entered = deferred<void>();
        const f = await actualCampaignMenu(() => { entered.resolve(); return gate.promise; });
        try {
            const pending = f.button("GUI:StartGame").onClick();
            await entered.promise;
            await f.controller.goToScreenBlocking(MainMenuScreenType.CampaignSelection, { returnTo: f.route });
            f.screen.selectCampaign(f.fixtureCatalog.campaigns[1]);
            const props = f.props(), buttons = f.buttons(), titles = [...f.titles], contents = [...f.contents];
            gate.reject(new Error("abandoned departure")); await pending;
            expect(f.controller.getCurrentScreen()).toBe(f.screen);
            expect(f.props()).toBe(props);
            expect(f.buttons()).toBe(buttons);
            expect(f.titles).toEqual(titles);
            expect(f.contents).toEqual(contents);
            expect(f.errors).toEqual([]);
            expect(f.launches).toEqual([]);
        } finally { f.destroy(); }
    });

    test("actual campaign Back hide refusal restores fresh Back and can return Home", async () => {
        const f = await actualCampaignMenu();
        try {
            const oldBack = f.button("GUI:Back");
            f.failNextHide(); await oldBack.onClick();
            expect(f.controller.getCurrentScreen()).toBe(f.screen);
            expect(f.errors).toHaveLength(1);
            expect(f.button("GUI:Back")).not.toBe(oldBack);
            await oldBack.onClick();
            expect(f.controller.getCurrentScreen()).toBe(f.screen);
            await f.button("GUI:Back").onClick();
            expect(f.controller.getCurrentScreenType()).toBe(MainMenuScreenType.Home);
            expect(f.titles.at(-1)).toBe("Home sentinel");
        } finally { f.destroy(); }
    });
});
