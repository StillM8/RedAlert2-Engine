import { describe, expect, test } from "bun:test";
import { startBranchingCampaign } from "@/test/helpers/BranchingCampaign";
import { Replay } from "@/network/gamestate/Replay";
import { IniFile } from "@/data/IniFile";
import { parseCampaignIni } from "@/campaign/CampaignIniParser";
import { createCampaignLaunch } from "@/campaign/CampaignSession";
import {
    campaignLaunchToGameScreenParams,
    loadNextCampaignLaunch,
    resolveNextCampaignLaunch,
} from "@/campaign/CampaignLaunch";
import type { CampaignCatalog, CampaignLaunch } from "@/campaign/CampaignTypes";
import { ScoreScreen, getScoreCampaignVictory, type ScoreScreenOptions } from "@/gui/screen/mainMenu/score/ScoreScreen";
import { MainMenuScreenType, ScreenType } from "@/gui/screen/ScreenType";
import { MainMenuController } from "@/gui/screen/mainMenu/MainMenuController";
import { RootController } from "@/gui/screen/RootController";
import { EventDispatcher } from "@/util/event";
import { MainMenu, type ButtonConfig } from "@/gui/screen/mainMenu/component/MainMenu";
import { MenuButtonState } from "@/gui/screen/mainMenu/component/MenuSlotAnimationRunner";

function catalog(): CampaignCatalog {
    return parseCampaignIni({
        battle: [{
            fileName: "battle.ini",
            ini: new IniFile("[Battles]\n1=ONE\n2=TWO\n[ONE]\nScenario=one.map\nNextScenario=two.map\nSide=0\nBuildOffAlly=yes\n[TWO]\nScenario=two.map\nNextScenario=three.map\nSide=1\n"),
        }],
        battleClients: [],
        mission: [],
        mapSelection: [],
        ui: [],
    });
}

function launch(catalogValue: CampaignCatalog = catalog()): CampaignLaunch {
    return createCampaignLaunch(catalogValue.campaigns[0], {
        difficulty: "hard",
        side: 0,
        buildOffAlly: true,
    })!;
}

function screenHarness(catalogValue: CampaignCatalog = catalog(), options: {
    catalogLoader?: ScoreScreenOptions["catalogLoader"];
    rootTransition?: () => Promise<void>;
    menuTransition?: () => Promise<void>;
} = {}) {
    const buttons: any[] = [];
    const mainMenuCalls: any[] = [];
    const rootCalls: any[] = [];
    const rendered: any[] = [];
    const controller = {
        toggleMainVideo: () => undefined,
        setSidebarButtons: (value: any[]) => buttons.splice(0, buttons.length, ...value),
        showSidebarButtons: () => undefined,
        setMainComponent: () => undefined,
        goToScreen: (screenType: MainMenuScreenType, params?: any) => mainMenuCalls.push({ screenType, params }),
        hideSidebarButtons: async () => undefined,
        ...(options.menuTransition ? {
            goToScreenBlocking: (screenType: MainMenuScreenType, params?: any) => {
                mainMenuCalls.push({ screenType, params });
                return options.menuTransition!();
            },
        } : {}),
    };
    const rootController = {
        goToScreen: (screenType: ScreenType, params?: any) => rootCalls.push({ screenType, params }),
        ...(options.rootTransition ? {
            goToScreenBlocking: (screenType: ScreenType, params?: any) => {
                rootCalls.push({ screenType, params });
                return options.rootTransition!();
            },
        } : {}),
    };
    const strings = {
        get: (key: string) => key,
    };
    const screen = new ScoreScreen(
        strings,
        { render: (element: any) => { rendered.push(element); return [{}]; } },
        undefined,
        undefined,
        rootController,
        options.catalogLoader ? { catalogLoader: options.catalogLoader } : { catalog: catalogValue },
    );
    screen.setController(controller);
    const tableProps = () => {
        const children = rendered.at(-1)?.props.children;
        return (Array.isArray(children) ? children : [children]).find(node => node?.props?.component?.name === "ScoreTable")?.props.props;
    };
    return { screen, buttons, mainMenuCalls, rootCalls, tableProps, rendered };
}

function player(defeated = false): any {
    return {
        name: "Player 1",
        defeated,
        isObserver: false,
        country: { side: 0 },
    };
}

