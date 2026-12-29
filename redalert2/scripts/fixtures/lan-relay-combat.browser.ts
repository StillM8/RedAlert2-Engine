import "../../src/setupThreeGlobal";
import {LanMeshSession} from "@/network/lan/LanMeshSession";
import {LanRoomSession} from "@/network/lan/LanRoomSession";
import {LanMatchSession} from "@/network/lan/LanMatchSession";
import {LanLockstepTurnManager} from "@/network/lan/LanLockstepTurnManager";
import {VirtualFile} from "@/data/vfs/VirtualFile";
import {MapDigest} from "@/engine/MapDigest";
import {SlotType} from "@/network/gameopt/SlotInfo";
import {GameStatus} from "@/game/Game";
import {authoredCombatMap,authoredCombatGameOpts,authoredCombatModes,createAuthoredCombatGame,createAuthoredCombatPlayer,observeAuthoredCombat,combatProducts} from "@/test/helpers/AuthoredLanCombat";
const pause=(ms=5)=>new Promise(r=>setTimeout(r,ms));
async function wait(test:()=>boolean,label:string,timeout=15000){
    const until=Date.now()+timeout;while(!test()&&Date.now()<until)await pause();if(!test())throw Error("Timeout: "+label);
}
(window as any).initCombatRelay=(host:boolean)=>{
    const mesh=new LanMeshSession();mesh.updateSelfName(host?"Blue":"Amber");
    const map=host?authoredCombatMap():undefined;
    const room=new LanRoomSession(mesh,authoredCombatModes(),{load:async(name:string)=>{
        if(!map||map.filename!==name)throw Error("No local authored map — require actual custom-map transfer");return map.freshReader();
    }},"authored-mixed-forces-stock-v1");
    let launch:any,game:any,turn:any,match:any,player:any,observer:any,waterCells:number;
    room.onLaunch.subscribe(l=>launch=l);
    if(host){const opts=authoredCombatGameOpts(map);opts.humanPlayers=opts.humanPlayers.slice(0,1);
        room.startHosting({gameOpts:opts,slotsInfo:[{type:SlotType.Player,name:"Blue"},{type:SlotType.Open},...Array.from({length:6},()=>({type:SlotType.Closed}))],currentMapFile:map});
    }
    const types=new Set<string>();mesh.onAppMessage.subscribe(entry=>types.add((entry.payload as any)?.type));
    const renderProducts=()=>{
        if(!player)return;
        const available=player.slots();
        document.querySelector("#production")!.replaceChildren(...combatProducts.map(type=>{
            const button=document.createElement("button");button.textContent=type;button.disabled=!available.some((item:any)=>item.name===type&&!item.disabled);
            // Render only authored text buttons; the actual shipping sidebar
            // click callback admits and serializes the ordinary queue action.
            button.onclick=()=>player.buy(type);
            return button;
        }));
    };
    return (window as any).combatRelay={
        connect:(code:string)=>mesh.connectLocalRelay(code),
        state:()=>({mesh:mesh.getSnapshot(),canStart:room.getSnapshot().canStart,digest:room.getResolvedMapFile()?MapDigest.compute(room.getResolvedMapFile()!):null,
            gameOpts:room.getSnapshot().roomState?.gameOpts,received:[...types]}),
        async configureGuest(){
            await wait(()=>!!room.getSnapshot().roomState,"guest actual room");
            const seat=room.getSnapshot().roomState!.humanAssignments.find(p=>p.peerId===mesh.getSelf().id)!;
            await room.requestSlotConfig(seat.slotIndex,{countryId:1,colorId:1,startPos:1,teamId:1});
        },
        launch:()=>room.startGame({screenType:0}),
        async create(){
            await wait(()=>!!launch,"actual launch");
            const file=room.getResolvedMapFile()!;
            ({game,waterCells}=createAuthoredCombatGame(file,launch.gameOpts,launch.gameId,launch.timestamp));
            game.init(game.getPlayerByName(launch.localPlayerName));game.start();
            player=createAuthoredCombatPlayer(game,launch.localPlayerName);observer=observeAuthoredCombat(game);
            match=new LanMatchSession(mesh,launch);turn=new LanLockstepTurnManager(game,player.player,player.queue,player.factory,match);
            turn.init();
            return {roomId:launch.roomId,selection:launch.mapSelectionId,gameId:launch.gameId,digest:MapDigest.compute(file),waterCells,local:launch.localPlayerName,humanOptions:launch.gameOpts.humanPlayers};
        },
        loaded:()=>match.reportLoadProgress(100),
        async advance(count:number){
            await wait(()=>match.areAllPlayersLoaded(),"actual peers loaded");
            const hashes:number[]=[];
            for(let i=0;i<count&&game.status!==GameStatus.Ended;i++){
                const tick=game.currentTick,until=Date.now()+10000;
                while(game.currentTick===tick&&Date.now()<until){turn.doGameTurn(0);if(game.currentTick===tick)await pause(1);}
                if(game.currentTick!==tick+1)throw Error("Local combat stalled at tick "+tick);
                hashes.push(game.getHash());
            }
            renderProducts();
            return {hashes,state:observer.read()};
        },
        attack:(type:string,owner:string,target:string)=>player.attack(type,owner,target),
        move:(type:string,x:number,y:number)=>player.move(type,x,y),
        stop:(type:string)=>player.stop(type),
        dock:(type:string,target:string)=>player.dock(type,target),
        read:()=>observer.read(),
        dispose(){turn?.dispose();player?.dispose();game?.dispose();room.dispose();mesh.reset();},
    };
};
