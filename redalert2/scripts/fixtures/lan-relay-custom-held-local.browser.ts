import "../../src/setupThreeGlobal";
import React from "react";
import {createRoot} from "react-dom/client";
import {MapDigest} from "@/engine/MapDigest";
import {IniFile} from "@/data/IniFile";
import {VirtualFile} from "@/data/vfs/VirtualFile";
import {LanMeshSession} from "@/network/lan/LanMeshSession";
import {LanRoomSession} from "@/network/lan/LanRoomSession";
import {LanSetupScreen} from "@/gui/screen/mainMenu/lan/LanSetupScreen";
import {LanSetup} from "@/gui/screen/mainMenu/lan/component/LanSetup";
import {PregameController} from "@/gui/screen/mainMenu/lobby/PregameController";
import {ChatHistory} from "@/gui/chat/ChatHistory";
import {SlotType} from "@/network/gameopt/SlotInfo";
import {AiDifficulty} from "@/game/gameopts/GameOpts";
import {LAN_CUSTOM_AI_BLOCK_REASON} from "@/game/gameopts/LanAiPolicy";
import {GameModes} from "@/game/ini/GameModes";
import {Rules} from "@/game/rules/Rules";
import {rules} from "@/test/helpers/AuthoredRelayContent";
import {authoredLanFile,authoredLanOptions} from "@/test/helpers/LanMapRoom";