function params(launchValue: CampaignLaunch, result: any, extra: any = {}): any {
    return {
        game: { id: "game" },
        localPlayer: player(result?.victory === false),
        singlePlayer: true,
        tournament: false,
        returnTo: { screenType: MainMenuScreenType.Home, params: undefined },
        campaignLaunch: launchValue,
        result,
        ...extra,
    };
}

describe("campaign progression", () => {
    test("resolves nextScenario and preserves launch options", () => {
        const source = catalog();
        const current = launch(source);
        const next = resolveNextCampaignLaunch(current, source, { nextScenario: "two.map" });
        expect(next).toMatchObject({
            mapFile: "two.map",
            scenario: "two.map",
            difficulty: "hard",
            side: 0,
            buildOffAlly: true,
            nextScenario: "three.map",
        });
    });

    test("resolves a nextMission identity when no scenario is supplied", async () => {
        const source = catalog();
        const current = launch(source);
        const withIdentity: CampaignLaunch = {
            ...current,
            nextScenario: undefined,
            nextMission: {
                battleId: "ONE",
                side: 0,
                section: "TWO",
                scenario: "two.map",
                mapFile: "two.map",
                index: 1,
                sourceFile: "battle.ini",
            },
        };
        const next = resolveNextCampaignLaunch(withIdentity, source);
        expect(next?.mapFile).toBe("two.map");
        expect(next?.difficulty).toBe("hard");
        const loaded = await loadNextCampaignLaunch(withIdentity, { catalog: source });
        expect(loaded?.scenario).toBe("two.map");
    });

    test("resolves an identity that names only a mission section", () => {
        const source = catalog();
        const current = launch(source);
        const next = resolveNextCampaignLaunch({
            ...current,
            nextScenario: undefined,
            nextMission: {
                battleId: "TWO",
                side: 1,
                section: "TWO",
                index: 0,
            },
        }, source);
        expect(next?.scenario).toBe("two.map");
        expect(next?.side).toBe(0);
    });

    test("selects the alternate branch from the scripted result", () => {
        const source = parseCampaignIni({
            battle: [{ fileName: "battle.ini", ini: new IniFile("[Battles]\n1=ONE\n2=ALT\n[ONE]\nScenario=one.map\nNextScenario=base.map\nAltNextScenario=alt.map\n[ALT]\nScenario=alt.map\n") }],
            battleClients: [],
            mission: [],
            mapSelection: [],
            ui: [],
        });
        const current = launch(source);
        const next = resolveNextCampaignLaunch(current, source, {
            result: { victory: true, scripted: true, nextScenario: "alt.map" },
        });
        expect(next?.mapFile).toBe("alt.map");
        expect(next?.alternateNextScenario).toBe(true);
    });

    test("returns no launch for no-next and EndOfGame", () => {
        const source = catalog();
        const current = launch(source);
        const withoutNext: CampaignLaunch = {
            ...current,
            nextScenario: undefined,
            nextMission: undefined,
        };
        expect(resolveNextCampaignLaunch(withoutNext, source, {})).toBeUndefined();
        expect(resolveNextCampaignLaunch(current, source, { endOfGame: true, nextScenario: "two.map" })).toBeUndefined();
        expect(resolveNextCampaignLaunch(current, { campaigns: [], allCampaigns: [] } as any, { nextScenario: "two.map" })).toBeUndefined();
        expect(resolveNextCampaignLaunch(current, undefined as any, { nextScenario: "two.map" })).toBeUndefined();
        expect(resolveNextCampaignLaunch(current, { campaigns: [null] } as any, { nextScenario: "two.map" })).toBeUndefined();
    });
});

