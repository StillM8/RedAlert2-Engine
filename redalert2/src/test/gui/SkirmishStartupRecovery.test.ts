import { expect, spyOn, test } from "bun:test";
import { ErrorHandler } from "@/ErrorHandler";
import { IniFile } from "@/data/IniFile";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { Engine } from "@/engine/Engine";
import { MapList } from "@/engine/MapList";
import { GameModes } from "@/game/ini/GameModes";
import { MainMenuScreenType, ScreenType } from "@/gui/screen/ScreenType";
import { RootController } from "@/gui/screen/RootController";
import { SlotOccupation } from "@/gui/screen/mainMenu/lobby/component/viewmodel/lobby";
import { AiDifficulty } from "@/game/gameopts/GameOpts";

const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
if (!previousWindow) Object.defineProperty(globalThis, "window", { configurable: true, value: {} });
const { SkirmishScreen } = await import("@/gui/screen/mainMenu/lobby/SkirmishScreen");
if (!previousWindow) Reflect.deleteProperty(globalThis, "window");

function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
}
const settle = () => new Promise<void>(resolve => setTimeout(resolve, 0));

async function fixture(run: (f: {
    screen: InstanceType<typeof SkirmishScreen>;
    catalogs: ReturnType<typeof deferred<MapList>>[];
    maps: ReturnType<typeof deferred<VirtualFile>>[];
    catalog: MapList;
    map: VirtualFile;
    dialogs: { message: string; button?: string; dismiss?: () => void }[];
    routes: MainMenuScreenType[];
    video: boolean[];
    buttons: string[][];
    buttonViews: { label: string; onClick: () => void }[][];
    forms: any[];
    launchAttempts: any[][];
    launches: any[][];
    launchFailures: Error[];
}) => Promise<void>, allowLaunch = false, actualRoot?: RootController) {
    const beforeWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    Object.defineProperty(globalThis, "window", { configurable: true, writable: true, value: {} });
    const modes = new GameModes(new IniFile("[Battle]\n1=Standard,desc,std.ini,standard,yes"), () => new IniFile());
    const catalog = new MapList(modes);
    const map = VirtualFile.fromBytes(new TextEncoder().encode(
        "[Basic]\nName=Startup fixture\nGameMode=standard\n[Waypoints]\n0=1001\n1=2002"), "startup.map");
    catalog.addFromMapFile(map);
    const catalogs: ReturnType<typeof deferred<MapList>>[] = [];
    const maps: ReturnType<typeof deferred<VirtualFile>>[] = [];
    const dialogs: { message: string; button?: string; dismiss?: () => void }[] = [];
    const routes: MainMenuScreenType[] = [];
    const video: boolean[] = [];
    const buttons: string[][] = [];
    const buttonViews: { label: string; onClick: () => void }[][] = [];
    const forms: any[] = [];
    const launchAttempts: any[][] = [];
    const launches: any[][] = [];
    const launchFailures: Error[] = [];
    const catalogLoad = spyOn(Engine, "loadMapList").mockImplementation(() => {
        const next = deferred<MapList>(); catalogs.push(next); return next.promise;
    });
    const strings = { get: (key: string) => key };
    const box = {
        show: (message: string, button?: string, dismiss?: () => void) => dialogs.push({ message, button, dismiss }),
        confirm: async () => true,
    };
    const screen = new SkirmishScreen(
        actualRoot ?? { createGameBlocking: (...args: any[]) => {
            if (!allowLaunch) throw new Error("unexpected match launch");
            launchAttempts.push(args);
            const failure = launchFailures.shift();
            if (failure) throw failure;
            launches.push(args);
            return Promise.resolve();
        } },
        new ErrorHandler(box, strings), box, strings,
        { mpDialogSettings: {}, getMultiplayerCountries: () => [], getMultiplayerColors: () => new Map() },
        { render: (element: any) => {
            forms.push(element.props.props);
            return [{}];
        } },
        { load: () => { const next = deferred<VirtualFile>(); maps.push(next); return next.promise; } },
        catalog, modes, { getItem: () => undefined, setItem: () => {}, removeItem: () => {} },
    );
    screen.setController({
        toggleMainVideo: (show: boolean) => video.push(show),
        toggleSidebarPreview: () => {}, setSidebarPreview: () => {},
        getSidebarPreviewSize: () => ({ width: 0, height: 0 }),
        setMainComponent: () => {}, setSidebarMpContent: () => {},
        setSidebarButtons: (items: { label: string; onClick: () => void }[]) => {
            buttons.push(items.map(item => item.label));
            buttonViews.push(items);
        },
        showSidebarButtons: () => {}, hideSidebarButtons: async () => {},
        goToScreen: (type: MainMenuScreenType) => {
            routes.push(type);
            if (allowLaunch) void screen.onLeave();
        },
        pushScreen: (type: MainMenuScreenType) => {
            routes.push(type);
            if (allowLaunch) void screen.onStack();
        },
    });
    try {
        await run({ screen, catalogs, maps, catalog, map, dialogs, routes, video, buttons,
            buttonViews, forms, launchAttempts, launches, launchFailures });
    } finally {
        await screen.onLeave();
        catalogLoad.mockRestore();
        if (beforeWindow) Object.defineProperty(globalThis, "window", beforeWindow);
        else Reflect.deleteProperty(globalThis, "window");
    }
}

