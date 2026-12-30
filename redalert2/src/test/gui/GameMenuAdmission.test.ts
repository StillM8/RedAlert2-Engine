import { expect, test } from "bun:test";
import { GameMenu } from "@/gui/screen/game/GameMenu";
import { GameMenuHomeScreen } from "@/gui/screen/game/gameMenu/GameMenuHomeScreen";
import { GameMenuController } from "@/gui/screen/game/gameMenu/GameMenuController";
import { MissionBriefingScreen } from "@/gui/screen/game/gameMenu/MissionBriefingScreen";
import { DiploScreen } from "@/gui/screen/game/gameMenu/DiploScreen";
import { OptionsScreen } from "@/gui/screen/options/OptionsScreen";
import { QuitConfirmScreen } from "@/gui/screen/game/gameMenu/QuitConfirmScreen";
import { ScreenType } from "@/gui/screen/game/gameMenu/ScreenType";
import { EventDispatcher } from "@/util/event";

type Button = {label: string; onClick: () => void};
function deferred() {
    let resolve!: () => void;
    let reject!: (reason: any) => void;
    const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no; });
    return {promise, resolve, reject};
}
type Gate = ReturnType<typeof deferred>;
const settle = () => new Promise<void>(resolve => setTimeout(resolve, 0));
const strings = {get: (key: string) => key};
class Home extends GameMenuHomeScreen {
    leaves = 0;
    stacks = 0;
    gates: Gate[] = [];
    stackGates: Gate[] = [];
    constructor() { super(strings, {isAvailable: () => true, toggle() {}} as any); }
    async onStack() {
        ++this.stacks;
        await super.onStack();
        await this.stackGates.shift()?.promise;
    }
    async onLeave() {
        ++this.leaves;
        await super.onLeave();
        await this.gates.shift()?.promise;
    }
}
class Quit extends QuitConfirmScreen {
    leaves = 0;
    gates: Gate[] = [];
    constructor() { super(strings); }
    async onLeave() {
        ++this.leaves;
        await super.onLeave();
        await this.gates.shift()?.promise;
    }
}
class DiploProbe {
    controller: any;
    setController(c: any) { this.controller = c; }
    onEnter(params: {onCancel: () => void}) {
        this.controller.setSidebarButtons([{label:"GUI:ResumeMission", onClick:params.onCancel}]);
        this.controller.showSidebarButtons();
    }
    onLeave() { this.controller.hideSidebarButtons(); }
}
class OptionsProbe {
    controller: any;
    setController(c: any) { this.controller = c; }
    onEnter() {
        this.controller.setSidebarButtons([{label:"GUI:Back", onClick:() => this.controller.popScreen()}]);
        this.controller.showSidebarButtons();
    }
    onLeave() { this.controller.hideSidebarButtons(); }
}
function makeHud() {
    const options = new EventDispatcher<any, void>();
    const diplo = new EventDispatcher<any, void>();
    let buttons: Button[] = [];
    let visible = false;
    let content: any;
    const hud = {
        onOptButtonClick: options.asEvent(), onDiploButtonClick: diplo.asEvent(),
        showSidebarMenu(next: Button[]) { buttons = next; },
        hideSidebarMenu() { buttons = []; },
        setMenuContentComponent(component?: any) { content = component; },
        toggleMenuContentVisibility(next: boolean) { visible = next; },
    };
    return {hud, options: () => options.dispatch(hud), diplo: () => diplo.dispatch(hud),
        button(label: string) { const b = buttons.find(x => x.label === label); if (!b) throw Error("Missing " + label); return b.onClick; },
        labels: () => buttons.map(b => b.label), visible: () => visible, content: () => content};
}
function fixture(singlePlayer = true, includeHome = true) {
    const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    Object.defineProperty(globalThis, "navigator", {configurable: true,
        value: {platform: "Linux", userAgent: "Authored menu fixture", maxTouchPoints: 0}});
    const home = new Home(), quit = new Quit(), hud = makeHud(), diplo = new DiploProbe(), options = new OptionsProbe();
    const screens = new Map<number, any>([[ScreenType.QuitConfirm, quit], [ScreenType.Diplo, diplo], [ScreenType.Options, options]]);
    if (includeHome) screens.set(ScreenType.Home, home);
    const menu = new GameMenu(screens, {gameOpts: {mapName: "authored.map", mapTitle: "Authored"}},
        {isObserver:false, defeated:false}, undefined, undefined, singlePlayer, false);
    const events: string[] = [];
    menu.onOpen.subscribe(() => events.push("open"));
    menu.onCancel.subscribe(() => events.push("cancel"));
    menu.onSave.subscribe(() => events.push("save"));
    menu.onQuit.subscribe(() => events.push("quit"));
    menu.onObserve.subscribe(() => events.push("observe"));
    menu.init(hud.hud);
    return {menu, home, quit, hud, diplo, options, events, close() {
        try { menu.dispose(); }
        finally {
            if (previousNavigator) Object.defineProperty(globalThis, "navigator", previousNavigator);
            else Reflect.deleteProperty(globalThis, "navigator");
        }
    }};
}