describe("campaign score routing", () => {
    test("score display receives only the explicit authored result, and disambiguates a local quit", async () => {
        const source = catalog();
        const current = launch(source);
        const harness = screenHarness(source);
        await harness.screen.onEnter(params(current, { victory: false, scripted: true }, { localPlayer: player(false) }));
        expect(harness.tableProps()?.campaignVictory).toBe(false);
        await harness.screen.onEnter({game:{id:"live"},singlePlayer:true,tournament:false,localPlayer:player(false),aborted:true});
        expect(harness.tableProps()?.aborted).toBe(true);
        expect(harness.tableProps()?.campaignVictory).toBeUndefined();
    });
    test("uses scripted victory and launches the resolved mission", async () => {
        const source = catalog();
        const current = launch(source);
        const harness = screenHarness(source);
        await harness.screen.onEnter(params(current, { victory: true, scripted: true, nextScenario: "two.map" }));
        expect(harness.buttons[0].label).toBe("GUI:NextMission");
        harness.buttons[0].onClick();
        expect(harness.rootCalls[0].screenType).toBe(ScreenType.Game);
        expect(harness.rootCalls[0].params.campaignLaunch.mapFile).toBe("two.map");
        expect(harness.rootCalls[0].params.campaignLaunch.difficulty).toBe("hard");
        expect(harness.rootCalls[0].params.gameOpts.difficulty).toBe("hard");
        expect(harness.rootCalls[0].params.saveMissionStart).toBe(true);
    });

    test("score uses copied committed objectives without consulting a disposed game", async () => {
        const source=catalog(),current=launch(source);
        current.globalVariables={"008":true,"0":false,"1":true};
        const harness=screenHarness(source);
        await harness.screen.onEnter(params(current,{victory:true,scripted:true,nextScenario:"two.map"},{
            campaignState:{stockObjectiveGlobals:{"7":true,"8":false,"9":true}},
            game:{id:"game",getCampaignState(){throw Error("disposed game must not be read");}}
        }));
        expect(harness.buttons[0].label).toBe("GUI:NextMission");
        harness.buttons[0].onClick();
        expect(harness.rootCalls[0].params.campaignLaunch.globalVariables).toEqual({"0":false,"1":true,"7":true,"8":false,"9":true});
        expect(current.globalVariables).toEqual({"008":true,"0":false,"1":true});
    });

    test("does not render a score screen when SkipScore is set", async () => {
        const source = catalog();
        const current = launch(source);
        const harness = screenHarness(source);
        await harness.screen.onEnter(params(current, { victory: true, scripted: true, nextScenario: "two.map" }, { skipScore: true }));
        expect(harness.buttons).toHaveLength(0);
        expect(harness.rootCalls[0].screenType).toBe(ScreenType.Game);
        expect(harness.rootCalls[0].params.saveMissionStart).toBe(true);
    });

    test("offers retry and return on scripted defeat", async () => {
        const source = catalog();
        const current = launch(source);
        const harness = screenHarness(source);
        await harness.screen.onEnter(params(current, { victory: false, scripted: true }));
        expect(harness.buttons.map((button) => button.label)).toEqual(["GUI:Retry", "GUI:Return"]);
        harness.buttons[0].onClick();
        expect(harness.rootCalls[0].params.campaignLaunch).toBe(current);
        expect(harness.rootCalls[0].params.gameOpts.difficulty).toBe("hard");
        expect(harness.rootCalls[0].params.saveMissionStart).toBeUndefined();
    });

    test("places campaign defeat Retry in the normal native sidebar slot and Return at the bottom", async () => {
        const source = catalog();
        const current = launch(source);
        // Use the actual MainMenu placement, state and click dispatch methods.
        // Only the SHP-backed renderer/widget endpoints are authored stand-ins.
        function nativeSlots(slotCount: number, configs: ButtonConfig[]) {
            const state = Array.from({ length: slotCount }, () => ({
                buttonState: MenuButtonState.Hidden,
            }));
            const widgets: { buttonConfig?: Pick<ButtonConfig, "label" | "tooltip" | "disabled"> }[] =
                Array.from({ length: slotCount }, () => ({}));
            const menu: MainMenu = Object.assign(Object.create(MainMenu.prototype), {
                sidebarSlots: state.map(runner => ({
                    getAnimationRunner: () => runner,
                    setVisible: () => undefined,
                })),
                sidebarButtons: widgets.map(widget => ({
                    applyOptions: (fn: (options: typeof widget) => void) => fn(widget),
                    show: () => undefined,
                })),
                sidebarButtonConfigs: [],
                sidebarMpSlotContainer: { setVisible: () => undefined },
                sidebarMpSlotContentEl: { applyOptions: (fn: (options: object) => void) => fn({}), show: () => undefined },
                sidebarCollapsed: false,
            });
            menu.setButtons(configs);
            menu.updateSidebarButtons();
            expect(widgets.map(widget => widget.buttonConfig?.label)).toEqual([
                "GUI:Retry", ...Array(slotCount - 2).fill(undefined), "GUI:Return",
            ]);
            expect(state.map(slot => slot.buttonState)).toEqual([
                MenuButtonState.Normal, ...Array(slotCount - 2).fill(MenuButtonState.Hidden), MenuButtonState.Normal,
            ]);
            expect(widgets[0].buttonConfig?.disabled).toBe(false);
            expect(widgets[slotCount - 1].buttonConfig?.disabled).toBe(false);
            return menu;
        }

        for (const slotCount of [4, 8]) {
            const retry = screenHarness(source);
            await retry.screen.onEnter(params(current, { victory: false, scripted: true }));
            nativeSlots(slotCount, retry.buttons).onSidebarButtonClick(0);
            expect(retry.rootCalls).toHaveLength(1);
            expect(retry.rootCalls[0].screenType).toBe(ScreenType.Game);
            expect(retry.rootCalls[0].params.campaignLaunch).toBe(current);
            expect(retry.rootCalls[0].params.gameOpts.difficulty).toBe("hard");
            expect(retry.rootCalls[0].params.saveMissionStart).toBeUndefined();
            expect(retry.mainMenuCalls).toHaveLength(0);

            const back = screenHarness(source);
            const returnParams = { from: "authored-defeat" };
            const returnTo = { screenType: MainMenuScreenType.CampaignSelection, params: returnParams };
            await back.screen.onEnter(params(current, { victory: false, scripted: true }, { returnTo }));
            nativeSlots(slotCount, back.buttons).onSidebarButtonClick(slotCount - 1);
            expect(back.mainMenuCalls).toEqual([{ screenType: returnTo.screenType, params: returnParams }]);
            expect(back.rootCalls).toHaveLength(0);
        }
    });

    test("routes a missing next mission to campaign selection", async () => {
        const source = catalog();
        const current = launch(source);
        const harness = screenHarness(source);
        await harness.screen.onEnter(params(current, { victory: true, scripted: true }, { endOfGame: true }));
        harness.buttons[0].onClick();
        expect(harness.mainMenuCalls[0].screenType).toBe(MainMenuScreenType.CampaignSelection);
    });

    test("keeps ordinary skirmish score continuation unchanged", async () => {
        const harness = screenHarness(catalog());
        await harness.screen.onEnter({
            game: { id: "skirmish" },
            localPlayer: player(),
            singlePlayer: true,
            tournament: false,
            returnTo: { screenType: MainMenuScreenType.Home, params: undefined },
        });
        expect(harness.buttons[0].label).toBe("GUI:Continue");
        harness.buttons[0].onClick();
        expect(harness.mainMenuCalls[0].screenType).toBe(MainMenuScreenType.Home);
        expect(harness.rootCalls).toHaveLength(0);
    });

    test("honors the scripted result over player state", () => {
        const source = catalog();
        const current = launch(source);
        const screenParams = params(current, { victory: true, scripted: true });
        expect(getScoreCampaignVictory(screenParams)).toBe(true);
    });
});

