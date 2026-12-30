import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { ModSelScreen } from "@/gui/screen/mainMenu/modSel/ModSelScreen";
import { ModManager } from "@/gui/screen/mainMenu/modSel/ModManager";
import { ModMeta } from "@/gui/screen/mainMenu/modSel/ModMeta";
import { Mod } from "@/gui/screen/mainMenu/modSel/Mod";
import { Engine } from "@/engine/Engine";
import { EngineType } from "@/engine/EngineType";
import { unavailableModScan } from "@/gui/screen/mainMenu/modSel/ModCompatibilityInventory";

let savedWindow:any;
beforeEach(()=>{savedWindow=(globalThis as any).window;(globalThis as any).window={location:{search:"",href:"http://fixture.invalid/"}};});
afterEach(()=>{if(savedWindow===undefined)delete (globalThis as any).window;else (globalThis as any).window=savedWindow;});

const meta=(id:string,version="1",supported=true)=>Object.assign(new ModMeta(),{id,name:id,version,supported,baseProfile:"yr",runtimeProfile:"yr",extensions:[]});
const item=(id:string)=>({id:"mod:"+id,kind:"mod",modId:id,name:id,baseProfile:"yr",profileId:"yr",extensions:[],status:"ready"});

async function harness() {
    const installed=[meta("a"),meta("b"),meta("builtin:yr")], routes:string[]=[], removals:string[]=[],confirmations:string[]=[];
    const manager=new ModManager(undefined as any,undefined,{loadText:async()=>"[General]"});
    Object.assign(manager,{
        loadContent:(id:string)=>routes.push(id),
        deleteModFiles:async(id:string)=>{
            removals.push(id);installed.splice(installed.findIndex(m=>m.id===id),1);
        },
        scanModCompatibility:async()=>unavailableModScan(),
    });
    let confirm=async(_message:string)=>true;
    const messages={show(){},destroy(){},updateText(){},confirm:(message:string)=>{confirmations.push(message);return confirm(message);}};
    const screen:any=new ModSelScreen({}, {get:(s:string)=>s}, {}, {handle(e:any){throw e;}}, messages,manager as any,"a",undefined,{}, {}, {});
    let buttons:any[]=[];
    const form:any={};
    screen.setController({setSidebarButtons(next:any[]){buttons=next;},hideSidebarButtons:async()=>{},showSidebarButtons(){},toggleMainVideo(){},setMainComponent(){}});
    screen.form={applyOptions:(update:(opts:any)=>void)=>update(form)};
    screen.loadAvailableMods=async()=>manager.buildModList(installed.map(m=>m.clone()));
    screen.contentRegistry={listLibrary:async()=>[item("a"),item("b")]};
    screen.availableMods=await screen.loadAvailableMods();
    screen.activeMod=screen.availableMods[0];
    form.activeMod=screen.activeMod;
    const select=async(id:string)=>screen.handleSelectMod(screen.availableMods.find((m:Mod)=>m.id===id),false);
    const action=(name:string)=>buttons.find(b=>b.label===name);
    return {screen,form,installed,routes,removals,confirmations,select,action,setConfirm:(f:(s:string)=>Promise<boolean>)=>{confirm=f;}};
}
describe("Mods active package identity survives library refresh",()=>{
    test("inactive deletion rebinds mounted active row, refuses destructive handler and unloads to base",async()=>{
        const h=await harness();
        const before=h.screen.activeMod;
        const oldEngine=Engine.getActiveEngine();
        Engine.setActiveEngine(EngineType.YurisRevenge);
        try {
            await h.select("b");
            expect(h.action("GUI:UninstallMod").disabled).toBe(false);
            await h.action("GUI:UninstallMod").onClick();
            expect(h.removals).toEqual(["b"]);
            expect(h.screen.activeMod).not.toBe(before);
            expect(h.screen.activeMod).toBe(h.screen.availableMods[0]);
            expect(h.form.activeMod).toBe(h.screen.activeMod);
            await h.select("a");
            expect(h.action("GUI:UninstallMod").disabled).toBe(true);
            await h.action("GUI:UninstallMod").onClick(); // forced handler invocation
            expect(h.confirmations.length).toBe(1);
            expect(h.removals).toEqual(["b"]);
            await h.action("GUI:UnloadMod").onClick();
            expect(h.routes).toEqual(["builtin:yr"]);
        }finally{Engine.setActiveEngine(oldEngine);}
    });
    test("stale handler, active selection and builtin cannot uninstall another row",async()=>{
        const h=await harness();await h.select("b");
        const obsolete=h.action("GUI:UninstallMod").onClick;
        await h.select("a");await obsolete();
        await h.action("GUI:UninstallMod").onClick();
        await h.select("builtin:yr");await h.action("GUI:UninstallMod").onClick();
        expect(h.confirmations).toEqual([]);expect(h.removals).toEqual([]);
    });
    test("confirmation rechecks the selected row after asynchronous replacement",async()=>{
        const h=await harness();await h.select("b");
        let approve!:(value:boolean)=>void;
        h.setConfirm(()=>new Promise(resolve=>approve=resolve));
        const pending=h.action("GUI:UninstallMod").onClick();
        await h.select("a");approve(true);await pending;
        expect(h.confirmations.length).toBe(1);expect(h.removals).toEqual([]);
    });
    test("same-ID successful import refresh preserves active marker and action",async()=>{
        const h=await harness();await h.select("a");
        const old=h.screen.activeMod;
        await h.screen.refreshImportedMod(meta("a","2"));
        expect(h.screen.activeMod).not.toBe(old);
        expect(h.form.activeMod).toBe(h.screen.selectedMod);
        expect(h.form.activeMod.meta.version).toBe("2");
        expect(h.action("GUI:UnloadMod")).toBeDefined();
        expect(h.action("GUI:UninstallMod").disabled).toBe(true);
    });
    test("a replaced unsupported active package can still return to its mounted base",async()=>{
        const h=await harness(),oldEngine=Engine.getActiveEngine();
        Engine.setActiveEngine(EngineType.YurisRevenge);
        try{
            h.screen.availableMods[0]=new Mod(meta("a","2",false),undefined);
            h.screen.rebindActiveMod();
            await h.select("a");
            expect(h.action("GUI:UnloadMod").disabled).toBe(false);
            expect(h.action("GUI:UninstallMod").disabled).toBe(true);
            await h.action("GUI:UnloadMod").onClick();
            expect(h.routes).toEqual(["builtin:yr"]);
        }finally{Engine.setActiveEngine(oldEngine);}
    });
    test("update continuation checks current canonical eligibility, not stale object flags",async()=>{
        const h=await harness();await h.select("b");
        const old=h.screen.selectedMod;
        h.screen.availableMods[1]=new Mod(meta("b","2",false),undefined);
        await h.screen.loadOrUnloadMod(old);
        expect(h.routes).toEqual([]);
        h.screen.availableMods[1]=new Mod(meta("b","3",true),undefined);
        await h.screen.loadOrUnloadMod(old);
        expect(h.routes).toEqual(["mod:b"]);
    });
});


