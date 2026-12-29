import { expect, test } from "bun:test";
import { MemArchive } from "@/data/vfs/MemArchive";
import { RealFileSystem } from "@/data/vfs/RealFileSystem";
import { VirtualFileSystem } from "@/data/vfs/VirtualFileSystem";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { FileNotFoundError } from "@/data/vfs/FileNotFoundError";
import { HttpDirectory } from "@/data/vfs/HttpDirectory";
import { EngineType } from "@/engine/EngineType";
import { GAME_PROFILES } from "@/engine/GameProfile";
import { ResourceLayer } from "@/data/vfs/ResourceLayer";
import { MixEntry } from "@/data/MixEntry";

function mix(members:Record<string,number>){
    const rows=Object.entries(members),b=new Uint8Array(6+13*rows.length),v=new DataView(b.buffer);
    v.setUint16(0,rows.length,true);v.setUint32(2,rows.length,true);
    rows.forEach(([name,value],i)=>{
        const at=6+12*i;v.setUint32(at,MixEntry.hashFilename(name),true);v.setUint32(at+4,i,true);v.setUint32(at+8,1,true);
        b[6+12*rows.length+i]=value;
    });return b;
}
function local(files:Record<string,Uint8Array>){
    return {getEntries:()=>Object.keys(files),async *getEntriesRecursive(){yield*Object.keys(files)},
        async openFile(name:string){if(!files[name])throw new FileNotFoundError(name);return VirtualFile.fromBytes(files[name],name);}} as any;
}
// Pure in-memory transport; the production HttpDirectory enumeration and
// RealFileSystem mount/lookup algorithms remain in use.
class FixtureHttp extends HttpDirectory {
    constructor(private files:Record<string,Uint8Array>){super("http://fixture.invalid",Object.keys(files));}
    override async openFile(name:string){
        if(!this.files[name])return super.openFile(name); // absent manifest entry fails before fetch
        return VirtualFile.fromBytes(this.files[name],name);
    }
}
const archive="expandmd95.mix";
function fixture(includeLocal=true){
    const rfs=new RealFileSystem();
    rfs.addHttpDirectory(new FixtureHttp({[archive]:mix({"older.shp":1,"plate.shp":10}),"served/icon.shp":Uint8Array.of(10)}));
    rfs.addHttpDirectory(new FixtureHttp({[archive]:mix({"baseonly.shp":2,"plate.shp":20}),"new/icon.shp":Uint8Array.of(20)}));
    rfs.addDirectory(local({})); // normal local OPFS root
    if(includeLocal)rfs.addDirectory(local({[archive]:mix({"plate.shp":30}),"mod/icon.shp":Uint8Array.of(30)}));
    return new VirtualFileSystem(rfs,{info(){},warn(){},error(){}});
}
test("local patch beats both served copies; both stock-only MIX members remain available",async()=>{
    const vfs=fixture();
    await vfs.loadExtraMixFiles(EngineType.YurisRevenge,GAME_PROFILES.yr);
    expect(vfs.openFile("plate.shp").getBytes()[0]).toBe(30);
    expect(vfs.openFile("baseonly.shp").getBytes()[0]).toBe(2);
    expect(vfs.openFile("older.shp").getBytes()[0]).toBe(1);
    expect(vfs.explain("plate.shp").winner?.layer).toBe(ResourceLayer.ModPatch);
});
test("a served numbered archive is a fallback layer, never an active mod patch",async()=>{
    const vfs=fixture(false);
    await vfs.loadExtraMixFiles(EngineType.YurisRevenge,GAME_PROFILES.yr);
    expect(vfs.openFile("plate.shp").getBytes()[0]).toBe(20);
    expect(vfs.explain("plate.shp").winner?.layer).toBe(ResourceLayer.ModCore);
});
test("loose leaf aliases use the same local-over-served precedence as archive members",async()=>{
    const vfs=fixture();await vfs.loadStandaloneFiles();
    expect(vfs.openFile("icon.shp").getBytes()[0]).toBe(30);
    expect(vfs.openFile("served/icon.shp").getBytes()[0]).toBe(10);
});

test("first paint and later deferred preparation resolve the intended image owner",async()=>{
    const vfs=fixture(),bootstrap=new MemArchive(),profile=GAME_PROFILES["mental-omega"];
    for(const name of Object.values(profile.fileNameOverrides!)){
        bootstrap.addFile(VirtualFile.fromBytes(new TextEncoder().encode("[General]"),name));
    }
    bootstrap.addFile(VirtualFile.fromBytes(Uint8Array.of(5),"plate.shp"));
    vfs.addArchive(bootstrap,"bootstrap.mix",{layer:ResourceLayer.BaseGame});
    await vfs.loadExtraMixFiles(profile.engine,profile,{deferAfterProfileFiles:true});
    expect(vfs.hasArchive(archive)).toBe(false);
    expect(vfs.openFile("plate.shp").getBytes()[0]).toBe(5);
    await vfs.loadDeferredExtraMixFiles(profile.engine,profile);
    expect(vfs.openFile("plate.shp").getBytes()[0]).toBe(30);
    expect(vfs.openFile("baseonly.shp").getBytes()[0]).toBe(2);
});