function sequenceCatalog(battleExtra = "", extraSections = "", route = "0=start.map\n1=PASS\n2=finish.map") {
    return parseCampaignIni({
        battle: [{ fileName: "battlemd.ini", ini: new IniFile(
            "[Battles]\n1=BLUE\n2=ORANGE\n" + battleExtra +
            "\n[ORANGE]\nSide=1\nScenario=other.map\n[BLUE]\nScenario=start.map\nSide=0\nBuildOffAlly=yes\n" + extraSections) }],
        mapSelection: [{ fileName: "mapselmd.ini", ini: new IniFile(
            "[GDI]\n" + route + "\n[PASS]\nScenario=pass.map\n[Nod]\n0=other.map\n1=pass.map\n2=wrong.map\n") }],
        mission: [], ui: [], battleClients: [],
    });
}
function playStage(launchValue: CampaignLaunch) {
    return startBranchingCampaign(undefined, campaignLaunchToGameScreenParams(launchValue).gameOpts, 1,
        map => map.replace(/^NextScenario=.*$|^AltNextScenario=.*$/gm, ""));
}
describe("score continuation through a mapsel sequence with one selectable battle", () => {
    test("plays three triggered victories, from independently restored checkpoints, without exposing extra campaign buttons", async () => {
        const source = sequenceCatalog();
        let current = createCampaignLaunch(source.campaigns.find(c => c.id === "BLUE")!, {difficulty:"hard"})!;
        expect(source.campaigns.map(c => c.id)).toEqual(["BLUE", "ORANGE"]);
        for (const [stage, next] of [["start.map", "pass.map"], ["pass.map", "finish.map"], ["finish.map", ""]]) {
            expect(current.mapFile).toBe(stage);
            const first = playStage(current);
            try {
                first.step(23); first.select("primary"); first.step(20);
                const replay = new Replay(); replay.unserialize(first.checkpoint());
                const resumed = startBranchingCampaign(replay, replay.gameOpts, 1,
                    map => map.replace(/^NextScenario=.*$|^AltNextScenario=.*$/gm, ""));
                try {
                    resumed.step(replay.finishedTick);
                    first.step(100); resumed.step(100);
                    const result = resumed.game.getCampaignResult()!;
                    // Project scalars: the live result also references a house and its entire game.
                    expect([result.scripted, result.victory, result.nextScenario]).toEqual([true, true, next]);
                    expect(resumed.status()).toEqual(first.status());
                    const harness = screenHarness(source);
                    await harness.screen.onEnter(params(current, result, {campaignState:resumed.game.getCampaignState()}));
                    harness.buttons[0].onClick();
                    if (next) {
                        expect(harness.buttons[0].label).toBe("GUI:NextMission");
                        current = harness.rootCalls[0].params.campaignLaunch;
                        expect(current).toMatchObject({mapFile:next, difficulty:"hard", battleId:"BLUE", buildOffAlly:true});
                    } else {
                        expect(harness.rootCalls).toHaveLength(0);
                        expect(harness.mainMenuCalls[0].screenType).toBe(MainMenuScreenType.CampaignSelection);
                    }
                } finally { resumed.dispose(); }
            } finally { first.dispose(); }
        }
    }, 30000);
    test("the actual index disambiguates repeated interior maps and terminates on the last entry", () => {
        const source = sequenceCatalog("", "", "0=start.map\n1=PASS\n2=return.map\n3=PASS\n4=finish.map");
        let current = createCampaignLaunch(source.campaigns.find(c => c.id === "BLUE")!)!;
        for (const [index, name] of ["pass.map","return.map","pass.map","finish.map"].entries()) {
            expect(current.nextMission).toMatchObject({index:index+1, sourceFile:"mapselmd.ini", scenario:name});
            current = resolveNextCampaignLaunch(current, source)!;
            expect(current.mapFile).toBe(name);
        }
        expect(resolveNextCampaignLaunch(current, source)).toBeUndefined();
    });
    test("a later revisit to the opening map follows its current route index instead of looping", () => {
        const source = sequenceCatalog("", "", "0=start.map\n1=PASS\n2=start.map\n3=finish.map");
        let current = createCampaignLaunch(source.campaigns.find(c => c.id === "BLUE")!)!;
        for (const name of ["pass.map", "start.map", "finish.map"]) {
            current = resolveNextCampaignLaunch(current, source)!;
            expect(current.mapFile).toBe(name);
        }
        expect(resolveNextCampaignLaunch(current, source)).toBeUndefined();
    });
    test("does not infer a continuation for an index from a different source or selected scenario", () => {
        const source = sequenceCatalog();
        const current = createCampaignLaunch(source.campaigns.find(c => c.id === "BLUE")!)!;
        for (const mismatch of [{sourceFile:"other.ini"}, {index:2}, {battleId:"ORANGE"}, {section:"OTHER"}]) {
            const next = resolveNextCampaignLaunch(current, source, {nextMission:{...current.nextMission, ...mismatch}});
            expect(next?.nextScenario).not.toBe("finish.map");
        }
        expect(resolveNextCampaignLaunch(current, source, {nextScenario:"elsewhere/pass.map"})?.nextScenario).not.toBe("finish.map");
    });
    test("explicit authored destination behavior and EndOfGame override inferred mapsel steps", () => {
        const source = sequenceCatalog("3=PASS_BATTLE\n", "[PASS_BATTLE]\nScenario=pass.map\nNextScenario=custom.map\n");
        const current = createCampaignLaunch(source.campaigns.find(c => c.id === "BLUE")!)!;
        expect(resolveNextCampaignLaunch(current, source, {endOfGame:true})).toBeUndefined();
        const next = resolveNextCampaignLaunch(current, source)!;
        expect([next.battleId, next.nextScenario]).toEqual(["PASS_BATTLE", "custom.map"]);
        expect(resolveNextCampaignLaunch(current, source, {nextScenario:"diversion.map"})?.nextScenario).toBeUndefined();
    });
});


