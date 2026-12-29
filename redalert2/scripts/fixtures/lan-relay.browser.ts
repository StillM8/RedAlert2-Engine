import "../../src/setupThreeGlobal";
import React from "react";
import {createRoot} from "react-dom/client";
import {MapDigest} from "@/engine/MapDigest";
import {MapFile} from "@/data/MapFile";
import {IniFile} from "@/data/IniFile";
import {VirtualFile} from "@/data/vfs/VirtualFile";
import {LanMeshSession} from "@/network/lan/LanMeshSession";
import {LanRoomSession} from "@/network/lan/LanRoomSession";
import {LanMatchSession} from "@/network/lan/LanMatchSession";
import {LanLockstepTurnManager} from "@/network/lan/LanLockstepTurnManager";
import {LanSetupScreen} from "@/gui/screen/mainMenu/lan/LanSetupScreen";
import {LanSetup} from "@/gui/screen/mainMenu/lan/component/LanSetup";
import {PregameController} from "@/gui/screen/mainMenu/lobby/PregameController";
import {ChatHistory} from "@/gui/chat/ChatHistory";
import {SlotType} from "@/network/gameopt/SlotInfo";
import {AiDifficulty} from "@/game/gameopts/GameOpts";
import {GameModes} from "@/game/ini/GameModes";
import {Rules} from "@/game/rules/Rules";
import {GameFactory} from "@/game/GameFactory";
import {GameStatus} from "@/game/Game";
import {TerrainType} from "@/engine/type/TerrainType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {OrderType} from "@/game/order/OrderType";
import {BoxedVar} from "@/util/BoxedVar";
import {rules,art} from "@/test/helpers/AuthoredRelayContent";
import {authoredLanFile,authoredLanOptions} from "@/test/helpers/LanMapRoom";

