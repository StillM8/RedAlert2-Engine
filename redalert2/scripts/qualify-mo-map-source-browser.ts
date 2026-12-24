import { HttpDirectory } from "../src/data/vfs/HttpDirectory";
import { RealFileSystem } from "../src/data/vfs/RealFileSystem";
import { VirtualFileSystem } from "../src/data/vfs/VirtualFileSystem";
import { IniFile } from "../src/data/IniFile";
import { MapList } from "../src/engine/MapList";
async function runMoMapProbe(url:string) {
    const manifest=await (await fetch(url+"/manifest.json")).json();
    const rfs=new RealFileSystem(); const dir=new HttpDirectory(url,manifest.files);
    rfs.addHttpDirectory(dir);
    const vfs=new VirtualFileSystem(rfs,console);
    const catalog=await vfs.openFileWithRfs("INI/MentalOmegaMaps.ini");
    if(!catalog)throw Error("Missing served catalog");
    const maps=new MapList({getAll:()=>[{mapFilter:"standard"}]} as any);
    maps.addFromIni(new IniFile(catalog));
    const results:Record<string,string>={};
    for(const [kind,key] of [["Standard","mapsmo/standard/twin arena.map"],["Special","mapsmo/special/twin arena.map"]]) {
        const map=maps.getByName(key);
        if(!map)throw Error("Missing catalog entry "+key);
        const file=await vfs.openFileWithRfs(map.fileName);
        const name=file&&new IniFile(file).getSection("Basic")?.getString("Name");
        if(name!==kind+" twin")throw Error("Wrong exact map bytes for "+key+": "+name);
        results[key]=name;
    }
    const missing=maps.getByName("mapsmo/missing/twin arena.map");
    if(!missing || await vfs.openFileWithRfs(missing.fileName))throw Error("Missing map loaded another same-leaf file");
    if(dir.has("Twin Arena.map")||dir.has("mapsmo/missing/twin arena.map"))throw Error("Ambiguous or absent path resolved");
    const direct=await dir.openFile("MapsMO\\Special\\Twin Arena.map");
    return {catalog:maps.getAll().length,results,missingRejected:true,ambiguousHttpLeafRejected:true,
        direct: new IniFile(direct).getSection("Basic")?.getString("Name")};
}
(window as any).runMoMapProbe=runMoMapProbe;