function deferredScore<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
}

describe("campaign score entry ownership", () => {
    test("late catalog success or failure from score A cannot replace live score B", async () => {
        for (const fail of [false, true]) {
            const source = catalog();
            const old = deferredScore<CampaignCatalog>();
            let loads = 0;
            const h = screenHarness(source, { catalogLoader: () => ++loads === 1 ? old.promise : source });
            const a = h.screen.onEnter(params(launch(source), { victory: true, scripted: true }));
            expect(loads).toBe(1);
            await h.screen.onLeave();
            const fresh = createCampaignLaunch(source.campaigns[1], { difficulty: "easy", side: 1 })!;
            await h.screen.onEnter(params(fresh, { victory: true, scripted: true }));
            expect(loads).toBe(2);
            const current = h.buttons[0];
            expect(current.label).toBe("GUI:NextMission");
            const renderCount = h.rendered.length;
            if (fail) old.reject(new Error("old catalog unreadable"));
            else old.resolve(source);
            await a;
            expect(h.rendered).toHaveLength(renderCount);
            expect(h.buttons[0]).toBe(current);
            expect(h.rootCalls).toHaveLength(0);
            current.onClick();
            expect(h.rootCalls).toHaveLength(1);
            expect(h.rootCalls[0].params.campaignLaunch.mapFile).toBe("three.map");
            expect(h.rootCalls[0].params.gameOpts.difficulty).toBe("easy");
            expect(h.rootCalls[0].params.saveMissionStart).toBe(true);
        }
    });

    test("abandoned automatic SkipScore cannot start a mission after leave stack or destroy", async () => {
        for (const event of ["leave", "stack", "destroy"] as const) {
            for (const fail of [false, true]) {
                const source = catalog(), old = deferredScore<CampaignCatalog>();
                let loads = 0;
                const h = screenHarness(source, { catalogLoader: () => { ++loads; return old.promise; } });
                const pending = h.screen.onEnter(params(launch(source), { victory: true, scripted: true }, { skipScore: true }));
                expect(loads).toBe(1);
                if (event === "leave") await h.screen.onLeave();
                else if (event === "stack") await h.screen.onStack();
                else h.screen.destroy();
                if (fail) old.reject(new Error("old load failed"));
                else old.resolve(source);
                await pending;
                expect(h.rootCalls).toHaveLength(0);
                expect(h.mainMenuCalls).toHaveLength(0);
                expect(h.buttons).toHaveLength(0);
                expect(h.rendered).toHaveLength(0);
            }
        }
    });

    test("retained score actions cannot launch or navigate a newer entry", async () => {
        const source = catalog(), current = launch(source);
        const h = screenHarness(source);
        await h.screen.onEnter(params(current, { victory: true, scripted: true }));
        const obsoleteNext = h.buttons[0].onClick;
        await h.screen.onLeave();
        await h.screen.onEnter(params(current, { victory: false, scripted: true }));
        const obsoleteRetry = h.buttons[0].onClick, obsoleteReturn = h.buttons[1].onClick;
        // A direct reentry also revokes the previous entry, even before leave.
        const fresh = createCampaignLaunch(source.campaigns[1], { difficulty: "easy", side: 1 })!;
        await h.screen.onEnter(params(fresh, { victory: false, scripted: true }));
        obsoleteNext();
        obsoleteRetry();
        obsoleteReturn();
        expect(h.rootCalls).toHaveLength(0);
        expect(h.mainMenuCalls).toHaveLength(0);
        h.buttons[0].onClick();
        expect(h.rootCalls).toHaveLength(1);
        expect(h.rootCalls[0].params.campaignLaunch).toBe(fresh);
        expect(h.rootCalls[0].params.gameOpts.difficulty).toBe("easy");
        expect(h.rootCalls[0].params.saveMissionStart).toBeUndefined();
    });

    test("live Retry Return and Next each admit only a single transition", async () => {
        const source = catalog(), current = launch(source);
        for (const choice of ["Retry", "Return", "Next"] as const) {
            const pending = deferredScore<void>();
            const h = screenHarness(source, {
                rootTransition: () => pending.promise,
                menuTransition: () => pending.promise,
            });
            const victory = choice === "Next";
            await h.screen.onEnter(params(current, { victory, scripted: true }));
            const first = h.buttons[choice === "Return" ? 1 : 0];
            first.onClick();
            first.onClick();
            if (!victory) h.buttons[choice === "Return" ? 0 : 1].onClick();
            expect(h.rootCalls).toHaveLength(choice === "Return" ? 0 : 1);
            expect(h.mainMenuCalls).toHaveLength(choice === "Return" ? 1 : 0);
            pending.resolve(undefined);
            await pending.promise;
            first.onClick();
            expect(h.rootCalls).toHaveLength(choice === "Return" ? 0 : 1);
            expect(h.mainMenuCalls).toHaveLength(choice === "Return" ? 1 : 0);
        }
    });

    test("failed live campaign navigation allows retry without duplicating fallback", async () => {
        const source = catalog(), current = launch(source);
        let transitions = 0;
        const old = deferredScore<void>();
        const h = screenHarness(source, { rootTransition: () => {
            ++transitions;
            if (transitions === 1) throw new Error("synchronous pre-leave failure");
            if (transitions === 2) return old.promise;
            return Promise.resolve();
        } });
        await h.screen.onEnter(params(current, { victory: false, scripted: true }));
        h.buttons[0].onClick();
        expect(transitions).toBe(1);
        h.buttons[0].onClick();
        h.buttons[1].onClick();
        expect(transitions).toBe(2);
        expect(h.mainMenuCalls).toHaveLength(0);
        old.reject(new Error("asynchronous pre-leave failure"));
        await old.promise.catch(() => undefined);
        h.buttons[0].onClick();
        h.buttons[0].onClick();
        expect(transitions).toBe(3);
        expect(h.rootCalls).toHaveLength(3);
        expect(h.rootCalls.every(call => call.params.campaignLaunch === current)).toBe(true);
        expect(h.mainMenuCalls).toHaveLength(0);
    });

    test("automatic SkipScore failure restores manual Next only while its view remains live", async () => {
        const source = catalog(), current = launch(source);
        for (const abandoned of [false, true]) {
            const pending = deferredScore<void>();
            let transitions = 0;
            const h = screenHarness(source, { rootTransition: () => ++transitions === 1 ? pending.promise : Promise.resolve() });
            await h.screen.onEnter(params(current, { victory: true, scripted: true }, { skipScore: true }));
            expect(transitions).toBe(1);
            expect(h.buttons).toHaveLength(0);
            if (abandoned) {
                await h.screen.onLeave();
                await h.screen.onEnter(params(current, { victory: false, scripted: true }));
            }
            pending.reject(new Error("automatic transition unavailable"));
            await pending.promise.catch(() => undefined);
            if (abandoned) {
                expect(h.buttons.map(button => button.label)).toEqual(["GUI:Retry", "GUI:Return"]);
                expect(h.rendered).toHaveLength(1);
                expect(transitions).toBe(1);
                continue;
            }
            expect(h.buttons.map(button => button.label)).toEqual(["GUI:NextMission"]);
            h.buttons[0].onClick();
            h.buttons[0].onClick();
            expect(transitions).toBe(2);
            expect(h.rootCalls[1].params.campaignLaunch.mapFile).toBe("two.map");
            expect(h.rootCalls[1].params.gameOpts.difficulty).toBe("hard");
            expect(h.rootCalls[1].params.saveMissionStart).toBe(true);
        }
    });
});