test("one pause Quit closes the real nested confirmation once, then admits one terminal event", async () => {
    const f = fixture();
    try {
        f.hud.options();
        await settle();
        const oldSave = f.hud.button("GUI:SaveGame"), oldResume = f.hud.button("GUI:ResumeMission");
        const oldAbort = f.hud.button("GUI:AbortMission"), oldOptions = f.hud.button("GUI:Options");
        oldAbort();
        await settle();
        expect(f.menu.getCurrentScreen()).toBe(f.quit);
        // A Home Save retained under QuitConfirm cannot start a save.
        oldSave();
        expect(f.events).toEqual(["open"]);
        const gate = deferred(); f.quit.gates.push(gate);
        const quit = f.hud.button("GUI:Quit"), resume = f.hud.button("GUI:ResumeMission");
        quit(); quit(); resume(); oldResume(); oldSave(); oldAbort(); f.menu.close();
        f.hud.options(); f.hud.diplo();
        await settle();
        expect(f.quit.leaves).toBe(1);
        expect(f.home.leaves).toBe(0);
        expect(f.events).toEqual(["open"]);
        gate.resolve();
        await settle();
        expect(f.home.leaves).toBe(1);
        expect(f.menu.getCurrentScreen()).toBeUndefined();
        expect(f.events).toEqual(["open", "quit"]);
        // The game teardown/Score listener may still be in flight.
        quit(); oldSave(); oldAbort(); oldOptions(); f.hud.options(); f.hud.diplo(); f.menu.close();
        await settle();
        expect(f.events).toEqual(["open", "quit"]);
        expect(f.menu.getCurrentScreen()).toBeUndefined();
    } finally { f.close(); }
});

test("Save wins once over Resume, dispatches Cancel then Save after close, and a new pause can save", async () => {
    const f = fixture();
    try {
        f.hud.options(); await settle();
        const oldSave = f.hud.button("GUI:SaveGame"), oldResume = f.hud.button("GUI:ResumeMission");
        const gate = deferred(); f.home.gates.push(gate);
        oldSave(); oldResume(); oldSave(); f.hud.options(); f.menu.close();
        await settle();
        expect(f.events).toEqual(["open"]);
        expect(f.home.leaves).toBe(1);
        gate.resolve(); await settle();
        expect(f.events).toEqual(["open", "cancel", "save"]);
        expect(f.menu.getCurrentScreen()).toBeUndefined();
        f.hud.options(); await settle();
        oldSave(); oldResume();
        expect(f.events).toEqual(["open", "cancel", "save", "open"]);
        f.hud.button("GUI:SaveGame")(); await settle();
        expect(f.events).toEqual(["open", "cancel", "save", "open", "cancel", "save"]);
        expect(f.home.leaves).toBe(2);
    } finally { f.close(); }
});

test("Resume wins once over stale Save and a later menu session can independently save", async () => {
    const f = fixture();
    try {
        f.hud.options(); await settle();
        const save = f.hud.button("GUI:SaveGame"), resume = f.hud.button("GUI:ResumeMission");
        const gate = deferred(); f.home.gates.push(gate);
        resume(); save(); resume();
        await settle(); expect(f.events).toEqual(["open"]);
        gate.resolve(); await settle();
        expect(f.events).toEqual(["open", "cancel"]);
        f.hud.options(); await settle();
        save(); resume();
        expect(f.events).toEqual(["open", "cancel", "open"]);
        f.hud.button("GUI:SaveGame")(); await settle();
        expect(f.events).toEqual(["open", "cancel", "open", "cancel", "save"]);
    } finally { f.close(); }
});

