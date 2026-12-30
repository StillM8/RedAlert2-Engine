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