/** Actual MainMenuController and RootController, authored widget endpoints
 * only. Hide failure follows the real sidebar event/rejection path. */
function scoreMenuFixture(source: CampaignCatalog, loader?: ScoreScreenOptions["catalogLoader"]) {
    const titles: string[] = [], contents: unknown[] = [], music: unknown[] = [];
    const routes: Array<number | undefined> = [], launches: any[] = [];
    let buttons: ButtonConfig[] = [], collapsed = false, hideFailures = 0;
    const toggle = new EventDispatcher<object, boolean>();
    const menu = {
        setSidebarTitle: (title: string) => titles.push(title),
        setContentComponent: (content?: unknown) => contents.push(content),
        setButtons: (value: ButtonConfig[]) => { buttons = value; },
        isSidebarCollapsed: () => collapsed,
        onSidebarToggle: toggle,
        hideButtons() {
            if (hideFailures) {
                --hideFailures;
                throw new Error("authored sidebar hide failure");
            }
            collapsed = true;
            toggle.dispatch(menu, false);
        },
        showButtons() { collapsed = false; },
    };
    const controller = new MainMenuController(menu, undefined, {
        async play(value: unknown) { music.push(value); },
    });
    const root = new RootController();
    const screen = new ScoreScreen({ get: (key: string) => key }, { render: () => [{}] },
        undefined, undefined, root, loader ? { catalogLoader: loader } : { catalog: source });
    screen.setController(controller);
    controller.addScreen(MainMenuScreenType.Score, screen);
    controller.onScreenChange.subscribe(value => routes.push(value));
    root.addScreen(ScreenType.MainMenuRoot, {
        onEnter: (value: any) => controller.pushScreen(MainMenuScreenType.Score, value),
        onLeave: () => controller.leaveCurrentScreen(),
    });
    root.addScreen(ScreenType.Game, {
        onEnter: (value: any) => { launches.push(value); },
        onLeave: () => undefined,
    });
    return { controller, root, screen, titles, contents, music, routes, launches,
        buttons: () => buttons, failNextHide: () => { ++hideFailures; } };
}
const drainScoreTransitions = async () => {
    for (let i = 0; i < 24; ++i) await Promise.resolve();
};