test("failed skirmish catalog load presents the existing dismissable menu error and returns Home", async () =>
    fixture(async f => {
        const enter = f.screen.onEnter();
        f.catalogs[0].reject(new Error("authored unavailable catalog"));
        await enter;
        expect(f.dialogs.map(d => [d.message, d.button])).toEqual([["WOL:MatchErrorCreatingGame", "GUI:Ok"]]);
        expect(f.maps).toHaveLength(0);
        expect(f.video).toEqual([]);
        expect(f.routes).toEqual([]);
        f.dialogs[0].dismiss!();
        expect(f.routes).toEqual([MainMenuScreenType.Home]);
        // The next attempt can initialize normally; the failure does not lock the error handler.
        const retry = f.screen.onEnter();
        f.catalogs[1].resolve(f.catalog);
        await retry;
        f.maps[0].resolve(f.map);
        await settle();
        expect(f.buttons[0]).toContain("GUI:StartGame");
        expect(f.dialogs).toHaveLength(1);
    }));

test("a current initial-map DownloadError retains the existing localized error route", async () =>
    fixture(async f => {
        const enter = f.screen.onEnter();
        f.catalogs[0].resolve(f.catalog);
        await enter;
        f.maps[0].reject(Object.assign(new Error("authored map transfer failure"), { name: "DownloadError" }));
        await settle();
        expect(f.dialogs.map(d => [d.message, d.button])).toEqual([["TXT_DOWNLOAD_FAILED", "GUI:Ok"]]);
        expect(f.buttons).toEqual([]);
        f.dialogs[0].dismiss!();
        expect(f.routes).toEqual([MainMenuScreenType.Home]);
    }));

test("abandoned catalog rejection does not show an error or navigate the next screen", async () =>
    fixture(async f => {
        const old = f.screen.onEnter();
        await f.screen.onLeave();
        f.catalogs[0].reject(new Error("late catalog failure"));
        await old;
        expect([f.dialogs.length, f.routes.length, f.video.length, f.maps.length]).toEqual([0, 0, 0, 0]);
    }));

test("late catalog success cannot replace a newer startup", async () =>
    fixture(async f => {
        const old = f.screen.onEnter();
        await f.screen.onLeave();
        const current = f.screen.onEnter();
        f.catalogs[1].resolve(f.catalog);
        await current;
        f.catalogs[0].resolve(f.catalog);
        await old;
        expect(f.maps).toHaveLength(1);
        expect(f.video).toEqual([false]);
        f.maps[0].resolve(f.map);
        await settle();
        expect(f.buttons).toHaveLength(1);
        expect(f.buttons[0]).toContain("GUI:StartGame");
        expect(f.dialogs).toEqual([]);
    }));

test("old initial-map failure is ignored after re-entry while the new startup remains usable", async () =>
    fixture(async f => {
        const old = f.screen.onEnter();
        f.catalogs[0].resolve(f.catalog);
        await old;
        await f.screen.onLeave();
        const current = f.screen.onEnter();
        f.catalogs[1].resolve(f.catalog);
        await current;
        f.maps[0].reject(new Error("late initial-map failure"));
        f.maps[1].resolve(f.map);
        await settle();
        expect(f.dialogs).toEqual([]);
        expect(f.routes).toEqual([]);
        expect(f.buttons).toHaveLength(1);
        expect(f.buttons[0]).toContain("GUI:StartGame");
    }));

