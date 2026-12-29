// Read only the deliberately selected original stock map from the private
// owner's stock multiplayer and map archives; never scan, export or decode soundtrack/media.
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { MixFile } from "../src/data/MixFile";
import { DataStream } from "../src/data/DataStream";
import { MixEntry } from "../src/data/MixEntry";
import { MapDigest } from "../src/engine/MapDigest";
const folder=process.argv[2];if(!folder)throw Error("A private owned RA2 folder is required");
const mapName="mp21s2.map",matches:{archive:string;crc:string;bytes:number;digest:string;memberOffset:number}[]=[];
for(const archive of ["multi.mix","maps01.mix","maps02.mix"]){
    const f=Bun.file(resolve(folder,archive));if(!await f.exists()||f.size>32*1024*1024)throw Error("Missing or oversized stock multiplayer/map archive: "+archive);
    const mix=new MixFile(new DataStream(await f.arrayBuffer()),{strictIndex:true});
    if(!mix.containsFile(mapName))continue;
    const raw=mix.openFile(mapName),bytes=raw.getBytes();
    if(!bytes.length||bytes.length>4*1024*1024)throw Error("Invalid requested original stock map member");
    const entry=(mix as any).index.get(MixEntry.hashFilename(mapName));
    const memberOffset=(mix as any).dataStart+entry.offset;
    if(!Number.isSafeInteger(memberOffset)||memberOffset<0||entry.length!==bytes.byteLength||memberOffset+entry.length>f.size)throw Error("Invalid requested map member bounds");
    matches.push({archive,crc:MapDigest.compute(raw),bytes:bytes.length,digest:createHash("sha256").update(bytes).digest("hex"),memberOffset});
}
if(matches.length!==1)throw Error("Expected one unique actual mp21s2.map in the owned RA2 map archives, got "+matches.length);
console.log(JSON.stringify({mapName,...matches[0]}));