describe("campaign score actual controller boundaries", () => {
    test("failed actual sidebar hide restores live score title content and fresh Retry", async () => {
        const source = catalog(), current = launch(source);
        const f = scoreMenuFixture(source);
        try {
            await f.root.pushScreen(ScreenType.MainMenuRoot, params(current, { victory: false, scripted: true }));
            const oldRetry = f.buttons()[0], oldReturn = f.buttons()[1];
            expect(f.titles.at(-1)).toBe("GUI:SkirmishScore");
            expect(f.contents.at(-1)).toBeDefined();
            f.failNextHide();
            oldRetry.onClick?.();
            await drainScoreTransitions();
            expect(f.root.getCurrentScreenType()).toBe(ScreenType.MainMenuRoot);
            expect(f.controller.getCurrentScreen()).toBe(f.screen);
            expect(f.launches).toHaveLength(0);
            expect(f.titles.at(-1)).toBe("GUI:SkirmishScore");
            expect(f.contents.at(-1)).toBeDefined();
            expect(f.buttons().map(button => button.label)).toEqual(["GUI:Retry", "GUI:Return"]);
            expect(f.buttons()[0]).not.toBe(oldRetry);
            oldRetry.onClick?.();
            oldReturn.onClick?.();
            await drainScoreTransitions();
            expect(f.launches).toHaveLength(0);
            expect(f.controller.getCurrentScreen()).toBe(f.screen);
            f.buttons()[0].onClick?.();
            await drainScoreTransitions();
            expect(f.root.getCurrentScreenType()).toBe(ScreenType.Game);
            expect(f.launches).toHaveLength(1);
            expect(f.launches[0].campaignLaunch).toBe(current);
            expect(f.launches[0].gameOpts.difficulty).toBe("hard");
            expect(f.launches[0].saveMissionStart).toBeUndefined();
        }
        finally {
            f.controller.destroy();
            f.root.destroy();
        }
    });

    test("superseded same-score controller entry cannot dispatch or apply stale title and music", async () => {
        for (const oldFirst of [true, false]) {
            const source = catalog(), a = deferredScore<CampaignCatalog>(), b = deferredScore<CampaignCatalog>();
            let loads = 0;
            const f = scoreMenuFixture(source, () => ++loads === 1 ? a.promise : b.promise);
            try {
                const old = f.controller.pushScreen(MainMenuScreenType.Score, params(launch(source), { victory: true, scripted: true }, { skipScore: true }));
                expect(loads).toBe(1);
                await f.controller.popScreen();
                const fresh = createCampaignLaunch(source.campaigns[1], { difficulty: "easy", side: 1 })!;
                const live = f.controller.pushScreen(MainMenuScreenType.Score, params(fresh, { victory: true, scripted: true }));
                expect(loads).toBe(2);
                expect(f.controller.getCurrentScreen()).toBe(f.screen);
                if (oldFirst) {
                    const titles = f.titles.slice();
                    a.resolve(source);
                    await old;
                    expect(f.routes).toEqual([undefined]);
                    expect(f.titles).toEqual(titles);
                    expect(f.music).toHaveLength(0);
                    expect(f.launches).toHaveLength(0);
                    b.resolve(source);
                    await live;
                }
                else {
                    b.resolve(source);
                    await live;
                    const titles = f.titles.slice(), contents = f.contents.slice();
                    a.reject(new Error("old catalog failed after current entry"));
                    await old;
                    expect(f.titles).toEqual(titles);
                    expect(f.contents).toEqual(contents);
                }
                expect(f.routes).toEqual([undefined, MainMenuScreenType.Score]);
                expect(f.titles.at(-1)).toBe("GUI:SkirmishScore");
                expect(f.music).toHaveLength(1);
                expect(f.launches).toHaveLength(0);
                expect(f.buttons().map(button => button.label)).toEqual(["GUI:NextMission"]);
            }
            finally {
                f.controller.destroy();
                f.root.destroy();
            }
        }
    });
});
