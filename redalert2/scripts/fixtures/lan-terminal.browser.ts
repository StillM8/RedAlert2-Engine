/** Authored two-peer terminal lifecycle fixture, no retail data or full UI.
 * Uses actual LanMeshSession, WebSocket relay, Game/turn manager, recorder
 * and production GameScreen.onGameEnd handler with shell presentation seams. */
import "../../src/setupThreeGlobal";
import {LanMeshSession} from "@/network/lan/LanMeshSession";
import {LanRoomSession} from "@/network/lan/LanRoomSession";
import {LanMatchSession} from "@/network/lan/LanMatchSession";
import {LanLockstepTurnManager} from "@/network/lan/LanLockstepTurnManager";
import {GameScreen} from "@/gui/screen/game/GameScreen";
import {MainMenuScreenType} from "@/gui/screen/ScreenType";
import {SlotType} from "@/network/gameopt/SlotInfo";
import {GameStatus} from "@/game/Game";
import {ActionType} from "@/game/action/ActionType";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {authoredCombatMap,authoredCombatGameOpts,authoredCombatModes,createAuthoredCombatGame,createAuthoredCombatPlayer} from "@/test/helpers/AuthoredLanCombat";
const pause=(ms=5)=>new Promise(r=>setTimeout(r,ms));
async function wait(test:()=>boolean,label:string,timeout=10000){
    const until=Date.now()+timeout;while(!test()&&Date.now()<until)await pause();
    if(!test())throw Error("Timeout: "+label);
}
(window as any).initTerminalRelay=(host:boolean)=>{
    const mesh=new LanMeshSession();mesh.updateSelfName(host?"Blue":"Amber");
    const map=host?authoredCombatMap():undefined;
    const room=new LanRoomSession(mesh,authoredCombatModes(),{load:async(name:string)=>{
        if(!map||map.filename!==name)throw Error("Require actual authored LAN map transfer");return map.freshReader();
    }},"authored-terminal-lifecycle-v1");
    let launch:any,game:any,turn:LanLockstepTurnManager,match:LanMatchSession,player:any,replay:Replay,screen:any,route:any;
    const received=new Set<string>(),notices:string[]=[];
    const dispose=()=>{turn?.dispose();player?.dispose();game?.dispose();room.dispose();mesh.reset();};
    room.onLaunch.subscribe(l=>launch=l);
    mesh.onAppMessage.subscribe(e=>received.add((e.payload as any)?.type));
    if(host){const opts=authoredCombatGameOpts(map);opts.humanPlayers=opts.humanPlayers.slice(0,1);
        room.startHosting({gameOpts:opts,slotsInfo:[{type:SlotType.Player,name:"Blue"},{type:SlotType.Open},...Array.from({length:6},()=>({type:SlotType.Closed}))],currentMapFile:map});}
    const state=()=>({tick:game?.currentTick,status:game?.status,hash:game?.getHash(),local:player?.player.name,
        house:game?.getNonNeutralPlayers().map((p:any)=>({id:game.getPlayerNumber(p),defeated:p.defeated,resigned:p.resigned,observer:p.isObserver,
            live:p.getOwnedObjects(true).filter((o:any)=>o.isSpawned&&!o.isDestroyed&&!o.isDisposed).map((o:any)=>[o.id,o.name]).sort((a:any,b:any)=>a[0]-b[0])})),
        mesh:mesh.getSnapshot(),match:match?.getSnapshot(),received:[...received],route,notices,
        replay:replay?{end:replay.endTick,actions:replay.actionRecords.map(a=>({tick:a.tick,playerId:a.playerId,actionType:a.actionType,data:[...a.data]})),checkpoints:replay.hashCheckpoints}:undefined});
    return (window as any).terminalRelay={
        connect:(code:string)=>mesh.connectLocalRelay(code),
        lobby:()=>({canStart:room.getSnapshot().canStart,gameOpts:room.getSnapshot().roomState?.gameOpts}),
        async configureGuest(){
            await wait(()=>!!room.getSnapshot().roomState,"guest room");const seat=room.getSnapshot().roomState!.humanAssignments.find(p=>p.peerId===mesh.getSelf().id)!;
            await room.requestSlotConfig(seat.slotIndex,{countryId:1,colorId:1,startPos:1,teamId:1});
        },
        launch:()=>room.startGame({screenType:0}),
        async create(){
            await wait(()=>!!launch,"actual launch");
            ({game}=createAuthoredCombatGame(room.getResolvedMapFile()!,launch.gameOpts,launch.gameId,launch.timestamp));
            game.init(game.getPlayerByName(launch.localPlayerName));game.start();player=createAuthoredCombatPlayer(game,launch.localPlayerName);
            replay=new Replay();replay.gameOpts=launch.gameOpts;replay.gameId=launch.gameId;
            replay.gameTimestamp=Math.floor(launch.timestamp/1000);replay.modHash=launch.contentIdentity;
            match=new LanMatchSession(mesh,launch);
            const recorder=new ReplayRecorder(game,replay);
            turn=new LanLockstepTurnManager(game,player.player,player.queue,player.factory,match,undefined,undefined,recorder);turn.init();
            // Call the actual production terminal handler on a headless screen
            // adapter. No score HTML or native art/audio is claimed here.
            screen=Object.create(GameScreen.prototype);
            Object.assign(screen,{game,isSinglePlayer:false,isLanGame:true,lanMatchSession:match,gameTurnMgr:turn,replay,replayRecorderInstance:recorder,gameAnimationLoop:{stop(){}},
                saveReplay:()=>{},toastApi:{push:(s:string)=>notices.push(s)},
                controller:{goToScreen:(_type:any,params:any)=>{route={score:params.route.screenType===MainMenuScreenType.Score,local:params.route.params?.localPlayer?.name,defeated:params.route.params?.localPlayer?.defeated};}}});
            game.onEnd.subscribe(()=>screen.onGameEnd(game,player.player,undefined,replay));
            return {gameId:launch.gameId,local:launch.localPlayerName};
        },
        loaded:()=>match.reportLoadProgress(100),
        // Identical action queue path used by the actual GameMenu Observe
        // callback; the owned-stock gate separately proves the real menu.
        observe:()=>player.queue.push(player.factory.create(ActionType.ObserveGame)),
        attempt:()=>turn.doGameTurn(0),
        state,dispose,
        async advance(count:number){
            await wait(()=>match.areAllPlayersLoaded(),"all peers loaded");
            for(let i=0;i<count&&game.status!==GameStatus.Ended;i++){
                const t=game.currentTick,until=Date.now()+10000;
                while(game.currentTick===t&&Date.now()<until){turn.doGameTurn(0);if(game.currentTick===t)await pause(1);}
                if(game.currentTick!==t+1)throw Error("Stalled authored turn "+t);
            }
            return state();
        }
    };
};