test("an old dialog's OK cannot navigate Home after a fresh startup", async () =>
    fixture(async f => {
        const old = f.screen.onEnter();
        f.catalogs[0].reject(new Error("catalog failure"));
        await old;
        expect(f.dialogs).toHaveLength(1);
        await f.screen.onLeave();
        const current = f.screen.onEnter();
        f.catalogs[1].resolve(f.catalog);
        await current;
        f.maps[0].resolve(f.map);
        await settle();
        f.dialogs[0].dismiss!();
        expect(f.routes).toEqual([]);
        expect(f.buttons).toHaveLength(1);
    }));

test("destroy invalidates outstanding initialization even without onLeave", async () =>
    fixture(async f => {
        const enter = f.screen.onEnter();
        f.catalogs[0].resolve(f.catalog);
        await enter;
        f.screen.destroy();
        f.maps[0].reject(new Error("late failure after root destruction"));
        await settle();
        expect([f.dialogs.length, f.routes.length, f.buttons.length]).toEqual([0, 0, 0]);
    }));


type StartupFixture = Parameters<Parameters<typeof fixture>[0]>[0];
async function enterPlayable(f: StartupFixture): Promise<void> {
    const enter = f.screen.onEnter();
    f.catalogs.at(-1)!.resolve(f.catalog);
    await enter;
    f.maps.at(-1)!.resolve(f.map);
    await settle();
}
function button(f: StartupFixture, label: string, index = f.buttonViews.length - 1) {
    return f.buttonViews[index].find(b => b.label === label)!.onClick;
}

test("one current skirmish lobby admits exactly one launch across repeated Start and retained debug callbacks", async () =>
    fixture(async f => {
        await enterPlayable(f);
        const start = button(f, "GUI:StartGame");
        const debugStart = (window as any).__ra2debug.skirmishLobby.startGame;
        start();
        start();
        debugStart();
        button(f, "GUI:ChooseMap")();
        button(f, "GUI:Back")();
        expect(f.launchAttempts).toHaveLength(1);
        expect(f.launches).toHaveLength(1);
        expect(f.routes).toEqual([]);
        const [id, time, server, player, opts, solo, tournament, transfer, privateGame] = f.launches[0];
        expect([id, server, player, solo, tournament, transfer, privateGame]).toEqual(
            ["0", "", "Player 1", true, false, false, false]);
        expect(time % 1000).toBe(0);
        expect(opts.mapName).toBe("startup.map");
        expect(opts.aiPlayers.filter(Boolean)).toHaveLength(1);
    }, true));

test("map chooser stacking invalidates the old Start and only the fresh returned lobby can launch", async () =>
    fixture(async f => {
        await enterPlayable(f);
        const oldStart = button(f, "GUI:StartGame");
        const oldDebug = (window as any).__ra2debug.skirmishLobby.startGame;
        button(f, "GUI:ChooseMap")();
        oldStart();
        oldDebug();
        await settle();
        expect(f.routes).toEqual([MainMenuScreenType.MapSelection]);
        expect(f.launchAttempts).toEqual([]);
        f.screen.onUnstack();
        oldStart();
        oldDebug();
        expect(f.launchAttempts).toEqual([]);
        button(f, "GUI:StartGame")();
        expect(f.launches).toHaveLength(1);
    }, true));

test("Back and re-entry discard retained callbacks but permit a fresh valid launch", async () =>
    fixture(async f => {
        await enterPlayable(f);
        const oldStart = button(f, "GUI:StartGame");
        const oldDebug = (window as any).__ra2debug.skirmishLobby.startGame;
        button(f, "GUI:Back")();
        oldStart();
        oldDebug();
        await settle();
        expect(f.routes).toEqual([MainMenuScreenType.Home]);
        expect(f.launchAttempts).toEqual([]);
        await enterPlayable(f);
        oldStart();
        oldDebug();
        expect(f.launchAttempts).toEqual([]);
        button(f, "GUI:StartGame")();
        button(f, "GUI:StartGame")();
        expect(f.launches).toHaveLength(1);
    }, true));

test("invalid AI count does not consume Start admission and the corrected lobby can launch", async () =>
    fixture(async f => {
        await enterPlayable(f);
        const form = f.forms.at(-1);
        form.onSlotChange(SlotOccupation.Open, 1);
        const start = button(f, "GUI:StartGame");
        start();
        expect(f.launchAttempts).toEqual([]);
        expect(f.dialogs.map(d => d.message)).toEqual(["TXT_NEED_AT_LEAST_TWO_PLAYERS"]);
        form.onSlotChange(SlotOccupation.Occupied, 1, AiDifficulty.Medium);
        start();
        start();
        expect(f.launches).toHaveLength(1);
        expect(f.launchAttempts).toHaveLength(1);
    }, true));

