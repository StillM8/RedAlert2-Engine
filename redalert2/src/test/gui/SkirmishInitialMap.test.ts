import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { MapList } from "@/engine/MapList";
import { MapDigest } from "@/engine/MapDigest";
import { GameModes } from "@/game/ini/GameModes";
import { StorageKey } from "@/LocalPrefs";
import { PregameController } from "@/gui/screen/mainMenu/lobby/PregameController";

function setup(modeIni: string, maps: [string,string,number][], saved: [string,string][] = []) {
    const modes = new GameModes(new IniFile(modeIni), () => new IniFile());
    const catalog = new MapList(modes);
    const files = new Map<string,VirtualFile>();
    for (const [name,filter,players] of maps) {
        const points=Array.from({length:players}, (_,i)=>i+"="+(3003+i)).join("\n");
        const file=VirtualFile.fromBytes(new TextEncoder().encode("[Basic]\nName="+name+"\nGameMode="+filter+"\n[Waypoints]\n"+points),name);
        files.set(name,file); catalog.addFromMapFile(file);
    }
    const reads:string[]=[]; const values = new Map(saved);
    const model=new PregameController({get:(s:string)=>s}, {mpDialogSettings:{},
        getMultiplayerCountries:()=>[],getMultiplayerColors:()=>new Map()},
        {load:async(name:string)=>{reads.push(name); return files.get(name);}},catalog,modes,
        {getItem:k=>values.get(k),setItem:(k,v)=>{values.set(k,v);},removeItem:k=>{values.delete(k);}}, "Player 1");
    return {model,reads,files};
}

const standard="1=Standard,desc,std.ini,standard,yes";
const mod="7=Hold the base,desc,hold.ini,hold,yes";
const coop="[Cooperative]\n2=Coop,desc,pair.ini,coop,no";
const battle="[Battle]\n";
const selections:[string,string,number][]=[["defend.map","Hold",4],["duel.map","STANDARD",2],["pair.map","coop",2]];

for (const [label,modeIni,maps,saved,wantMap,wantMode] of [
    ["first run preserves stock standard", battle+mod+"\n"+standard,selections,[],"duel.map",1],
    ["honors the saved map and nondefault mode", battle+mod+"\n"+standard,selections,[[StorageKey.LastMap,"defend.map"],[StorageKey.LastMode,"7"]],"defend.map",7],
    ["profile has no mode one",coop+"\n"+battle+mod,[selections[2],selections[0]],[],"defend.map",7],
    ["standard has no supported maps",battle+standard+"\n"+mod,[selections[0]],[],"defend.map",7],
    ["stale prefs and unplayable one-spawn map",battle+standard+"\n"+mod,[["solo.map","standard",1],selections[0]],[[StorageKey.LastMap,"old.map"],[StorageKey.LastMode,"9"]],"defend.map",7],
] as [string,string,[string,string,number][],[string,string][],string,number][]) {
    test("skirmish initialization: "+label,async()=>{
        const {model,reads,files}=setup(modeIni,maps,saved);
        await model.initialize();
        const opts=model.getGameOpts();
        expect([opts.mapName,opts.gameMode,opts.mapDigest,opts.mapSizeBytes]).toEqual(
            [wantMap,wantMode,MapDigest.compute(files.get(wantMap)!),files.get(wantMap)!.getSize()]);
        expect(reads).toEqual([wantMap]); expect(opts.aiPlayers[1]).toBeDefined();
    });
}

test("no selectable map is not synthesized from an unavailable or co-op mode",async()=>{
    const {model,reads}=setup(coop+"\n"+battle+standard,[["pair.map","coop",2]]);
    await expect(model.initialize()).rejects.toThrow("Unable to resolve an initial map");
    expect(model.isInitialized()).toBe(false); expect(reads).toEqual([]);
});