test("real close rejection restores the still-live Home controls and retries without premature Save", async () => {
    const f = fixture();
    try {
        f.hud.options(); await settle();
        const gate = deferred(); f.home.gates.push(gate);
        const save = f.hud.button("GUI:SaveGame");
        save(); await settle();
        expect(f.hud.labels()).toEqual([]);
        expect(f.hud.visible()).toBe(false);
        gate.reject(new Error("authored onLeave rejection"));
        await settle();
        expect(f.events).toEqual(["open"]);
        expect(f.menu.getCurrentScreen()).toBe(f.home);
        expect(f.hud.labels()).toContain("GUI:SaveGame");
        expect(f.hud.visible()).toBe(true);
        expect(f.home.leaves).toBe(1);
        f.hud.button("GUI:SaveGame")(); save(); await settle();
        expect(f.events).toEqual(["open", "cancel", "save"]);
        expect(f.home.leaves).toBe(2);
    } finally { f.close(); }
});

test("disposing while a real close is pending never dispatches an abandoned terminal action", async () => {
    const f = fixture();
    try {
        f.hud.options(); await settle();
        const save = f.hud.button("GUI:SaveGame"), resume = f.hud.button("GUI:ResumeMission");
        const gate = deferred(); f.home.gates.push(gate);
        save(); await settle();
        f.menu.dispose();
        save(); resume(); f.hud.options(); f.hud.diplo();
        gate.resolve(); await settle();
        expect(f.events).toEqual(["open"]);
        expect(f.menu.getCurrentScreen()).toBeUndefined();
    } finally { f.close(); }
});

test("a HUD replacement disconnects the old pause buttons and a genuine new HUD can reopen", async () => {
    const f = fixture();
    try {
        const replacement = makeHud();
        f.menu.handleHudChange(replacement.hud);
        f.hud.options(); f.hud.diplo(); await settle();
        expect(f.events).toEqual([]);
        replacement.options(); replacement.options(); await settle();
        expect(f.events).toEqual(["open"]);
        const old = replacement.button("GUI:ResumeMission");
        old(); await settle();
        expect(f.events).toEqual(["open", "cancel"]);
        f.hud.options(); old(); await settle();
        expect(f.events).toEqual(["open", "cancel"]);
        replacement.options(); await settle();
        expect(f.events).toEqual(["open", "cancel", "open"]);
        replacement.button("GUI:ResumeMission")(); await settle();
        expect(f.events).toEqual(["open", "cancel", "open", "cancel"]);
    } finally { f.close(); }
});

test("multiplayer Observe admits once and releases the menu for a fresh Diplo and Cancel", async () => {
    const f = fixture(false);
    try {
        f.hud.options(); await settle();
        expect(f.hud.labels()).not.toContain("GUI:SaveGame");
        f.hud.button("GUI:AbortMission")(); await settle();
        const observe = f.hud.button("GUI:Observe"), quit = f.hud.button("GUI:Quit");
        observe(); quit(); observe(); await settle();
        expect(f.events).toEqual(["open", "observe"]);
        f.hud.diplo(); await settle();
        expect(f.menu.getCurrentScreen()).toBe(f.diplo);
        observe(); quit();
        f.hud.button("GUI:ResumeMission")(); await settle();
        expect(f.events).toEqual(["open", "observe", "open", "cancel"]);
    } finally { f.close(); }
});

test("failed opening without a screen releases only the pause and permits a later Diplo", async () => {
    const f = fixture(true, false);
    try {
        f.hud.options(); await settle();
        expect(f.events).toEqual(["open", "cancel"]);
        expect(f.menu.getCurrentScreen()).toBeUndefined();
        f.hud.diplo(); await settle();
        expect(f.menu.getCurrentScreen()).toBe(f.diplo);
        f.hud.button("GUI:ResumeMission")(); await settle();
        expect(f.events).toEqual(["open", "cancel", "open", "cancel"]);
    } finally { f.close(); }
});