const pause=(ms=5)=>new Promise(r=>setTimeout(r,ms));
async function wait(test:()=>boolean,label:string,timeout=10000){
    const until=Date.now()+timeout;
    while(!test()&&Date.now()<until)await pause();
    if(!test())throw Error("Timeout: "+label);
}
const cfg=rules.clone().mergeWith(new IniFile(`[VAN]
Speed=6
Sight=15
Primary=FixtureBolt
CanPassiveAquire=no
CanRetaliate=no
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
MovementZone=Normal
SpeedType=Track
[FixtureBolt]
Range=12
Damage=250
ROF=10
Speed=100
Projectile=FixtureShot
Warhead=DAMAGE
[FixtureShot]
Inviso=yes
AG=yes
[Clear]
Track=100%
Wheel=100%
Foot=100%`));
const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Fixture,local.ini,standard,yes"),()=>cfg);
const a=authoredLanFile("a.map","first",true),b=authoredLanFile("b.map","second",true);
(window as any).setupRelayFixture=(asHost:boolean)=>{
    const mesh=new LanMeshSession(),name=asHost?"Blue":"Amber",localCache=new Map<string,VirtualFile>();
    mesh.updateSelfName(name);
    if(asHost){localCache.set(a.filename,a);localCache.set(b.filename,b);}
    const loader={load:async(name:string)=>{
        const f=localCache.get(name);if(!f)throw Error("Missing local map "+name);return f.freshReader();
    }};
    const room=new LanRoomSession(mesh,modes,loader,"same-authored-content");
    const chat=new ChatHistory(),prefs={getItem:()=>undefined,setItem:()=>{},removeItem:()=>{}},strings={get:(s:string)=>s};
    const entries=[a,b].map(file=>({fileName:file.filename,maxSlots:3,official:false,gameModes:[{id:1}],getFullMapTitle:()=>file.filename}));
    const pregame=new PregameController(strings,new Rules(cfg),loader,{getAll:()=>entries,getByName:n=>entries.find(e=>e.fileName===n)},modes,prefs,name);
    let launch:any,game:any,match:any,turn:any,actions:any,unit:any;
    const received=new Set<string>(),chats:any[]=[];
    mesh.onAppMessage.subscribe(entry=>received.add((entry.payload as any)?.type));
    mesh.onChat.subscribe(entry=>chats.push({from:entry.from.name,text:entry.text}));
    room.onLaunch.subscribe(d=>launch=d);
    if(asHost) room.startHosting({gameOpts:authoredLanOptions(a),slotsInfo:[{type:SlotType.Player,name},{type:SlotType.Open},{type:SlotType.Open},
        ...Array.from({length:5},()=>({type:SlotType.Closed}))],currentMapFile:a});
    // The actual screen button logic and actual React waiting-room/relay
    // modal run against the authored map/rules. No fake mesh/socket.
    const root=createRoot(document.querySelector("#app")!),sidebar=document.querySelector("#sidebar")!;
    const screen:any=Object.create(LanSetupScreen.prototype);
    const props:any={strings,meshSession:mesh,roomSession:room,chatHistory:chat,pregameController:pregame,recentSessions:[],
        onStartGame:()=>{},onLeaveRoom:()=>{},onChangeMap:()=>{},onToggleReady:()=>{},
        onHostPregameChanged:()=>room.applyHostPregameSnapshot(pregame.getSnapshot())};
    const render=()=>root.render(React.createElement(LanSetup,{...props}));
    Object.assign(screen,{meshSession:mesh,roomSession:room,pregameController:pregame,relayNonce:0,
        form:{applyOptions:(fn:any)=>{fn(props);render();}},
        controller:{setSidebarButtons:(buttons:any[])=>{
            sidebar.replaceChildren(...buttons.map(item=>{
                const button=document.createElement("button");button.textContent=item.label;button.disabled=!!item.disabled;
                button.onclick=item.onClick;return button;
            }));
        }}});
    const refresh=()=>screen.refreshSidebarButtons();
    mesh.onSnapshotChange.subscribe(refresh);room.onSnapshotChange.subscribe(refresh);
    render();refresh();
    return (window as any).relayFixture={
        snapshot(){const r=room.getSnapshot();return {canStart:r.canStart,isRoomActive:r.isRoomActive,isHost:r.isHost,mesh:mesh.getSnapshot(),map:r.roomState?.gameOpts.mapName,
            gameOpts:r.roomState?.gameOpts,transfer:r.members.map(m=>({name:m.name,status:m.mapTransfer.status})),
            digest:room.getResolvedMapFile()?MapDigest.compute(room.getResolvedMapFile()!):undefined,received:[...received],chats};},
        async chooseGuest(){await wait(()=>!!room.getSnapshot().roomState,"guest room");const slot=room.getSnapshot().roomState!.humanAssignments.find(h=>h.peerId===mesh.getSelf().id)!;
            await room.requestSlotConfig(slot.slotIndex,{countryId:1,colorId:3,startPos:1,teamId:0});},
        changeMap(){
            const r=room.getSnapshot().roomState!;
            r.gameOpts.aiPlayers[2]={difficulty:AiDifficulty.Medium,countryId:1,colorId:2,startPos:2,teamId:-1};
            r.slotsInfo[2]={type:SlotType.Ai,difficulty:AiDifficulty.Medium};
            room.applyHostPregameSnapshot({gameOpts:{...r.gameOpts,credits:4500},slotsInfo:r.slotsInfo,currentMapFile:a});
            const changed=room.getSnapshot().roomState!,next=authoredLanOptions(b);
            const selected={...changed.gameOpts,mapName:next.mapName,mapTitle:next.mapTitle,mapDigest:next.mapDigest,mapSizeBytes:next.mapSizeBytes,mapOfficial:false};
            room.applyHostPregameSnapshot({gameOpts:selected,slotsInfo:changed.slotsInfo,currentMapFile:b});
            return !room.getSnapshot().canStart;
        },
        chat:(text:string)=>mesh.sendChat(text),
        begin:()=>room.startGame({screenType:0}),
        async initialize(){
            await wait(()=>!!launch,"verified start");
            const file=room.getResolvedMapFile()!.freshReader(),map=MapFile.fromProfileFile(file,"none");
            const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
            game=GameFactory.create(map,terrain as any,cfg.clone(),art.clone(),new IniFile(),new IniFile(),[],launch.gameId,launch.timestamp,
                structuredClone(launch.gameOpts),modes,false,{},undefined,new BoxedVar(false),new BoxedVar(-1));
            const local=game.getPlayerByName(launch.localPlayerName);
            game.init(local);game.start();
            const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name,game.getLanOrderActionContext("match"));
            match=new LanMatchSession(mesh,launch);turn=new LanLockstepTurnManager(game,local,queue,factory,match);
            turn.init();actions=new ActionsApi(game,factory,queue,local);unit=local.getOwnedObjects().find((o:any)=>o.name==="MECHANIC");
            if(!unit)throw Error("Missing actual authored local infantry");
            return {roomId:launch.roomId,selectionId:launch.mapSelectionId,gameId:launch.gameId,localName:launch.localPlayerName,
                localId:unit.id,before:[unit.tile.rx,unit.tile.ry],mapDigest:MapDigest.compute(file),humanOptions:launch.gameOpts.humanPlayers,credits:launch.gameOpts.credits,ai:launch.gameOpts.aiPlayers[2]};
        },
        loaded:()=>match.reportLoadProgress(100),
        async run(){
            await wait(()=>match.areAllPlayersLoaded(),"all independently loaded");
            actions.orderUnits([unit.id],OrderType.Move,asHost?22:27,asHost?22:23);
            const hashes:number[]=[];
            while(hashes.length<300){
                const tick=game.currentTick;
                const until=Date.now()+10000;
                while(game.currentTick===tick&&Date.now()<until){turn.doGameTurn(0);if(game.currentTick===tick)await pause(1);}
                if(game.currentTick!==tick+1)throw Error("Stalled at "+tick);
                hashes.push(game.getHash());
            }
            return {hashes,positions:game.getCombatants().flatMap((p:any)=>p.getOwnedObjects()).filter((o:any)=>o.name==="MECHANIC").map((o:any)=>({id:o.id,pos:[o.tile.rx,o.tile.ry]})).sort((a:any,b:any)=>a.id-b.id),
                ended:game.status===GameStatus.Ended,received:[...received]};
        },
        leave(){room.leaveRoom();mesh.leaveRoom();},
        dispose(){turn?.dispose();game?.dispose();room.dispose();mesh.reset();root.unmount();},
    };
};
