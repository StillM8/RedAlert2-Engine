import { expect,test } from "bun:test";
import { PregameController } from "@/gui/screen/mainMenu/lobby/PregameController";
import { authoredLanFile,createLanMapFixture } from "../helpers/LanMapRoom";
const originalWindow=Object.getOwnPropertyDescriptor(globalThis,"window");
if (!(globalThis as any).window) Object.defineProperty(globalThis,"window",{configurable:true,writable:true,value:{}});
const {LanSetupScreen}=await import("@/gui/screen/mainMenu/lan/LanSetupScreen");
if(originalWindow)Object.defineProperty(globalThis,"window",originalWindow);else Reflect.deleteProperty(globalThis,"window");
const noop=()=>{};
function screenFor(f:ReturnType<typeof createLanMapFixture>,files:any[]){
    const entries=files.map(file=>({fileName:file.filename,maxSlots:3,official:false,gameModes:[{id:1}],getFullMapTitle:()=>file.filename}));
    const mode={id:1,label:"Battle",mpDialogSettings:{mustAlly:false,alliesAllowed:true}};
    const modes={getAll:()=>[mode],getById:()=>mode};
    const strings={get:(s:string)=>s},prefs={getItem:()=>undefined,setItem:noop,removeItem:noop};
    const pregame=new PregameController(strings,{mpDialogSettings:{},getMultiplayerCountries:()=>[],getMultiplayerColors:()=>new Map()},
        {load:async(name:string)=>files.find(f=>f.filename===name)},
        {getAll:()=>entries,getByName:(name:string)=>entries.find(f=>f.fileName===name)},modes,prefs,"Blue");
    const current=f.host.getSnapshot().roomState!;
    pregame.hydrate({gameOpts:current.gameOpts,slotsInfo:current.slotsInfo,currentMapFile:undefined});
    const screen:any=Object.create(LanSetupScreen.prototype);
    Object.assign(screen,{pregameController:pregame,meshSession:f.mesh[0],roomSession:f.host,messageBoxApi:{show:noop},
        subscribeRoomEvents:noop,refreshSidebarButtons:noop,refreshSidebarMpText:noop,refreshSidebarPreview:noop,refreshView:noop,
        controller:{showSidebarButtons:noop}});
    return {screen,mode};
}
test("returning from actual LAN map chooser updates existing latest room, preserving guest picks and AI",async()=>{
    const f=createLanMapFixture();
    try{
        const a=authoredLanFile("a.map","first"),b=authoredLanFile("b.map","second");
        f.initial(a);f.connect();await f.flush();f.setBot();await f.flush();
        const {screen,mode}=screenFor(f,[a,b]);
        // The guest may change a seat choice while the host's chooser is open.
        const guest=f.guest.getSnapshot().roomState!.humanAssignments.find(p=>p.peerId==="guest")!;
        await f.guest.requestSlotConfig(guest.slotIndex,{countryId:1,colorId:3,startPos:1,teamId:0});await f.flush();
        screen.onUnstack({gameMode:mode,mapName:b.filename,changedMapFile:b});
        await f.flush();
        const result=f.host.getSnapshot().roomState!;
        expect(result.gameOpts.credits).toBe(4500);expect(result.gameOpts.aiPlayers[2]?.difficulty).toBeDefined();
        expect(result.gameOpts.humanPlayers[1]).toMatchObject({name:"Amber",countryId:1,colorId:3,startPos:1,teamId:0});
        expect(f.guest.getResolvedCustomMapFile()?.filename).toBe(b.filename);
        expect(f.host.getSnapshot().canStart).toBe(true);
    }finally{f.dispose();}
});
test("accepting unchanged official map with no new picker bytes preserves selection and readiness",async()=>{
    const f=createLanMapFixture();
    try{
        const a=authoredLanFile("official.map","same");f.cache[1].set(a.filename,a);
        f.initial(a,true);f.connect();await f.flush();
        const {screen,mode}=screenFor(f,[a]),old=f.host.getSnapshot().roomState!;
        screen.onUnstack({gameMode:mode,mapName:a.filename});
        await f.flush();
        expect(f.host.getSnapshot().roomState!.mapSelectionId).toBe(old.mapSelectionId);
        expect(f.host.getSnapshot().canStart).toBe(true);
    }finally{f.dispose();}
});
