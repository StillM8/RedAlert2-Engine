import {expect,test} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {readPackageProfileDeclaration,resolvePackageProfile} from "@/content/PackageProfile";
import {Engine,EngineType} from "@/engine/Engine";
import {GAME_PROFILES} from "@/engine/GameProfile";
import {IniSourceLoader} from "@/engine/IniSourceLoader";
import {MemArchive} from "@/data/vfs/MemArchive";
import {VirtualFile} from "@/data/vfs/VirtualFile";
import {VirtualFileSystem} from "@/data/vfs/VirtualFileSystem";
import {ResourceLayer} from "@/data/vfs/ResourceLayer";
import {Crc32} from "@/data/Crc32";
import {uint8ArrayToBinaryString} from "@/util/string";
import {resolveNpatchEdition} from "@/extensions/npatch/Edition";

test("validated edition, not DLL name or broad NP family, selects the #169 runtime and content hash",()=>{
    function extensions(text: string) {
        return resolvePackageProfile(readPackageProfileDeclaration(
            new IniFile("[General]\nBaseProfile=yr\nExtensions="+text).getSection("General"))).extensions;
    }
    for(const tag of ["npatch","npatch-se","npatch-ae","NPExt.dll","ares","phobos","npatch-extended-168",""]) {
        expect(resolveNpatchEdition(extensions(tag))).toBe("none");
    }
    const all=extensions("NPATCH-EXTENDED-169");expect(resolveNpatchEdition(all)).toBe("extended-169");
    const internals=Engine as any;
    const old={profile:internals.activeProfile, engine:Engine.getActiveEngine(), vfs:Engine.vfs,
        loader:internals.iniSourceLoader, mod:Engine.getActiveMod(), edition:internals.npatchEdition,
        hash:internals.modHash, theaters:Engine.theaterSettings.get(EngineType.YurisRevenge)};
    const originalAppend=Crc32.prototype.append;
    let writes:Uint8Array[]=[];
    Crc32.prototype.append=function(bytes:Uint8Array) {
        writes.push(bytes.slice()); originalAppend.call(this,bytes);
    };
    const compute=()=>{writes=[];return Engine.computeModHash();};
    const marker="|npatch-swimming-v1:extended-169";
    const texts=()=>writes.map(uint8ArrayToBinaryString);
    try {
        Engine.setActiveEngine(EngineType.YurisRevenge);internals.activeProfile=GAME_PROFILES.yr;
        const archive=new MemArchive(), encoder=new TextEncoder();
        for(const name of ["artmd.ini","aimd.ini","rulesmd.ini",Engine.customRulesFileName,Engine.customArtFileName,
            Engine.customMpModesFileName,Engine.shroudFileName,...Engine.mixinRulesFileNames.values()]) {
            archive.addFile(VirtualFile.fromBytes(encoder.encode(""),name));
        }
        const vfs=new VirtualFileSystem(undefined,{info(){},warn(){},error(){}});
        vfs.addArchive(archive,"base",{layer:ResourceLayer.Expansion});Engine.vfs=vfs;
        internals.iniSourceLoader=new IniSourceLoader(vfs);Engine.theaterSettings.set(EngineType.YurisRevenge,[]);
        Engine.setActiveMod("arbitrary",extensions("npatch-ae"));const baseline=compute();
        const stockWrites=texts();
        expect(stockWrites.some(s=>s.startsWith("|npatch-"))).toBe(false);
        expect(Engine.getNpatchEdition()).toBe("none");
        Engine.setActiveMod("arbitrary",all);expect(Engine.getNpatchEdition()).toBe("extended-169");
        const updated=compute();expect(updated).not.toBe(baseline);
        expect(texts().slice(-3)).toEqual(["|npatch-xp-v1:extended-169",marker,Engine.getVersion()]);
        const oldPeer=new Crc32();
        for(const bytes of writes)if(uint8ArrayToBinaryString(bytes)!==marker)originalAppend.call(oldPeer,bytes);
        expect(updated).not.toBe(oldPeer.get());
        Engine.setActiveEngine(EngineType.RedAlert2);expect(Engine.getNpatchEdition()).toBe("none");
        Engine.setActiveEngine(EngineType.YurisRevenge);Engine.setActiveMod(undefined,all);
        expect(Engine.getNpatchEdition()).toBe("none");expect(compute()).toBe(baseline);expect(texts()).toEqual(stockWrites);
    } finally {
        Crc32.prototype.append=originalAppend;
        Engine.setActiveEngine(old.engine);internals.activeProfile=old.profile;Engine.vfs=old.vfs;
        internals.iniSourceLoader=old.loader;internals.activeMod=old.mod;internals.npatchEdition=old.edition;
        internals.modHash=old.hash;
        if(old.theaters) Engine.theaterSettings.set(EngineType.YurisRevenge,old.theaters);
        else Engine.theaterSettings.delete(EngineType.YurisRevenge);
    }
});