test("a synchronous root launch exception reports the error and releases only the same lobby for retry", async () =>
    fixture(async f => {
        await enterPlayable(f);
        const start = button(f, "GUI:StartGame");
        f.launchFailures.push(new Error("authored synchronous transition rejection"));
        start();
        expect(f.launchAttempts).toHaveLength(1);
        expect(f.launches).toEqual([]);
        expect(f.dialogs.map(d => [d.message, d.button])).toEqual([["WOL:MatchErrorCreatingGame", "GUI:Ok"]]);
        f.dialogs[0].dismiss!();
        expect(f.routes).toEqual([]);
        start();
        start();
        expect(f.launchAttempts).toHaveLength(2);
        expect(f.launches).toHaveLength(1);
    }, true));

test("destroyed lobby Start from a retained sidebar or debug callback cannot launch", async () =>
    fixture(async f => {
        await enterPlayable(f);
        const start = button(f, "GUI:StartGame");
        const debugStart = (window as any).__ra2debug.skirmishLobby.startGame;
        f.screen.destroy();
        start();
        debugStart();
        expect(f.launchAttempts).toEqual([]);
    }, true));


test("real root-controller pre-leave asynchronous rejection releases the same skirmish lobby for retry", async () => {
    const root = new RootController({});
    try {
        await fixture(async f => {
            const leaveGate = deferred<void>();
            const entered: any[] = [];
            let leaves = 0;
            root.addScreen(ScreenType.MainMenuRoot, {
                onEnter() {},
                onLeave: () => ++leaves === 1 ? leaveGate.promise : f.screen.onLeave(),
            });
            root.addScreen(ScreenType.Game, { onEnter: params => { entered.push(params); }, onLeave() {} });
            await root.pushScreen(ScreenType.MainMenuRoot);
            await enterPlayable(f);
            const start = button(f, "GUI:StartGame");
            start();
            start();
            expect(leaves).toBe(1);
            expect(entered).toEqual([]);
            leaveGate.reject(new Error("authored asynchronous root leave rejection"));
            await settle();
            expect(f.dialogs.map(d => [d.message, d.button])).toEqual([["WOL:MatchErrorCreatingGame", "GUI:Ok"]]);
            expect(root.getCurrentScreenType()).toBe(ScreenType.MainMenuRoot);
            f.dialogs[0].dismiss!();
            start();
            start();
            await settle();
            expect(leaves).toBe(2);
            expect(entered).toHaveLength(1);
            expect(entered[0]).toMatchObject({ create: true, gameId: "0", gservUrl: "", playerName: "Player 1", singlePlayer: true, tournament: false, mapTransfer: false, createPrivateGame: false });
            expect(entered[0].gameOpts.mapName).toBe("startup.map");
            expect(root.getCurrentScreenType()).toBe(ScreenType.Game);
        }, true, root);
    } finally {
        root.destroy();
    }
});

test("real root-controller rejection after old Skirmish leaves cannot release or report against a newly admitted view", async () => {
    const root = new RootController({});
    try {
        await fixture(async f => {
            const oldGate = deferred<void>();
            const newGate = deferred<void>();
            const entered: any[] = [];
            let leaves = 0;
            root.addScreen(ScreenType.MainMenuRoot, {
                onEnter() {},
                onLeave: async () => {
                    if (++leaves === 1) {
                        await f.screen.onLeave();
                        await oldGate.promise;
                    }
                    else {
                        await newGate.promise;
                        await f.screen.onLeave();
                    }
                },
            });
            root.addScreen(ScreenType.Game, { onEnter: params => { entered.push(params); }, onLeave() {} });
            await root.pushScreen(ScreenType.MainMenuRoot);
            await enterPlayable(f);
            const oldStart = button(f, "GUI:StartGame");
            oldStart();
            await settle();
            expect(leaves).toBe(1);
            // A fresh lobby view exists while the old outer leave is pending.
            await enterPlayable(f);
            const currentStart = button(f, "GUI:StartGame");
            currentStart();
            expect(leaves).toBe(2);
            oldGate.reject(new Error("authored delayed rejection after old lobby left"));
            await settle();
            oldStart();
            currentStart();
            expect(leaves).toBe(2);
            expect(f.dialogs).toEqual([]);
            expect(entered).toEqual([]);
            newGate.resolve();
            await settle();
            expect(entered).toHaveLength(1);
            expect(root.getCurrentScreenType()).toBe(ScreenType.Game);
        }, true, root);
    } finally {
        root.destroy();
    }
});