test("retained Save/Resume and repeated Abort cannot overlap a pending real menu stack transition", async () => {
    const f = fixture();
    try {
        f.hud.options(); await settle();
        const stackGate = deferred(); f.home.stackGates.push(stackGate);
        const abort = f.hud.button("GUI:AbortMission"), save = f.hud.button("GUI:SaveGame"), resume = f.hud.button("GUI:ResumeMission");
        abort(); abort(); save(); resume(); f.menu.close();
        await settle();
        expect(f.home.stacks).toBe(1);
        expect(f.home.leaves).toBe(0);
        expect(f.events).toEqual(["open"]);
        stackGate.resolve(); await settle();
        expect(f.menu.getCurrentScreen()).toBe(f.quit);
        save(); expect(f.events).toEqual(["open"]);
        f.hud.button("GUI:ResumeMission")(); await settle();
        expect(f.quit.leaves).toBe(1);
        expect(f.home.leaves).toBe(1);
        expect(f.events).toEqual(["open", "cancel"]);
    } finally { f.close(); }
});


test("retained Abort and Options cannot orphan a closed menu or mutate a fresh Diplo or Home session", async () => {
    const f = fixture();
    try {
        f.hud.options(); await settle();
        const abort = f.hud.button("GUI:AbortMission"), options = f.hud.button("GUI:Options");
        f.hud.button("GUI:ResumeMission")(); await settle();
        abort(); options(); await settle();
        expect(f.menu.getCurrentScreen()).toBeUndefined();
        expect(f.events).toEqual(["open", "cancel"]);
        f.hud.diplo(); await settle();
        abort(); options(); await settle();
        expect(f.menu.getCurrentScreen()).toBe(f.diplo);
        f.hud.button("GUI:ResumeMission")(); await settle();
        f.hud.options(); await settle();
        abort(); options(); await settle();
        expect(f.menu.getCurrentScreen()).toBe(f.home);
        f.hud.button("GUI:Options")(); await settle();
        expect(f.menu.getCurrentScreen()).toBe(f.options);
        f.hud.button("GUI:Back")(); await settle();
        expect(f.menu.getCurrentScreen()).toBe(f.home);
        f.hud.button("GUI:AbortMission")(); await settle();
        expect(f.menu.getCurrentScreen()).toBe(f.quit);
        f.hud.button("GUI:ResumeMission")(); await settle();
        expect(f.events).toEqual(["open", "cancel", "open", "cancel", "open", "cancel"]);
        expect(f.menu.getCurrentScreen()).toBeUndefined();
    } finally { f.close(); }
});

test("HUD re-render invalidates retained sidebar routes while fresh current controls still navigate", async () => {
    const f = fixture();
    try {
        f.hud.options(); await settle();
        const oldAbort = f.hud.button("GUI:AbortMission"), oldOptions = f.hud.button("GUI:Options");
        const replacement = makeHud(); f.menu.handleHudChange(replacement.hud);
        oldAbort(); oldOptions(); await settle();
        expect(f.menu.getCurrentScreen()).toBe(f.home);
        replacement.button("GUI:Options")(); await settle();
        expect(f.menu.getCurrentScreen()).toBe(f.options);
        replacement.button("GUI:Back")(); await settle();
        expect(f.menu.getCurrentScreen()).toBe(f.home);
        replacement.button("GUI:ResumeMission")(); await settle();
        expect(f.events).toEqual(["open", "cancel"]);
    } finally { f.close(); }
});

