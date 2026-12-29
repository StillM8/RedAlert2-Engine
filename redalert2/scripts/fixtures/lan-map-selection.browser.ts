import "../../src/setupThreeGlobal";
import { EventDispatcher } from "@/util/event";
import { MapDigest } from "@/engine/MapDigest";
import { MapFile } from "@/data/MapFile";
import { IniFile } from "@/data/IniFile";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { LanRoomSession } from "@/network/lan/LanRoomSession";
import { LanMatchSession } from "@/network/lan/LanMatchSession";
import { LanLockstepTurnManager } from "@/network/lan/LanLockstepTurnManager";
import { SlotType } from "@/network/gameopt/SlotInfo";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
import { GameModes } from "@/game/ini/GameModes";
import { GameFactory } from "@/game/GameFactory";
import { GameStatus } from "@/game/Game";
import { TerrainType } from "@/engine/type/TerrainType";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { OrderType } from "@/game/order/OrderType";
import { BoxedVar } from "@/util/BoxedVar";
import { rules,art } from "@/test/helpers/AuthoredRelayContent";
import { authoredLanFile,authoredLanOptions } from "@/test/helpers/LanMapRoom";

const pause=(ms=5)=>new Promise(r=>setTimeout(r,ms));
async function wait(test:()=>boolean,label:string,max=1000){
    for(let i=0;i<max&&!test();i++)await pause();
    if(!test())throw Error("Timeout: "+label);
}
async function connectLoopback(){
    // Deliberately no STUN/TURN configuration, public service or QR server.
    // The two local RTC transports exchange SDP/ICE in this fixture only.
    const a=new RTCPeerConnection({iceServers:[]}),b=new RTCPeerConnection({iceServers:[]});
    const x=a.createDataChannel("authored-lan",{ordered:true});
    let y:RTCDataChannel|undefined;
    b.ondatachannel=e=>{y=e.channel;};
    const pendingA:RTCIceCandidateInit[]=[],pendingB:RTCIceCandidateInit[]=[],diagnostics:string[]=[];
    a.onicecandidate=e=>{if(e.candidate){diagnostics.push("a:"+e.candidate.type);if(b.remoteDescription)void b.addIceCandidate(e.candidate);else pendingB.push(e.candidate.toJSON());}};
    b.onicecandidate=e=>{if(e.candidate){diagnostics.push("b:"+e.candidate.type);if(a.remoteDescription)void a.addIceCandidate(e.candidate);else pendingA.push(e.candidate.toJSON());}};
    await a.setLocalDescription(await a.createOffer());
    await b.setRemoteDescription(a.localDescription!);
    for(const candidate of pendingB)await b.addIceCandidate(candidate);
    await b.setLocalDescription(await b.createAnswer());
    await a.setRemoteDescription(b.localDescription!);
    for(const candidate of pendingA)await a.addIceCandidate(candidate);
    try{await wait(()=>x.readyState==="open"&&y?.readyState==="open","local data channel",4000);}
    catch(error){a.close();b.close();throw Error(String(error)+" "+JSON.stringify({a:a.iceGatheringState,b:b.iceGatheringState,diagnostics}));}
    return {channels:[x,y!],close(){x.close();y?.close();a.close();b.close();}};
}
function connectBrowserMessageChannel() {
    const pair=new MessageChannel();
    const channels=[pair.port1,pair.port2].map(port=>{
        let active=true;
        port.start();
        return {
            get readyState(){return active?"open":"closed";},
            send(data:string){port.postMessage(data);},
            set onmessage(handler:(event:MessageEvent)=>void){port.onmessage=handler;},
            close(){active=false;port.close();}
        };
    });
    return {channels,close(){channels.forEach(channel=>channel.close());}};
}
(window as any).runLanMapSelection=async(useRtc=false)=>{
    const link=useRtc?await connectLoopback():connectBrowserMessageChannel(),ids=[{id:"host",name:"Blue"},{id:"guest",name:"Amber"}];
    let connected=false;
    const cache=[new Map<string,VirtualFile>(),new Map<string,VirtualFile>()],sent:any[]=[];
    const mesh=ids.map((self,i)=>{
        const onSnapshotChange=new EventDispatcher<any,any>(),onAppMessage=new EventDispatcher<any,any>();
        const getSnapshot=()=>({isInRoom:true,roomId:"loopback-room",self,members:(connected?ids:[self]).map(m=>({...m,isSelf:m.id===self.id,status:m.id===self.id?"self":"connected"}))});
        const send=(to:string,payload:any)=>{
            if(to!==ids[1-i].id||!connected)return;
            sent.push({from:self.id,type:payload.type,mapSelectionId:payload.mapSelectionId});
            link.channels[i].send(JSON.stringify(payload));
        };
        const m={onSnapshotChange,onAppMessage,getSelf:()=>self,getSnapshot,ensureLocalRoom:getSnapshot,
            sendAppMessage:send,broadcastAppMessage:(payload:any)=>send(ids[1-i].id,payload),emit(){onSnapshotChange.dispatch(this,getSnapshot());}};
        link.channels[i].onmessage=e=>onAppMessage.dispatch(m,{from:ids[1-i],payload:JSON.parse(e.data),timestamp:Date.now()});
        return m;
    });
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
    const sessions=mesh.map((m,i)=>new LanRoomSession(m as any,modes,{load:async(name:string)=>{
        const f=cache[i].get(name);if(!f)throw Error("Missing local map "+name);return f.freshReader();
    }},"same-authored-content"));
    const [host,guest]=sessions;
    const menuNames:any[]=[];
    let clients:any[]=[];
    try {
        const a=authoredLanFile("a.map","first",true),b=authoredLanFile("b.map","second",true);
        cache[0].set(a.filename,a);cache[0].set(b.filename,b);
        host.startHosting({gameOpts:authoredLanOptions(a),slotsInfo:[{type:SlotType.Player,name:"Blue"},{type:SlotType.Open},{type:SlotType.Open},
            ...Array.from({length:5},()=>({type:SlotType.Closed}))],currentMapFile:a});
        connected=true;mesh.forEach(m=>m.emit());
        await wait(()=>host.getSnapshot().canStart,"first custom map transfer");
        const firstGuest=guest.getResolvedCustomMapFile()!;
        const guestSeat=guest.getSnapshot().roomState!.humanAssignments.find(h=>h.peerId==="guest")!;
        await guest.requestSlotConfig(guestSeat.slotIndex,{countryId:1,colorId:3,startPos:1,teamId:0});
        await wait(()=>host.getSnapshot().roomState!.gameOpts.humanPlayers[1]?.colorId===3,"guest seat");
        const r=host.getSnapshot().roomState!;
        r.gameOpts.aiPlayers[2]={difficulty:AiDifficulty.Medium,countryId:1,colorId:2,startPos:2,teamId:-1};
        r.slotsInfo[2]={type:SlotType.Ai,difficulty:AiDifficulty.Medium};
        host.applyHostPregameSnapshot({gameOpts:{...r.gameOpts,credits:4500},slotsInfo:r.slotsInfo,currentMapFile:a});
        const changed=host.getSnapshot().roomState!,next=authoredLanOptions(b);
        const selected={...changed.gameOpts,mapName:next.mapName,mapTitle:next.mapTitle,mapDigest:next.mapDigest,mapSizeBytes:next.mapSizeBytes,mapOfficial:false};
        host.applyHostPregameSnapshot({gameOpts:selected,slotsInfo:changed.slotsInfo,currentMapFile:b});
        const blockedUntilSync=!host.getSnapshot().canStart;
        await wait(()=>host.getSnapshot().canStart,"second custom map transfer");
        const guestFile=guest.getResolvedCustomMapFile()!,hostFile=host.getResolvedCustomMapFile()!;
        const launches:any[]=[];host.onLaunch.subscribe(d=>launches[0]=d);guest.onLaunch.subscribe(d=>launches[1]=d);
        host.startGame({screenType:0});
        await wait(()=>!!launches[0]&&!!launches[1],"same verified launch over RTC");
        menuNames.push(...launches.map(d=>d.localPlayerName));
        const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
        clients=launches.map((d,i)=>{
            const file=(i===0?hostFile:guestFile).freshReader(),map=MapFile.fromProfileFile(file,"none");
            const game=GameFactory.create(map,terrain as any,cfg.clone(),art.clone(),new IniFile(),new IniFile(),[],d.gameId,d.timestamp,
                structuredClone(d.gameOpts),modes,false,{},undefined,new BoxedVar(false),new BoxedVar(-1));
            const local=game.getPlayerByName(d.localPlayerName);
            game.init(local);game.start();
            const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
            const match=new LanMatchSession(mesh[i] as any,d),turn=new LanLockstepTurnManager(game,local,queue,factory,match);
            turn.init();return {game,local,match,turn,actions:new ActionsApi(game as any,factory,queue,local)};
        });
        clients.forEach(c=>c.match.reportLoadProgress(100));
        await wait(()=>clients.every(c=>c.match.areAllPlayersLoaded()),"both players loaded");
        const rows:any[]=[];
        async function step(){
            const t=clients[0].game.currentTick;
            for(let tries=0;tries<500&&clients.some(c=>c.game.currentTick===t);tries++){
                clients.forEach(c=>{if(c.game.currentTick===t)c.turn.doGameTurn(0);});
                if(clients.some(c=>c.game.currentTick===t))await pause(1);
            }
            if(clients.some(c=>c.game.currentTick!==t+1))throw Error("Stalled at "+t);
            const hashes=clients.map(c=>c.game.getHash());
            if(hashes[0]!==hashes[1])throw Error("Actual lockstep divergence at "+t+": "+hashes.join(",")+" "+JSON.stringify(clients.map(c=>c.game.debugGetState()).map(x=>({tick:x.currentTick,players:x.players}))).slice(0,3000));
            rows.push(hashes[0]);
        }
        const allyUnits=clients.map(c=>c.local.getOwnedObjects().find((o:any)=>o.name==="MECHANIC"));
        if(allyUnits.some(u=>!u))throw Error("Missing actual authored player infantry");
        const beforePositions=allyUnits.map(u=>[u.tile.rx,u.tile.ry]);
        clients[0].actions.orderUnits([allyUnits[0].id],OrderType.Move,22,22);
        clients[1].actions.orderUnits([allyUnits[1].id],OrderType.Move,27,23);
        for(let i=0;i<300;i++)await step();
        const positions=allyUnits.map(u=>[u.tile.rx,u.tile.ry]);
        const matchingPositions=clients.map(c=>allyUnits.map(u=>{const copy=c.game.getObjectById(u.id);return [copy.tile.rx,copy.tile.ry];}));
        return {transportType:useRtc?"RTCDataChannel":"MessageChannel",transport:link.channels.map(c=>c.readyState),blockedUntilSync,first:MapDigest.compute(firstGuest),expectedFirst:MapDigest.compute(a),
            guestDigest:MapDigest.compute(guestFile),expectedSecond:MapDigest.compute(b),hostDigest:MapDigest.compute(hostFile),
            selectionIds:launches.map(d=>d.mapSelectionId),gameIds:launches.map(d=>d.gameId),menuNames,
            humanOptions:launches[0].gameOpts.humanPlayers,ai:launches[0].gameOpts.aiPlayers[2],credits:launches[0].gameOpts.credits,
            beforePositions,positions,matchingPositions,receivedTypes:[...new Set(sent.map(m=>m.type))],ticks:rows.length,finalHashes:clients.map(c=>c.game.getHash()),
            result:clients.map(c=>({ended:c.game.status===GameStatus.Ended,localDefeated:c.local.defeated,opponents:c.game.getCombatants().filter((p:any)=>p.isAi).length}))};
    } finally {clients.forEach(c=>{c.turn.dispose();c.game.dispose();});sessions.forEach(s=>s.dispose());link.close();}
};
