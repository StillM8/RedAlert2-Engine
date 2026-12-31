import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { EventDispatcher } from "@/util/event";
import { ChatTypingHandler } from "@/gui/screen/game/ChatTypingHandler";
import { WorldInteraction } from "@/gui/screen/game/worldInteraction/WorldInteraction";
import { UnitSelectionHandler } from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import { KeyBinds } from "@/gui/screen/game/worldInteraction/keyboard/KeyBinds";
import { KeyboardHandler } from "@/gui/screen/game/worldInteraction/keyboard/KeyboardHandler";
import { KeyCommandType } from "@/gui/screen/game/worldInteraction/keyboard/KeyCommandType";
import { TriggerMode } from "@/gui/screen/game/worldInteraction/keyboard/KeyCommand";
import { SelectByTypeCmd } from "@/gui/screen/game/worldInteraction/keyboard/command/SelectTypeByCmd";
import { startBranchingCampaign } from "../helpers/BranchingCampaign";

function key(keyCode = 84, shiftKey = false, name = shiftKey ? "T" : "t"): KeyboardEvent {
    return { key: name, keyCode, repeat: false, altKey: false, ctrlKey: false, shiftKey, metaKey: false,
        preventDefault() {}, stopPropagation() {} } as KeyboardEvent;
}
function fixture() {
    const match = startBranchingCampaign(undefined, undefined, 1, s => s, {edition:"none", npatchEdition:"none"});
    const units = match.local.getOwnedObjects().filter(o => o.isUnit());
    expect(units).toHaveLength(2);
    expect(units.every(u => u.name === "MECHANIC" && u.owner === match.local && u.isSpawned && u.rules.selectable)).toBe(true);
    const scene = {viewport:{x:0,y:0,width:100,height:100}, add(){}, remove(){}};
    const selection = new UnitSelectionHandler(scene, undefined, match.local, match.game.getUnitSelection(),
        {getEntitiesAtScreenBox: () => units.map(gameObject => ({gameObject}))}, 2, "none", match.game);
    const binds = new KeyBinds(undefined, "", new IniFile("[Hotkey]"))
        .loadHotKeys(new IniFile("[Hotkey]\nTypeSelect=84\nHealthNav=340\nPlanningMode=90"));
    const keys = new KeyboardHandler(binds, false), cmd = new SelectByTypeCmd(selection);
    cmd.init(); keys.registerCommand(KeyCommandType.TypeSelect, cmd);
    const queries: number[] = [];
    const observe = (e: any) => { if (e.queryType) queries.push(e.queryType); };
    selection.onUserSelectionUpdate.subscribe(observe);
    const single = (i: number) => expect(selection.getSelectedUnits().map(u => u.id)).toEqual([units[i].id]);
    const both = () => expect(selection.getSelectedUnits().map(u => u.id).sort((a,b)=>a-b))
        .toEqual(units.map(u => u.id).sort((a,b)=>a-b));
    return { match, units, scene, selection, keys, cmd, queries, single, both,
        click(i: number) { selection.selectSingleUnit(units[i]); },
        close() { keys.dispose(); cmd.dispose(); selection.onUserSelectionUpdate.unsubscribe(observe); selection.dispose(); match.dispose(); } };
}

test("stock Type Select releases its admitted T despite modifier or conflicting release binding", () => {
    const f = fixture(); try {
        const other: boolean[] = [];
        f.keys.registerCommand(KeyCommandType.HealthNav, {triggerMode:TriggerMode.KeyUp, execute:(up:boolean)=>other.push(up)});
        f.click(0); f.single(0);
        f.keys.handleKeyDown(key()); f.keys.handleKeyUp(key(84,true));
        f.both(); expect(f.queries).toEqual([1]); expect(other).toEqual([]);
        f.click(1); f.single(1); expect(f.queries).toEqual([1]);
        // A Shift+T press was never admitted to Type Select.
        f.keys.handleKeyDown(key(84,true)); f.keys.handleKeyUp(key());
        f.single(1); expect(f.queries).toEqual([1]);
    } finally { f.close(); }
});

