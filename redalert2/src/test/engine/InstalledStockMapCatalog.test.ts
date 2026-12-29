import { expect,test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { DataStream } from "@/data/DataStream";
import { MixEntry } from "@/data/MixEntry";
import { MixFile } from "@/data/MixFile";
import { MemArchive } from "@/data/vfs/MemArchive";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { VirtualFileSystem } from "@/data/vfs/VirtualFileSystem";
import { ResourceLayer } from "@/data/vfs/ResourceLayer";
import { FileNotFoundError } from "@/data/vfs/FileNotFoundError";
import { Engine, EngineType } from "@/engine/Engine";
import { GAME_PROFILES } from "@/engine/GameProfile";
import { GameResSource } from "@/engine/gameRes/GameResSource";
import { MapList } from "@/engine/MapList";
import { MapDigest } from "@/engine/MapDigest";
import { MapFileLoader } from "@/gui/screen/game/MapFileLoader";
import type { GameModeEntry,GameModes } from "@/game/ini/GameModes";
const enc=(s:string)=>new TextEncoder().encode(s);
const vf=(name:string,s:string)=>VirtualFile.fromBytes(enc(s),name);
const map=(name:string)=>`[Basic]\nName=${name}\nGameMode=Standard\nMultiplayerOnly=yes\n[Waypoints]\n0=1010\n1=2020\n`;
const pkt=(rows:Array<[string,string]>)=>`[MultiMaps]\n${rows.map((_,i)=>`${i}=Entry${i}`).join("\n")}\n`+
    rows.map(([file,title],i)=>`[Entry${i}]\nFile=${file}\nDescription=${title}\nMaxPlayers=2\nGameModes=Standard\n`).join("");
const configured=pkt([["Shared.Map","Configured Shared"],["remote_only.map","Configured Remote"],["curated.map","Configured Local"],
    ["Maps/Missing/Arena.map","Missing exact directory"],["Maps/Wrapped/Exact.map","Local wrapped catalog"]]);
const stock=pkt([["shared.map","Owner Shared"],["installed_only.map","Owner Installed"],["absent_owner.map","Owner Absent"],
    ["stock_override.map","Owner Stock Override"]]);
function mix(rows:Array<[string,string]>){
    const entries=rows.map(([name,s])=>[name,enc(s)] as const),header=6+entries.length*MixEntry.size;
    const b=new Uint8Array(header+entries.reduce((n,[,bytes])=>n+bytes.length,0)),v=new DataView(b.buffer);
    v.setUint16(0,entries.length,true);v.setUint32(2,b.length-header,true);
    let offset=0;
    entries.forEach(([name,bytes],i)=>{
        const pos=6+i*MixEntry.size;
        v.setUint32(pos,MixEntry.hashFilename(name),true);v.setUint32(pos+4,offset,true);v.setUint32(pos+8,bytes.length,true);
        b.set(bytes,header+offset);offset+=bytes.length;
    });
    return new MixFile(new DataStream(b));
}
const logger={info(){},warn(){},error(){}};
async function discover(profile:"ra2"|"yr",source:GameResSource,activeMod?:string){
    const keys=["activeEngine","activeProfile","activeMod","gameResSource","phobosEdition","phobosInclude","phobosInheritance","npatchEdition",
        "mapList","mapListGameModes","mapListLoadPromise","mapListLoadScheduled","loadedMapListFiles","vfs","rfs"] as const;
    const engine=Engine as any,previous=Object.fromEntries(keys.map(k=>[k,engine[k]]));
    const filename=profile==="ra2"?"missions.pkt":"missionsmd.pkt";
    const files=new Map([
        ["Maps/Custom.map",vf("Maps/Custom.map",map("User Map"))],
        ["stock_override.map",vf("stock_override.map",map("User Loose Override"))],
        ["Maps/Other/Arena.map",vf("Maps/Other/Arena.map",map("Different Arena"))],
        ["Release/Maps/Wrapped/Exact.map",vf("Release/Maps/Wrapped/Exact.map",map("Wrapped Exact"))],
    ]);
    const opened:string[]=[],rfs={
        async *getEntriesRecursive(){yield* files.keys();},
        async openFile(path:string){opened.push(path);const file=files.get(path);if(!file)throw new FileNotFoundError(path);return file.freshReader();}
    } as any;
    const vfs=new VirtualFileSystem(rfs,logger);
    const bundled=new MemArchive();bundled.addFile(vf(filename,configured));
    const base=mix([[filename,stock]]);
    // Actual hash-only archives for owner maps: unlike a MemArchive the map
    // filenames cannot be enumerated from the MIX, only looked up by identity.
    const maps=mix([["shared.map",map("Exact Shared Raw")],["curated.map",map("Exact Configured Raw")],["installed_only.map",map("Exact Owner Raw")],
        ["stock_override.map",map("Stock Archive Raw")]]);
    const mountedOpened:string[]=[],open=maps.openFile.bind(maps);
    maps.openFile=(name:string)=>{mountedOpened.push(name);return open(name);};
    vfs.addArchive(base,profile==="ra2"?"local.mix":"localmd.mix",{source:"game",layer:profile==="ra2"?ResourceLayer.BaseGame:ResourceLayer.Expansion});
    vfs.addArchive(bundled,"engine-resources",{source:"engine",layer:ResourceLayer.ExtensionRuntime});
    let deferredMounts=0;
    vfs.loadDeferredExtraMixFiles=async()=>{};
    vfs.loadDeferredMapArchives=async()=>{deferredMounts++;vfs.addArchive(maps,"authored-maps.mix",{source:"game",layer:ResourceLayer.BaseGame});};
    const mode={id:1,mapFilter:"standard",aiAllowed:true} as GameModeEntry,modes={getAll:()=>[mode]} as GameModes;
    const list=new MapList(modes).addFromIni(new IniFile(configured)),originalDuplicate=list.getByName("shared.map");
    try{
        // Use the already configured winning list just as the menu does before
        // the asynchronous map archives are mounted.
        Object.assign(engine,{activeEngine:profile==="ra2"?EngineType.RedAlert2:EngineType.YurisRevenge,
            activeProfile:GAME_PROFILES[profile],activeMod,gameResSource:source,phobosEdition:"none",phobosInclude:false,
            phobosInheritance:false,npatchEdition:"none",vfs,rfs,mapList:list,mapListGameModes:modes,mapListLoadPromise:undefined,
            mapListLoadScheduled:false,loadedMapListFiles:new Set([filename])});
        const result=await Engine.loadMapList();
        const names=result.getAll().map(m=>m.fileName.toLowerCase());
        const duplicate=result.getByName("shared.map"),owner=result.getByName("installed_only.map"),custom=result.getByName("Maps/Custom.map"),
            wrapped=result.getByName("Maps/Wrapped/Exact.map"),stockOverride=result.getByName("stock_override.map");
        const beforeReads=mountedOpened.slice(),beforeLoose=opened.slice(),discoveryMounts=deferredMounts;
        const loader=new MapFileLoader({loadBinary(){throw Error("No network permitted for installed map fixture");}},vfs);
        const shared=await loader.load("SHARED.MAP");
        const identity=MapDigest.compute(shared);
        const exactWrapped=await loader.load("Maps/Wrapped/Exact.map");
        const missingNested=await vfs.openFileWithRfs("Maps/Missing/Arena.map");
        return {names,listIdentity:result===list,duplicateIdentity:duplicate===originalDuplicate,duplicate,owner,custom,wrapped,stockOverride,discoveryMounts,beforeReads,beforeLoose,
            shared:identity,expectedShared:MapDigest.compute(vf("shared.map",map("Exact Shared Raw"))),wrappedRaw:exactWrapped.readAsString(),missingNested};
    }finally{Object.assign(engine,previous);}
}
for(const [profile,source] of [["ra2",GameResSource.Local],["yr",GameResSource.Archive]] as const){
    test(`installed stock ${profile}: restore owner official maps, retain configured exact metadata, omit unavailable entries without opening bodies`,async()=>{
        const r=await discover(profile,source);
        expect(r.discoveryMounts).toBe(1); // availability is checked after initial mount
        expect(r.listIdentity).toBe(true);expect(r.duplicateIdentity).toBe(true);
        expect(r.duplicate).toMatchObject({fileName:"Shared.Map",uiName:"NOSTR:Configured Shared",official:true,maxSlots:2});
        expect(r.owner).toMatchObject({fileName:"installed_only.map",uiName:"NOSTR:Owner Installed",official:true,maxSlots:2});
        expect(r.names).toContain("curated.map");expect(r.names).not.toContain("remote_only.map");expect(r.names).not.toContain("absent_owner.map");
        expect(r.names).not.toContain("maps/missing/arena.map");
        expect(r.custom).toMatchObject({uiName:"NOSTR:User Map",official:false});
        expect(r.stockOverride).toMatchObject({uiName:"NOSTR:User Loose Override",official:false});
        expect(r.wrapped).toMatchObject({uiName:"NOSTR:Local wrapped catalog",official:true});
        expect(r.beforeReads).toEqual([]); // presence checks must not open mounted map bytes
        expect(r.beforeLoose).not.toContain("remote_only.map");expect(r.beforeLoose).not.toContain("Maps/Missing/Arena.map");
        expect(r.shared).toBe(r.expectedShared);expect(r.wrappedRaw).toBe(map("Wrapped Exact"));
        expect(r.missingNested).toBeUndefined();
    });
}
test("CDN catalog intentionally preserves missing configured entries and does not add local stock fallback",async()=>{
    const r=await discover("ra2",GameResSource.Cdn);
    expect(r.names).toContain("remote_only.map");expect(r.names).not.toContain("installed_only.map");expect(r.duplicateIdentity).toBe(true);
    expect(r.custom).toMatchObject({uiName:"NOSTR:User Map"});
});
test("active generic mod keeps its existing configured catalog even using stock base profile and local import",async()=>{
    const r=await discover("ra2",GameResSource.Local,"authored-generic-mod");
    expect(r.names).toContain("remote_only.map");expect(r.names).not.toContain("installed_only.map");expect(r.duplicateIdentity).toBe(true);
    expect(r.custom).toMatchObject({uiName:"NOSTR:User Map"});
});

test("installed stock suppresses absent bundled and absent exact nested map entries, not same-leaf user content",async()=>{
    const r=await discover("ra2",GameResSource.Local);
    expect(r.names.filter(n=>n==="remote_only.map"||n==="maps/missing/arena.map")).toEqual([]);
    expect(r.names).toContain("maps/other/arena.map");
    expect(r.names).toContain("maps/wrapped/exact.map");
    expect(r.beforeReads).toEqual([]);
    expect(r.beforeLoose).not.toContain("remote_only.map");
});