describe("Mods import before storage is ready", () => {
    for (const disposalRejects of [false, true]) {
        test(`disposes the unconsumed archive and reports storage unavailable (cleanup failure: ${disposalRejects})`, async () => {
            const h = await harness();
            expect(h.screen.modManager.getModDir()).toBeUndefined();
            const events: string[] = [];
            const errors: Array<[string, string]> = [];
            let disposeCalls = 0, streamCalls = 0;
            h.screen.messageBoxApi.show = () => events.push("show");
            h.screen.messageBoxApi.destroy = () => events.push("destroy");
            h.screen.handleError = (error: Error, message: string) => {
                errors.push([error.message, message]);
                events.push("error");
            };
            await h.screen.importModFromFile({
                name: "fixture.zip",
                stream: () => { streamCalls++; throw new Error("unavailable storage must not read archive"); },
                dispose: async () => {
                    disposeCalls++;
                    events.push("dispose-start");
                    await Promise.resolve();
                    events.push("dispose-end");
                    if (disposalRejects) throw new Error("fixture cleanup failure");
                },
            }, false);
            expect(streamCalls).toBe(0);
            expect(disposeCalls).toBe(1);
            expect(events).toEqual(["show", "destroy", "dispose-start", "dispose-end", "error"]);
            expect(errors).toEqual([["The Android mod storage is not ready yet", "GUI:ImportModError"]]);
            expect(h.routes).toEqual([]);
        });
    }
});