test("stock Type Select chat pause cancels held selection and stale release without a query", () => {
    const f = fixture(); const messages = {isComposing:false};
    const chat = new ChatTypingHandler(f.keys, {pause(){}, unpause(){}}, messages, {});
    try {
        f.click(0); f.keys.handleKeyDown(key());
        chat.handleKeyDown(key(13,false,"Enter")); expect(messages.isComposing).toBe(true);
        f.keys.handleKeyUp(key());
        chat.endTyping(); expect(messages.isComposing).toBe(false);
        f.keys.handleKeyUp(key()); f.click(1); f.single(1); expect(f.queries).toEqual([]);
        f.keys.handleKeyDown(key()); f.keys.handleKeyUp(key()); f.both(); expect(f.queries).toEqual([1]);
    } finally { chat.dispose(); f.close(); }
});

test("stock Type Select actual world blur and visibility reset cancel before later release or click", () => {
    const f = fixture();
    const documentEvents = new Map<string,()=>void>(), windowEvents = new Map<string,()=>void>();
    const events = (map:Map<string,()=>void>) => ({
        addEventListener(name:string, fn:()=>void) { map.set(name,fn); },
        removeEventListener(name:string) { map.delete(name); },
    });
    const doc = {...events(documentEvents), defaultView:events(windowEvents), hidden:false};
    const inert = {init(){},reset(){},update(){},cancel(){},dispose(){},setPointerType(){}};
    const pointerEvents = {addEventListener(){},removeEventListener(){}};
    const hover = {...inert,onHoverChange:new EventDispatcher()};
    const minimap = {minimap:{onClick:new EventDispatcher(),onRightClick:new EventDispatcher(),onMouseOver:new EventDispatcher(),
        onMouseMove:new EventDispatcher(),onMouseOut:new EventDispatcher()}};
    const world = new WorldInteraction(f.scene,inert,pointerEvents,inert,{...inert,resetInput(){}},hover,inert,{},f.selection,{},f.keys,
        inert,inert,minimap,{},doc as unknown as Document,{onFrame:new EventDispatcher()},inert,{value:false},{value:false},undefined);
    try {
        world.init();
        f.click(0); f.keys.handleKeyDown(key());
        windowEvents.get("blur")!();
        f.keys.handleKeyUp(key()); f.click(1); f.single(1); expect(f.queries).toEqual([]);
        f.keys.handleKeyDown(key()); doc.hidden = true; documentEvents.get("visibilitychange")!();
        f.click(0); f.single(0); doc.hidden = false;
        f.keys.handleKeyUp(key()); expect(f.queries).toEqual([]);
    } finally { world.dispose(); f.close(); }
});

test("stock Type Select ordinary tap and held click remain active but unregister and dispose cancel", () => {
    const f = fixture(); try {
        f.click(0); f.keys.handleKeyDown(key()); f.keys.handleKeyUp(key()); f.both(); expect(f.queries).toEqual([1]);
        f.selection.deselectAll(); f.keys.handleKeyDown(key()); f.click(1); f.both(); expect(f.queries).toEqual([1,1]);
        f.keys.handleKeyUp(key()); f.click(0); f.single(0);
        f.keys.handleKeyDown(key()); f.keys.unregisterCommand(KeyCommandType.TypeSelect);
        f.keys.registerCommand(KeyCommandType.TypeSelect,f.cmd);
        const before = f.queries.length;
        f.keys.handleKeyUp(key()); f.click(1); f.single(1); expect(f.queries).toHaveLength(before);
        // The explicit command-bar invocation remains one complete tap.
        f.keys.handleKeyDown(key()); f.keys.executeCommand(KeyCommandType.TypeSelect); f.both();
        f.keys.handleKeyUp(key()); f.click(0); f.single(0); expect(f.queries).toHaveLength(before+1);
        // PlanningMode still uses its existing any-modifier fallback.
        const planning: boolean[] = [];
        f.keys.registerCommand(KeyCommandType.PlanningMode,{triggerMode:TriggerMode.KeyDownUp,execute:(up:boolean)=>planning.push(up)});
        f.keys.handleKeyDown(key(90,true,"Z")); f.keys.handleKeyUp(key(90,false,"z"));
        expect(planning).toEqual([false,true]);
        f.keys.handleKeyDown(key()); f.keys.dispose(); f.click(1); f.single(1);
        expect(f.queries).toHaveLength(before+1);
    } finally { f.close(); }
});
