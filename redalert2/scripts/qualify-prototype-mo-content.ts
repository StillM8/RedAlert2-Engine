// Only authorized named MO version/rule/map/catalog evidence, no soundtrack,
// native executable, unrelated files or private capture exported.
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { MixFile } from "../src/data/MixFile";
import { DataStream } from "../src/data/DataStream";
import { VirtualFile } from "../src/data/vfs/VirtualFile";
import { IniFile } from "../src/data/IniFile";
import { MapDigest } from "../src/engine/MapDigest";
import { detectContentProfile } from "../src/engine/GameProfile";
const folder=process.argv[2];if(!folder)throw Error("A private complete combined MO 3.3.6 folder is required");
const versionFile=Bun.file(resolve(folder,"version"));if(!await versionFile.exists()||versionFile.size>5*1024*1024)throw Error("Missing version-pinned MO source marker");
const version=new IniFile(await versionFile.text()).getSection("DTA")?.getString("Version");
if(version!=="3.3.6")throw Error("Source version marker is not the required MO 3.3.6");
const archives=["language.mix","multi.mix","ra2.mix","langmd.mix","multimd.mix","ra2md.mix","expandmo94.mix","expandmo95.mix","expandmo96.mix","expandmo97.mix","expandmo99.mix"];
const loose=["INI/BattleClient.ini","INI/MentalOmegaMaps.ini","MapsMO/Standard/actionreaction.map","MapsMO/Standard/burningstreets.map","MapsMO/Standard/baywar.map","MapsMO/Standard/deltacity.map"];
if(detectContentProfile([...archives,...loose])!=="mental-omega")throw Error("Authorized combined root paths do not identify MO");
const files:{name:string;sourceName:string;bytes:number;digest?:string}[]=[];let actualMap:any;
for(const sourceName of [...archives,...loose]){
    const f=Bun.file(resolve(folder,sourceName));if(!await f.exists()||!f.size)throw Error("Missing required owned MO root member "+sourceName);
    if(archives.includes(sourceName))files.push({name:sourceName,sourceName,bytes:f.size});
    else{
        if(f.size>8*1024*1024)throw Error("Oversized named MO INI/map file");
        const bytes=new Uint8Array(await f.arrayBuffer()),name=sourceName.toLowerCase(),digest=createHash("sha256").update(bytes).digest("hex");
        files.push({name,sourceName,bytes:bytes.length,digest});
        if(name==="mapsmo/standard/burningstreets.map")actualMap={mapName:name,bytes:bytes.length,crc:MapDigest.compute(VirtualFile.fromBytes(bytes,name)),digest};
    }
}
// Real owner expansion has two legacy dummy sentinel entries in its index.
// Use the normal runtime reader only for the exact bounded rulesmo member;
// do not weaken bounds or export the archive or any unrelated contents.
const ruleMix=Bun.file(resolve(folder,"expandmo99.mix"));if(ruleMix.size>32*1024*1024)throw Error("Unexpected expansion size");
const m=new MixFile(new DataStream(await ruleMix.arrayBuffer()));const ruleEntry=m.openFile("rulesmo.ini");
if(ruleEntry.getSize()>16*1024*1024)throw Error("Oversized MO rules member");const ini=new IniFile(ruleEntry.readAsString());
const r=ini.getSection("KNIGHT"),yard=ini.getSection("FACNST"),mcv=ini.getSection("FMCV");
const named={name:"KNIGHT",cost:r?.getNumber("Cost"),hp:r?.getNumber("Strength"),primary:r?.getString("Primary"),garrison:r?.getString("OccupyWeapon"),prerequisite:r?.getArray("Prerequisite")};
if(named.cost!==450||named.hp!==270||named.primary!=="KnightGun"||named.garrison!=="UCKnightGun"||named.prerequisite?.length!==1||named.prerequisite[0]!=="FABARR"||
    yard?.getNumber("Strength")!==2500||mcv?.getString("DeploysInto")!=="FACNST")throw Error("Named actual source rules did not match intended MO 3.3.6 showcase");
if(!actualMap)throw Error("Missing exact installed Burning Streets source");
console.log(JSON.stringify({version,files,map:actualMap,named,archive:"expandmo99.mix",yardHp:2500}));
