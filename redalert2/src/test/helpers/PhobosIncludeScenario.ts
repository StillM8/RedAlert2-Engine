import type { Replay } from "@/network/gamestate/Replay";
import { MapDigest } from "@/engine/MapDigest";
import { startBranchingCampaign } from "./BranchingCampaign";
import { IniFile } from "@/data/IniFile";
import { Engine,EngineType } from "@/engine/Engine";
import { IniSourceLoader } from "@/engine/IniSourceLoader";
import { VirtualFile } from "@/data/vfs/VirtualFile";
import { VirtualFileSystem } from "@/data/vfs/VirtualFileSystem";
import { MemArchive } from "@/data/vfs/MemArchive";
import { ResourceLayer } from "@/data/vfs/ResourceLayer";
import { readPackageProfileDeclaration,resolvePackageProfile } from "@/content/PackageProfile";
import { OrderType } from "@/game/order/OrderType";

export const asFile=(name:string,contents:string)=>VirtualFile.fromBytes(new TextEncoder().encode(contents),name);
export function mountIniFiles(vfs:VirtualFileSystem,name:string,files:Record<string,string>,layer=ResourceLayer.Expansion) {
    const archive=new MemArchive();for(const [n,s] of Object.entries(files))archive.addFile(asFile(n,s));
    vfs.addArchive(archive,name,{layer});
}
/** Use the same package state, mounted loader and map materialization as a single-player launch. */
export function withIncludeSources<T>(token:string,files:Record<string,string>,action:(vfs:VirtualFileSystem,loader:IniSourceLoader)=>T):T {
    const ext=resolvePackageProfile(readPackageProfileDeclaration(new IniFile("[General]\nBaseProfile=yr\nExtensions="+token).getSection("General"))).extensions;
    const e=Engine as any, prev=Engine.getActiveEngine();
    const old=Object.fromEntries(["vfs","activeMod","iniSourceLoader","npatchEdition","phobosEdition","phobosInclude","phobosInheritance","modHash"].map(k=>[k,e[k]]));
    try{
        const vfs=new VirtualFileSystem(undefined,{info(){},warn(){},error(){}});
        mountIniFiles(vfs,"base",files);
        Engine.setActiveEngine(EngineType.YurisRevenge);Engine.setActiveMod("anonymous",ext);
        const loader=new IniSourceLoader(vfs,()=>Engine.getPhobosInheritance(),()=>Engine.getPhobosInclude());
        e.vfs=vfs;e.iniSourceLoader=loader;return action(vfs,loader);
    }finally{Engine.setActiveEngine(prev);Object.assign(e,old);}
}
const files={
    "tuning.ini":"[$Include]\n1=first.ini\n2=last.ini\n[#include]\n0=ares.ini\n[MECHANIC]\nEngineer=no\nPrimary=TemplateShot\nCanPassiveAquire=no\n[TemplateShot]\nDamage=3\nRange=7\nROF=60\nSpeed=100\nWarhead=DAMAGE\nProjectile=Quick\n[Quick]\nInviso=yes\nAG=yes",
    "first.ini":"[$Include]\n3=depth.ini\n[TemplateShot]\nDamage=31","depth.ini":"[TemplateShot]\nDamage=25",
    "last.ini":"[TemplateShot]\nDamage=19","ares.ini":"[TemplateShot]\nDamage=7",
    "map-tune.ini":"[TemplateShot]\nDamage=17",
    "standalone.map":"[$Include]\n99=not-the-selected-root.ini",
};
export function includedCombat(token:string,mapIncludes:boolean,resume?:Replay,mapDamage=17) {
    return withIncludeSources(token,{...files,"map-tune.ini":"[TemplateShot]\nDamage="+mapDamage},()=>{
        const rules=Engine.getIni("tuning.ini");
        let mapDigest:string|undefined,effectiveDigest:string|undefined;
        const run=startBranchingCampaign(resume,undefined,1,s=>{
            const root=asFile("standalone.map",s+(mapIncludes?"\n[$Include]\n5=map-tune.ini\n":""));
            mapDigest=MapDigest.compute(root);
            const prepared=Engine.prepareProfileMapInput(root,true,resume ? {
                digest:resume.gameOpts?.phobosEffectiveMapDigest,rawDigest:resume.gameOpts?.mapDigest}:undefined);
            effectiveDigest=prepared.effectiveDigest;
            return prepared.input.readAsString();
        },{edition:Engine.getPhobosEdition(),rulesOverlay:rules});
        Object.assign(run.replay.gameOpts,{mapDigest,phobosEffectiveMapDigest:effectiveDigest});
        const objs=run.game.world.getAllObjects(),target=objs.find(o=>o.name==="DEPOT")!,unit=objs.find(o=>o.name==="MECHANIC")!;
        return {...run,hp:()=>target.healthTrait.getHitPoints(),shoot:()=>run.actions.orderUnits([unit.id],OrderType.Attack,target.id),stop:()=>run.actions.orderUnits([unit.id],OrderType.Stop)};
    });
}
