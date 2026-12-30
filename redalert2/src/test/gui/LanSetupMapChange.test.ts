import { expect,test } from "bun:test";
import { PregameController } from "@/gui/screen/mainMenu/lobby/PregameController";
import { LobbyForm } from "@/gui/screen/mainMenu/lobby/component/LobbyForm";
import { LobbyType,SlotOccupation } from "@/gui/screen/mainMenu/lobby/component/viewmodel/lobby";
import { SlotType } from "@/network/gameopt/SlotInfo";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
import { LAN_CUSTOM_AI_BLOCK_REASON,LAN_UNSUPPORTED_CUSTOM_AI_OPTION } from "@/game/gameopts/LanAiPolicy";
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

test("actual LAN lobby renders persisted unsupported AI as held, gives a clear start reason, and permits ordinary replacement",async()=>{
    const f=createLanMapFixture();
    try{
        const a=authoredLanFile("a.map","first");
        f.initial(a);f.connect();await f.flush();f.setBot();await f.flush();
        const prior=f.host.getSnapshot().roomState!,aiPlayers=[...prior.gameOpts.aiPlayers],slotsInfo=[...prior.slotsInfo];
        aiPlayers[2]={...aiPlayers[2]!,difficulty:AiDifficulty.Custom,customBotId:"saved-second-bot"};
        slotsInfo[2]={type:SlotType.Ai,difficulty:AiDifficulty.Custom,customBotId:"saved-second-bot"};
        f.host.applyHostPregameSnapshot({gameOpts:{...prior.gameOpts,aiPlayers},slotsInfo,currentMapFile:a});await f.flush();
        const {screen}=screenFor(f,[a]);const model:PregameController=screen.pregameController;
        const notices:string[]=[];screen.messageBoxApi={show:(s:string)=>notices.push(s)};
        await screen.startLanGame();
        expect(notices).toEqual([LAN_CUSTOM_AI_BLOCK_REASON]);
        const props=model.createLobbyFormProps({lobbyType:LobbyType.MultiplayerHost,activeSlotIndex:0,lanBuiltInAiOnly:true});
        expect([...props.availableAiNames.keys()]).toEqual(["Normal","Easy","Brutal","Medium"]);
        expect(props.playerSlots[2].lanUnsupportedCustomAi).toBe(true);
        const actualForm=new LobbyForm(props),selector:any=actualForm.renderPlayerSelect(props.playerSlots[2],2,LobbyType.MultiplayerHost);
        expect(selector.props.initialValue).toBe(LAN_UNSUPPORTED_CUSTOM_AI_OPTION);
        expect(selector.props.disabled).toBe(false);
        const held=selector.props.children.find((x:any)=>x?.props.value===LAN_UNSUPPORTED_CUSTOM_AI_OPTION);
        expect(held.props.label).toContain("saved-second-bot");
        expect(held.props.disabled).toBe(true);expect(held.props.tooltip).toBe(LAN_CUSTOM_AI_BLOCK_REASON);
        // Even a stale Custom callback cannot silently switch this persisted
        // unsupported slot to a different bot or install custom content.
        actualForm.onPlayerSelect("Custom:other",2);
        props.onSlotChange(SlotOccupation.Occupied,2,AiDifficulty.Custom,"other");
        expect(model.getGameOpts().aiPlayers[2]?.customBotId).toBe("saved-second-bot");
        // Ordinary singleplayer choices are still offered by the same form.
        const offline=model.createLobbyFormProps({lobbyType:LobbyType.Singleplayer,activeSlotIndex:0});
        expect([...offline.availableAiNames.keys()].some((k:string)=>k==="Custom"||k.startsWith("Custom:"))).toBe(true);
        actualForm.onPlayerSelect("Normal",2);
        expect(model.getGameOpts().aiPlayers[2]?.difficulty).toBe(AiDifficulty.Normal);
        expect(model.getGameOpts().aiPlayers[2]?.customBotId).toBeUndefined();
        f.host.applyHostPregameSnapshot(model.getSnapshot());await f.flush();
        expect(f.host.getSnapshot().canStart).toBe(true);
        expect(f.host.getSnapshot().startBlockedReason).toBeUndefined();
        const launches:any[]=[];f.guest.onLaunch.subscribe(d=>launches.push(d));
        await screen.startLanGame();await f.flush();
        expect(launches).toHaveLength(1);expect(launches[0].gameOpts.aiPlayers[2].difficulty).toBe(AiDifficulty.Normal);
    }finally{f.dispose();}
});