test("real mission briefing DOM shortcut and Back are owned by the current rendered view even after HUD replacement", async () => {
    const f = fixture();
    const hud = makeHud();
    const controller = new GameMenuController(hud.hud);
    const views: any[] = [];
    const renderer = {render(element: any) { views.push(element.props.props); return [{}]; }};
    const home = new GameMenuHomeScreen(strings, {isAvailable: () => true, toggle() {}} as any, renderer);
    const briefing = new MissionBriefingScreen(strings, renderer);
    home.setController(controller); briefing.setController(controller);
    controller.addScreen(ScreenType.Home, home);
    controller.addScreen(ScreenType.MissionBriefing, briefing);
    const owner = {};
    try {
        await controller.openSession(owner, ScreenType.Home, {
            onCancel() {}, missionBriefing:{mapTitle:"Authored", mapName:"authored.map", text:"Authored text"},
        });
        const oldShortcut = views.at(-1).onOpen;
        controller.setHud(makeHud().hud); controller.rerenderCurrentScreen();
        const newShortcut = views.at(-1).onOpen;
        expect(newShortcut).not.toBe(oldShortcut);
        oldShortcut(); await settle();
        expect(controller.getCurrentScreen()).toBe(home);
        newShortcut(); await settle();
        expect(controller.getCurrentScreen()).toBe(briefing);
        const oldBack = views.at(-1).onBack;
        controller.setHud(makeHud().hud); controller.rerenderCurrentScreen();
        const newBack = views.at(-1).onBack;
        oldBack(); await settle();
        expect(controller.getCurrentScreen()).toBe(briefing);
        newBack(); await settle();
        expect(controller.getCurrentScreen()).toBe(home);
        oldShortcut(); newShortcut(); await settle();
        expect(controller.getCurrentScreen()).toBe(home);
        views.at(-1).onOpen(); await settle();
        expect(controller.getCurrentScreen()).toBe(briefing);
        oldBack(); newBack(); await settle();
        expect(controller.getCurrentScreen()).toBe(briefing);
        views.at(-1).onBack(); await settle();
        expect(controller.getCurrentScreen()).toBe(home);
        await controller.close(owner);
        oldShortcut(); newShortcut(); oldBack(); newBack();
        await controller.pushScreen(ScreenType.MissionBriefing, {});
        await settle();
        expect(controller.getCurrentScreen()).toBeUndefined();
    } finally { controller.destroy(); f.close(); }
});

test("real diplomacy DOM cancel from a replaced view cannot act but its fresh view may", async () => {
    const f = fixture();
    const controller = new GameMenuController(makeHud().hud);
    const views: any[] = [];
    const diplo = new DiploScreen(strings, {render(element: any) { views.push(element.props.props); return [{}]; }},
        {onFrame:{subscribe(){},unsubscribe(){}}}, {getById: () => ({label:"mode"})}, {value:false} as any, new Set());
    diplo.setController(controller); controller.addScreen(ScreenType.Diplo, diplo);
    const owner = {}; let cancels=0;
    try {
        await controller.openSession(owner, ScreenType.Diplo, {
            game:{gameOpts:{mapTitle:"Authored"},campaignMode:false,alliances:{filterByPlayer:()=>[]},getNonNeutralPlayers:()=>[]},
            isSinglePlayer:true,onCancel:()=>++cancels,
        });
        const oldCancel=views.at(-1).onCancelMessage;
        controller.setHud(makeHud().hud); controller.rerenderCurrentScreen();
        const newCancel=views.at(-1).onCancelMessage;
        oldCancel(true); expect(cancels).toBe(0);
        newCancel(false); expect(cancels).toBe(0);
        newCancel(true); expect(cancels).toBe(1);
        await controller.close(owner);
        newCancel(true); expect(cancels).toBe(1);
    } finally { controller.destroy(); f.close(); }
});