const cfg=rules.clone(),modes=new GameModes(new IniFile("[Battle]\n1=Battle,Fixture,local.ini,standard,yes"),()=>cfg);
const a=authoredLanFile("a.map","first",true),b=authoredLanFile("b.map","second",true),wrongA=authoredLanFile("a.map","wrong",true);
const heldBot="persisted-fixture-bot",digestA=MapDigest.compute(a),digestB=MapDigest.compute(b);
const pause=(ms=5)=>new Promise(r=>setTimeout(r,ms));
async function wait(test:()=>boolean,label:string,timeout=10000){
    const until=Date.now()+timeout;
    while(!test()&&Date.now()<until)await pause();
    if(!test())throw Error("Timeout: "+label);
}
(window as any).setupRelayFixture=(asHost:boolean)=>{
    const mesh=new LanMeshSession(),name=asHost?"Blue":"Amber",localCache=new Map<string,VirtualFile>();
    mesh.updateSelfName(name);
    if(asHost){localCache.set(a.filename,a);localCache.set(b.filename,b);}
    else localCache.set(wrongA.filename,wrongA);
    const send=mesh.sendAppMessage.bind(mesh),heldB:{peerId:string;payload:unknown}[]=[];
    // Test-only delivery delay for the exact current B acknowledgement on the
    // guest's individual real mesh. All other real WS messages unchanged;
    // release the original actual app envelope through the original transport.
    let holdB=!asHost;
    if(!asHost)mesh.sendAppMessage=(peerId:string,payload:unknown)=>{
        const p=payload as any;
        if(holdB&&p?.type==="map-complete"&&p.digest===digestB&&p.ok===true){
            if(heldB.length>=16)throw Error("Unexpected repeated fixture map-complete");
            heldB.push({peerId,payload:structuredClone(payload)});return;
        }
        return send(peerId,payload);
    };
    const loader={load:async(name:string)=>{
        const f=localCache.get(name);if(!f)throw Error("Missing authored local map "+name);return f.freshReader();
    }};
    const room=new LanRoomSession(mesh,modes,loader,"same-authored-content");
    const prefs={getItem:()=>undefined,setItem:()=>{},removeItem:()=>{}},strings={get:(s:string)=>s},
        entries=[a,b].map(file=>({fileName:file.filename,maxSlots:3,official:file.filename===a.filename,gameModes:[{id:1}],getFullMapTitle:()=>file.filename})),
        pregame=new PregameController(strings,new Rules(cfg),loader,{getAll:()=>entries,getByName:(n:string)=>entries.find(e=>e.fileName===n)},modes,prefs,name);
    const chat=new ChatHistory(),received=new Set<string>(),notices:string[]=[],receivedAcks:{from:string;selectionId:string;digest:string;ok:boolean}[]=[];
    let launch:any;
    // Room subscribed first; this witness is observational and contains only
    // bounded scalar app envelopes, never a relay code, map bytes or bot code.
    mesh.onAppMessage.subscribe(entry=>{
        const payload=entry.payload as any;received.add(payload?.type);
        if(payload?.type==="map-complete"){
            if(receivedAcks.length>=64)throw Error("Unexpected repeated fixture acknowledgement");
            receivedAcks.push({from:entry.from.id,selectionId:payload.mapSelectionId,digest:payload.digest,ok:payload.ok});
        }
    });
    room.onLaunch.subscribe(d=>launch=d);
    if(asHost){
        // Persisted unsupported selection only. Never load or execute any
        // custom bot; the normal lobby cannot newly offer this choice.
        const opts=authoredLanOptions(a,true);opts.credits=4500;
        opts.aiPlayers[2]={difficulty:AiDifficulty.Custom,customBotId:heldBot,countryId:1,colorId:2,startPos:2,teamId:-1};
        room.startHosting({gameOpts:opts,slotsInfo:[{type:SlotType.Player,name},{type:SlotType.Open},
            {type:SlotType.Ai,difficulty:AiDifficulty.Custom,customBotId:heldBot},
            ...Array.from({length:5},()=>({type:SlotType.Closed}))],currentMapFile:a});
    }

    // Thin fixture host for the real screen callbacks and waiting-room UI.
    // Full game scene/terrain is not launched here: the adjacent unchanged
    // relay qualification already covers real matched simulation turns.
    const root=createRoot(document.querySelector("#app")!),sidebar=document.querySelector("#sidebar")!;
    const screen:any=Object.create(LanSetupScreen.prototype);
    const props:any={strings,meshSession:mesh,roomSession:room,chatHistory:chat,pregameController:pregame,recentSessions:[],
        onStartGame:()=>{},onLeaveRoom:()=>{},onChangeMap:()=>{},onToggleReady:()=>{},
        onHostPregameChanged:()=>room.applyHostPregameSnapshot(pregame.getSnapshot())};
    const render=()=>root.render(React.createElement(LanSetup,{...props}));
    Object.assign(screen,{meshSession:mesh,roomSession:room,pregameController:pregame,relayNonce:0,
        subscribeRoomEvents:()=>{},refreshSidebarMpText:()=>{},refreshSidebarPreview:async()=>{},refreshView:render,
        messageBoxApi:{show:(text:string)=>notices.push(text)},
        form:{applyOptions:(fn:any)=>{fn(props);render();}},
        controller:{showSidebarButtons:()=>{},setSidebarButtons:(buttons:any[])=>{
            sidebar.replaceChildren(...buttons.map(item=>{
                const button=document.createElement("button");button.textContent=item.label;button.disabled=!!item.disabled;button.title=item.tooltip??"";
                button.onclick=item.onClick;return button;
            }));
        }}});
    const refresh=()=>screen.refreshSidebarButtons();
    mesh.onSnapshotChange.subscribe(refresh);room.onSnapshotChange.subscribe(refresh);
    render();refresh();
    return (window as any).relayFixture={
        snapshot(){
            const r=room.getSnapshot();
            return {canStart:r.canStart,isRoomActive:r.isRoomActive,isHost:r.isHost,mesh:mesh.getSnapshot(),map:r.roomState?.gameOpts.mapName,
                gameOpts:r.roomState?.gameOpts,slotsInfo:r.roomState?.slotsInfo,selectionId:r.roomState?.mapSelectionId,reason:r.startBlockedReason,
                transfer:r.members.map(m=>({name:m.name,status:m.mapTransfer.status})),localReady:r.localMapFileReady,heldB:heldB.length,
                digest:room.getResolvedMapFile()?MapDigest.compute(room.getResolvedMapFile()!):undefined,
                received:[...received],receivedAcks:receivedAcks.slice(),notices:notices.slice(),launched:!!launch};
        },
        async chooseGuest(){
            await wait(()=>!!room.getSnapshot().roomState,"guest room");
            const slot=room.getSnapshot().roomState!.humanAssignments.find(h=>h.peerId===mesh.getSelf().id)!;
            await room.requestSlotConfig(slot.slotIndex,{countryId:1,colorId:3,startPos:1,teamId:0});
        },
        changeMap(){
            // Actual production chooser-return path, not a new room or direct
            // state mutation. The synthetic chooser supplies known B.
            const before=room.getSnapshot().roomState!.mapSelectionId;
            screen.onUnstack({gameMode:modes.getById(1),mapName:b.filename,changedMapFile:b.freshReader()});
            const after=room.getSnapshot();return {changed:after.roomState!.mapSelectionId!==before,blocked:!after.canStart};
        },
        tryStart(){try{room.startGame({screenType:0});return null;}catch(e){return String((e as Error).message);}},
        showStartReason:()=>screen.startLanGame(),
        sendStale(oldSelection:string){
            const r=room.getSnapshot().roomState!;
            send(r.hostPeerId,{type:"map-complete",peerId:mesh.getSelf().id,mapSelectionId:oldSelection,digest:digestA,ok:true});
        },
        releaseB(){holdB=false;const pending=heldB.splice(0);pending.forEach(m=>send(m.peerId,m.payload));return pending.length;},
        launchSummary(){return launch&&{roomId:launch.roomId,selectionId:launch.mapSelectionId,gameId:launch.gameId,
            digest:launch.gameOpts.mapDigest,mapName:launch.gameOpts.mapName,localName:launch.localPlayerName,
            ai:launch.gameOpts.aiPlayers[2],humans:launch.gameOpts.humanPlayers,credits:launch.gameOpts.credits};},
        fixtureProof:()=>({a:digestA,b:digestB,guestWrong:MapDigest.compute(wrongA),blockedReason:LAN_CUSTOM_AI_BLOCK_REASON,heldBot}),
        leave(){room.leaveRoom();mesh.leaveRoom();},
        dispose(){mesh.onSnapshotChange.unsubscribe(refresh);room.onSnapshotChange.unsubscribe(refresh);room.dispose();mesh.reset();root.unmount();},
    };
};
