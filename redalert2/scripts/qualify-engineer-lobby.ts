// Run from redalert2/ against an already running local Vite dev server:
//   RA2_HTTP=1 bun run dev --host 127.0.0.1
//   bun scripts/qualify-engineer-lobby.ts
// Optional: RA2_PLAYTEST_URL, RA2_CHROMIUM (an installed Chromium executable).
// Authored map/mode data, a fresh browser profile, and no external services.
// Exercises the real lobby and skirmish Start handler up to a stub game host;
// it does not start or render a match, connect peers, or require retail assets.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import type { MultiEngineerPolicy } from "../src/game/rules/MultiEngineerPolicy";

const url = new URL(process.env.RA2_PLAYTEST_URL ?? "http://127.0.0.1:4000");
if (!["http:", "https:"].includes(url.protocol) || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))
    throw new Error("Use an already running loopback Vite server");
const origin = url.origin;
type FormState = { requested: boolean; displayed: boolean; shown: boolean };
type Launch = { requested: boolean; singlePlayer: boolean; effective: boolean };
const browser = await chromium.launch({ executablePath: process.env.RA2_CHROMIUM || undefined });
try {
    const context = await browser.newContext({ serviceWorkers: "block", ignoreHTTPSErrors: true });
    const external: string[] = [];
    await context.route("**/*", route => {
        const request = new URL(route.request().url());
        if (request.origin !== origin) { external.push(request.origin); return route.abort(); }
        if (request.pathname === "/__engineer_lobby_gate")
            return route.fulfill({ contentType: "text/html", body: "<!doctype html><style>nav{position:fixed;top:0;right:0;z-index:2}</style><main></main><nav></nav>" });
        return route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
        const request = new URL(socket.url());
        const expectedProtocol = url.protocol === "https:" ? "wss:" : "ws:";
        if (request.host !== url.host || request.protocol !== expectedProtocol) {
            external.push(request.origin); socket.close();
        } else socket.connectToServer();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    await page.goto(origin + "/__engineer_lobby_gate");
    type Lobby = "Singleplayer" | "MultiplayerHost" | "MultiplayerGuest";
    async function mount(policy: MultiEngineerPolicy, lobby: Lobby): Promise<FormState> {
        return page.evaluate(async ({ policy, lobby }) => {
            const load = (path: string) => import(path);
            if (!(window as any).$RefreshReg$) {
                (await load("/@react-refresh")).injectIntoGlobalHook(window);
                Object.assign(window, { $RefreshReg$: () => {}, $RefreshSig$: () => (x: unknown) => x });
            }
            const [{ PregameController }, { LobbyForm }, { HtmlReactElement }, { SkirmishScreen }, { LobbyType },
                { resolveMultiEngineerMode }] = await Promise.all([
                load("/src/gui/screen/mainMenu/lobby/PregameController.ts"),
                load("/src/gui/screen/mainMenu/lobby/component/LobbyForm.tsx"),
                load("/src/gui/HtmlReactElement.ts"),
                load("/src/gui/screen/mainMenu/lobby/SkirmishScreen.ts"),
                load("/src/gui/screen/mainMenu/lobby/component/viewmodel/lobby.ts"),
                load("/src/game/rules/MultiEngineerPolicy.ts"),
            ]);
            const mode = { id: 1, label: "Battle", mapFilter: "Battle", mpDialogSettings: {
                alliesAllowed: true, multiEngineer: true, minMoney: 0, maxMoney: 10000, money: 1000, unitCount: 0,
            } };
            const map = { fileName: "fixture.map", maxSlots: 2, getFullMapTitle: () => "Fixture", gameModes: [mode] };
            const loader = { load: async () => ({ getBytes: () => new Uint8Array([21]), getSize: () => 1 }) };
            const maps = { getAll: () => [map], getByName: () => map };
            const modes = { getAll: () => [mode], getById: () => mode };
            const strings = { get: (key: string) => key };
            const rules = { multiEngineerPolicy: policy, mpDialogSettings: {},
                getMultiplayerCountries: () => [], getMultiplayerColors: () => new Map() };
            const prefs = { getItem: (k: string) => sessionStorage.getItem(k) ?? undefined,
                setItem: (k: string, v: string) => sessionStorage.setItem(k, v),
                removeItem: (k: string) => sessionStorage.removeItem(k) };
            const model = new PregameController(strings, rules, loader, maps, modes, prefs, "Player 1");
            await model.initialize();
            const ui = window as any;
            ui.probeForm?.unrender(); ui.probeForm = undefined; ui.probeLaunch = undefined;
            let state: FormState;
            const render = () => {
                const p = model.createLobbyFormProps({ lobbyType: LobbyType[lobby], activeSlotIndex: 0, onStateChange: render });
                state = { requested: model.getGameOpts().multiEngineer, displayed: p.multiEngineer, shown: p.showMultiEngineer };
                // Player-slot artwork/chat are outside this checkbox gate.
                const options = { ...p, playerSlots: [], localUsername: undefined };
                if (ui.probeForm) ui.probeForm.applyOptions((o: object) => Object.assign(o, options));
                else {
                    ui.probeForm = HtmlReactElement.factory(LobbyForm, options);
                    ui.probeForm.setSize("100%", "auto"); ui.probeForm.render();
                    document.querySelector("main")!.replaceChildren(ui.probeForm.getElement());
                }
            };
            render();
            const nav = document.querySelector("nav")!;
            nav.replaceChildren();
            if (lobby === "Singleplayer") {
                const host = { createGameBlocking: async (_id: string, _at: number, _server: string, _name: string,
                    options: { multiEngineer: boolean }, singlePlayer: boolean) => {
                    ui.probeLaunch = { requested: options.multiEngineer, singlePlayer,
                        effective: resolveMultiEngineerMode(policy, singlePlayer ? "skirmish" : "network", options.multiEngineer) };
                } };
                const scr = new SkirmishScreen(host, {}, { show: (m: string) => { throw new Error(m); } },
                    strings, rules, { render: () => [{}] }, loader, maps, modes, prefs);
                scr.pregameController = model;
                scr.setController({ setMainComponent() {}, setSidebarMpContent() {}, showSidebarButtons() {},
                    setSidebarButtons(buttons: { label: string; onClick: () => void }[]) {
                    const start = buttons.find(b => b.label === "GUI:StartGame")!;
                    const button = document.createElement("button");
                    button.textContent = start.label; button.onclick = start.onClick; nav.appendChild(button);
                } });
                scr.initView();
            }
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            return state!;
        }, { policy, lobby });
    }
    async function launch(expected: Launch) {
        await page.getByRole("button", { name: "GUI:StartGame", exact: true }).click();
        assert.deepEqual(await page.evaluate(() => (window as any).probeLaunch), expected);
    }
    const check = page.locator("input[name=multiEngineer]");
    assert.deepEqual(await mount("ares-skirmish-choice", "Singleplayer"), { requested: true, displayed: true, shown: true });
    assert.equal(await check.isChecked(), true); await check.uncheck();
    await page.reload();
    assert.deepEqual(await mount("ares-skirmish-choice", "Singleplayer"), { requested: false, displayed: false, shown: true });
    assert.equal(await check.isVisible(), true); assert.equal(await check.isChecked(), false);
    await launch({ requested: false, singlePlayer: true, effective: false });
    console.log("PASS visible skirmish checkbox, fresh default, saved choice after reload, Start");
    const forced = { requested: false, displayed: true, shown: false };
    assert.deepEqual(await mount("ares-authored", "Singleplayer"), forced);
    assert.equal(await check.count(), 0);
    await launch({ requested: false, singlePlayer: true, effective: true });
    console.log("PASS hidden skirmish checkbox enforces authored rules despite saved false");
    for (const role of ["MultiplayerHost", "MultiplayerGuest"] as const) {
        assert.deepEqual(await mount("ares-skirmish-choice", role), forced);
        assert.equal(await check.count(), 0);
    }
    console.log("PASS synthetic multiplayer host and guest forms both hide the choice");
    assert.deepEqual(await mount("legacy", "Singleplayer"), { requested: false, displayed: false, shown: true });
    assert.equal(await check.isVisible(), true); assert.equal(await check.isChecked(), false);
    assert.deepEqual(external, [], "External HTTP/WebSocket request attempted");
    console.log("PASS legacy checkbox unchanged; zero third-party requests");
} finally { await browser.close(); }