test("real in-game Options preference rejection on Sound push and Back pop restores fresh live controls and content for retry", async () => {
    const f = fixture();
    const hud = makeHud(), controller = new GameMenuController(hud.hud);
    const owner = {};
    const home = new GameMenuHomeScreen(strings, {isAvailable: () => true, toggle() {}} as any);
    const sound = new OptionsProbe();
    let serialized = "initial", rejectWrite = true, writes = 0, renderCount = 0;
    const renderer = {render(_view: any): [any] { return [{id:++renderCount}]; }};
    const options = new OptionsScreen(strings, renderer, {serialize:()=>serialized} as any,
        {setItem() { ++writes; if (rejectWrite) throw Error("authored settings quota"); }},
        {}, true, false);
    home.setController(controller); options.setController(controller as any); sound.setController(controller);
    controller.addScreen(ScreenType.Home, home);
    controller.addScreen(ScreenType.Options, options);
    controller.addScreen(ScreenType.OptionsSound, sound);
    try {
        await controller.openSession(owner, ScreenType.Home, {onCancel(){}});
        hud.button("GUI:Options")(); await settle();
        expect(controller.getCurrentScreen()).toBe(options);
        const beforePush = hud.content(), staleSound = hud.button("GUI:Sound"), staleBack = hud.button("GUI:Back");
        serialized = "changed before sound";
        staleSound(); await settle();
        expect(writes).toBe(1);
        expect(controller.getCurrentScreen()).toBe(options);
        expect(hud.visible()).toBe(true);
        expect(hud.labels()).toEqual(["GUI:Sound","GUI:Keyboard","GUI:Back"]);
        expect(hud.content()).not.toBe(beforePush);
        expect(renderCount).toBe(2);
        staleSound(); staleBack(); await settle();
        expect(writes).toBe(1);
        rejectWrite = false;
        hud.button("GUI:Sound")(); await settle();
        expect(controller.getCurrentScreen()).toBe(sound);
        expect(writes).toBe(2);
        hud.button("GUI:Back")(); await settle();
        expect(controller.getCurrentScreen()).toBe(options);
        const beforePop = hud.content(), failedBack = hud.button("GUI:Back");
        serialized = "changed before back"; rejectWrite = true;
        failedBack(); await settle();
        expect(writes).toBe(3);
        expect(controller.getCurrentScreen()).toBe(options);
        expect(hud.visible()).toBe(true);
        expect(hud.content()).not.toBe(beforePop);
        failedBack(); await settle();
        expect(writes).toBe(3);
        rejectWrite = false;
        hud.button("GUI:Back")(); await settle();
        expect(writes).toBe(4);
        expect(controller.getCurrentScreen()).toBe(home);
        await controller.close(owner);
    } finally { controller.destroy(); f.close(); }
});

test("deferred actual briefing onStack and onLeave rejection restore fresh DOM retry without retaining old local latches", async () => {
    const f = fixture();
    const hud = makeHud(), controller = new GameMenuController(hud.hud);
    const owner = {}, views: any[] = [];
    const renderer = {render(element: any) { views.push(element.props.props); return [{}]; }};
    class RetryHome extends GameMenuHomeScreen {
        gates: Gate[] = [];
        async onStack() { await super.onStack(); await this.gates.shift()?.promise; }
    }
    class RetryBriefing extends MissionBriefingScreen {
        gates: Gate[] = [];
        async onLeave() { super.onLeave(); await this.gates.shift()?.promise; }
    }
    const home = new RetryHome(strings, {isAvailable:()=>true,toggle(){}} as any, renderer);
    const briefing = new RetryBriefing(strings, renderer);
    home.setController(controller); briefing.setController(controller);
    controller.addScreen(ScreenType.Home, home); controller.addScreen(ScreenType.MissionBriefing, briefing);
    try {
        await controller.openSession(owner, ScreenType.Home, {onCancel(){},missionBriefing:{mapTitle:"Authored",mapName:"authored.map",text:"Authored text"}});
        const stackGate = deferred(); home.gates.push(stackGate);
        const staleShortcut = views.at(-1).onOpen;
        staleShortcut(); await settle();
        stackGate.reject(Error("authored delayed onStack rejection")); await settle();
        expect(controller.getCurrentScreen()).toBe(home);
        const nextShortcut=views.at(-1).onOpen;
        expect(nextShortcut).not.toBe(staleShortcut);
        staleShortcut(); await settle();
        expect(controller.getCurrentScreen()).toBe(home);
        nextShortcut(); await settle();
        expect(controller.getCurrentScreen()).toBe(briefing);
        const leaveGate = deferred(); briefing.gates.push(leaveGate);
        const staleBack=views.at(-1).onBack;
        staleBack(); await settle();
        leaveGate.reject(Error("authored delayed onLeave rejection")); await settle();
        expect(controller.getCurrentScreen()).toBe(briefing);
        const nextBack=views.at(-1).onBack;
        expect(nextBack).not.toBe(staleBack);
        staleBack(); await settle();
        expect(controller.getCurrentScreen()).toBe(briefing);
        nextBack(); await settle();
        expect(controller.getCurrentScreen()).toBe(home);
        await controller.close(owner);
    } finally { controller.destroy(); f.close(); }
});
