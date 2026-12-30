import { expect, spyOn, test } from "bun:test";
import { ErrorHandler } from "@/ErrorHandler";
import { IniFile } from "@/data/IniFile";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { Engine } from "@/engine/Engine";
import { MapList } from "@/engine/MapList";
import { GameModes } from "@/game/ini/GameModes";
import { MainMenuScreenType } from "@/gui/screen/ScreenType";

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
}) => Promise<void>) {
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
    const catalogLoad = spyOn(Engine, "loadMapList").mockImplementation(() => {
        const next = deferred<MapList>(); catalogs.push(next); return next.promise;
    });
    const strings = { get: (key: string) => key };
    const box = {
        show: (message: string, button?: string, dismiss?: () => void) => dialogs.push({ message, button, dismiss }),
        confirm: async () => true,
    };
    const screen = new SkirmishScreen(
        { createGame: () => { throw new Error("unexpected match launch"); } },
        new ErrorHandler(box, strings), box, strings,
        { mpDialogSettings: {}, getMultiplayerCountries: () => [], getMultiplayerColors: () => new Map() },
        { render: () => [{}] },
        { load: () => { const next = deferred<VirtualFile>(); maps.push(next); return next.promise; } },
        catalog, modes, { getItem: () => undefined, setItem: () => {}, removeItem: () => {} },
    );
    screen.setController({
        toggleMainVideo: (show: boolean) => video.push(show),
        toggleSidebarPreview: () => {}, setSidebarPreview: () => {},
        getSidebarPreviewSize: () => ({ width: 0, height: 0 }),
        setMainComponent: () => {}, setSidebarMpContent: () => {},
        setSidebarButtons: (items: { label: string }[]) => buttons.push(items.map(item => item.label)),
        showSidebarButtons: () => {}, hideSidebarButtons: async () => {},
        goToScreen: (type: MainMenuScreenType) => routes.push(type),
    });
    try {
        await run({ screen, catalogs, maps, catalog, map, dialogs, routes, video, buttons });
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
