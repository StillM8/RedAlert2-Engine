import { EventDispatcher } from "@/util/event";
import { MapDigest } from "@/engine/MapDigest";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { LanRoomSession } from "@/network/lan/LanRoomSession";
import { SlotType } from "@/network/gameopt/SlotInfo";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
import { solidOverlayPack } from "./AuthoredRelayContent";

const noop=()=>{};
export function authoredLanFile(name:string,variant:string,large=false) {
    const source=`[Basic]
Name=${name}
NewINIFormat=4
MultiplayerOnly=yes
GameMode=standard
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=26026
2=30024
[Structures]
0=Spawn1,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Spawn2,DEPOT,256,25,25,0,None,0,0,1,Guard,0,0,0,0,0
2=Spawn3,DEPOT,256,30,24,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Spawn1,MECHANIC,256,21,22,1,Guard,0,None,0,0,0,0,0
1=Spawn2,MECHANIC,256,27,24,1,Guard,0,None,0,0,0,0,0
; ${variant}`+(large?"\n;"+variant.repeat(10000):"");
    return VirtualFile.fromBytes(new TextEncoder().encode(source),name);
}
export function authoredLanOptions(file:VirtualFile,official=false):any {
    return {gameMode:1,gameSpeed:5,credits:1000,unitCount:0,shortGame:false,superWeapons:false,buildOffAlly:false,
        mcvRepacks:true,cratesAppear:false,hostTeams:false,destroyableBridges:true,multiEngineer:false,noDogEngiKills:false,
        mapName:file.filename,mapTitle:file.filename,mapDigest:MapDigest.compute(file),mapSizeBytes:file.getSize(),mapOfficial:official,maxSlots:3,
        humanPlayers:[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0}],aiPlayers:new Array(8).fill(undefined)};
}
export function createLanMapFixture(contentIdentities: [string,string] = ["same-fixture-content","same-fixture-content"]){
    const ids=[{id:"host",name:"Blue"},{id:"guest",name:"Amber"}],messages:any[]=[],sent:any[]=[];
    let connected=false,connection:"connected"|"connecting"="connected";
    const mesh=ids.map((self,i)=>{
        const onSnapshotChange=new EventDispatcher<any,any>(),onAppMessage=new EventDispatcher<any,any>();
        const getSnapshot=()=>({isInRoom:true,roomId:"loopback",self,members:(connected?ids:[self]).map(m=>({...m,isSelf:m.id===self.id,status:m.id===self.id?"self":connection}))});
        const send=(to:string,payload:any)=>{messages.push({to,from:self,payload:structuredClone(payload),timestamp:Date.now()});sent.push(messages.at(-1));};
        return {onSnapshotChange,onAppMessage,getSelf:()=>self,getSnapshot,ensureLocalRoom:getSnapshot,
            sendAppMessage:send,broadcastAppMessage:(payload:any)=>{if(connected)send(ids[1-i].id,payload);},
            emit(){onSnapshotChange.dispatch(this,getSnapshot());}};
    });
    const cache=[new Map<string,VirtualFile>(),new Map<string,VirtualFile>()];
    const persisted=[new Map<string,VirtualFile>(),new Map<string,VirtualFile>()];
    const modes={getById:(id:number)=>({id,mpDialogSettings:{mustAlly:false,alliesAllowed:true}})};
    const rooms=mesh.map((m,i)=>new LanRoomSession(m as any,modes,{load:async(name:string)=>{
        const f=cache[i].get(name)??persisted[i].get(name);
        if(!f)throw Error("Missing local map "+name);return f.freshReader();
    }}, contentIdentities[i],{containsEntry:async(name:string)=>persisted[i].has(name),writeFile:async(f:VirtualFile)=>{persisted[i].set(f.filename,f);}},
    {addFromMapFile:noop}));
    const [host,guest]=rooms;
    const initial=(f:VirtualFile,official=false)=>{cache[0].set(f.filename,f);host.startHosting({gameOpts:authoredLanOptions(f,official),
        slotsInfo:[{type:SlotType.Player,name:"Blue"},{type:SlotType.Open},{type:SlotType.Open},...Array.from({length:5},()=>({type:SlotType.Closed}))],currentMapFile:f});};
    const change=(f:VirtualFile,official=false)=>{
        const current=host.getSnapshot().roomState!;
        const selected=authoredLanOptions(f,official);
        const gameOpts={...current.gameOpts,mapName:selected.mapName,mapTitle:selected.mapTitle,mapDigest:selected.mapDigest,
            mapSizeBytes:selected.mapSizeBytes,mapOfficial:selected.mapOfficial};
        cache[0].set(f.filename,f);
        host.applyHostPregameSnapshot({gameOpts,slotsInfo:current.slotsInfo,currentMapFile:f});
    };
    const deliver=(entry:any)=>{
        const m=mesh.find(m=>m.getSelf().id===entry.to)!;m.onAppMessage.dispatch(m,{from:entry.from,payload:entry.payload,timestamp:entry.timestamp});
    };
    async function flush(hold?:(entry:any)=>boolean){
        let idle=0;
        for(let n=0;n<1000;n++){
            const i=messages.findIndex(e=>!hold?.(e));
            if(i>=0){const [entry]=messages.splice(i,1);deliver(entry);idle=0;}
            else if(++idle>=6)return;
            await Promise.resolve();
        }
        throw Error("Room message loop: "+messages.length);
    }
    const setBot=()=>{
        const s=host.getSnapshot().roomState!,aiPlayers=[...s.gameOpts.aiPlayers],slotsInfo=[...s.slotsInfo];
        aiPlayers[2]={difficulty:AiDifficulty.Normal,countryId:1,colorId:2,startPos:2,teamId:-1};
        slotsInfo[2]={type:SlotType.Ai,difficulty:AiDifficulty.Normal};
        host.applyHostPregameSnapshot({gameOpts:{...s.gameOpts,credits:4500,aiPlayers},slotsInfo,currentMapFile:host.getResolvedCustomMapFile()??cache[0].get(s.gameOpts.mapName)});
    };
    return {host,guest,mesh,cache,persisted,messages,sent,initial,change,flush,deliver,setBot,
        connect(){connected=true;connection="connected";mesh.forEach(m=>m.emit());},
        reconnectStatus(next:"connected"|"connecting"){connection=next;mesh.forEach(m=>m.emit());},dispose(){rooms.forEach(r=>r.dispose());}};
}
