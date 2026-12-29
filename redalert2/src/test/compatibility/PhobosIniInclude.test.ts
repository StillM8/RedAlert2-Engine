import {expect,test} from "bun:test";
import {Engine} from "@/engine/Engine";
import {PhobosIncludeError} from "@/engine/IniSourceLoader";
import {ResourceLayer} from "@/data/vfs/ResourceLayer";
import {asFile,mountIniFiles,withIncludeSources,includedCombat} from "@/test/helpers/PhobosIncludeScenario";
const enabled="phobos-0.4.0.2,phobos-include";
test("nested includes retain source order and numeric keys; each file is resolved only once",()=>{
    const files={"root.ini":"[$Include]\n2=a.ini\n1=last.ini\n9=A.INI\n[#include]\n0=wrong.ini\n[VehicleTypes]\n10=First",
        "a.ini":"[$Include]\n8=b.ini\n[VehicleTypes]\n10=Second","b.ini":"[$Include]\n5=root.ini\n[VehicleTypes]\n10=Third","last.ini":"[VehicleTypes]\n10=Final",
        "wrong.ini":"[VehicleTypes]\n11=Wrong"};
    withIncludeSources(enabled,files,(_v,l)=>{
        const r=l.loadEffectiveIni("root.ini")!;
        expect(r.graph.nodes.map(x=>x.file)).toEqual(["root.ini","a.ini","b.ini","last.ini"]);
        expect([...r.ini.getSection("VehicleTypes")!.entries]).toEqual([["10","Final"]]);
        expect(r.explain("vehicletypes","10")!.shadowed.map(x=>x.value)).toEqual(["First","Second","Third"]);
        expect(r.graph.diagnostics.map(x=>x.code)).toEqual(["PHOBOS_INCLUDE_CYCLE","PHOBOS_INCLUDE_DUPLICATE"]);
    });
});
test("missing, unsafe, and colliding indices fail closed instead of playing a partial ruleset",()=>{
    for(const [include,extra,wanted] of [["gone.ini","","PHOBOS_INCLUDE_MISSING"],["../outside","","PHOBOS_INCLUDE_UNSAFE"],
        ["https://not-local.invalid/a","","PHOBOS_INCLUDE_UNSAFE"],["a.ini","[$Include]\n1=b.ini","PHOBOS_INCLUDE_INDEX"]] as const) {
        withIncludeSources(enabled,{"root.ini":"[$Include]\n1="+include,"a.ini":extra},(_v,l)=>{
            expect(()=>l.loadEffectiveIni("root.ini")).toThrow(wanted);
        });
    }
});
test("an imported map root is never substituted by name; saved dependency state and online gates fail closed",()=>{
    withIncludeSources(enabled,{"standalone.map":"[Basic]\nName=Wrong","extra.ini":"[Basic]\nName=later"},(vfs,loader)=>{
        const root=asFile("standalone.map","[$Include]\n1=extra.ini\n[Root]\nSource=chosen");
        const original=[...root.getBytes()];const res=Engine.prepareProfileMapInput(root,true);
        expect(res.input.readAsString()).toContain("Source=chosen");expect(res.input.readAsString()).toContain("Name=later");
        expect(()=>Engine.prepareProfileMapInput(root,true,{digest:res.effectiveDigest,rawDigest:"changed"})).toThrow("Selected map");
        expect([...root.getBytes()]).toEqual(original);expect(res.effectiveDigest).toBeDefined();
        const another=asFile("standalone.map","[$Include]\n1=extra.ini\n[Root]\nSource=second");
        expect(Engine.materializeProfileMap(another,true).readAsString()).toContain("Source=second");
        expect(()=>Engine.prepareProfileMapInput(root,false)).toThrow("PHOBOS_INCLUDE_NETWORK");
        expect(()=>Engine.prepareProfileMapInput(root,true,{})).toThrow("differs");
        expect(Engine.prepareProfileMapInput(root,true,{digest:res.effectiveDigest}).effectiveDigest).toBe(res.effectiveDigest);
        mountIniFiles(vfs,"patch",{"extra.ini":"[Basic]\nName=Changed"},ResourceLayer.ModPatch);
        expect(()=>Engine.prepareProfileMapInput(root,true,{digest:res.effectiveDigest})).toThrow("differs");
        expect(loader.loadEffectiveIni("extra.ini")!.ini.getSection("Basic")!.getString("Name")).toBe("Changed");
        vfs.removeArchive("patch");expect(Engine.prepareProfileMapInput(root,true,{digest:res.effectiveDigest}).effectiveDigest).toBe(res.effectiveDigest);
        expect(Engine.materializeProfileMap(asFile("x.map","[Basic]\nName=Plain"),false).readAsString()).toContain("Plain");
    });
});
test("ordinary attack observes later rule include and still-later selected map override; Ares and unversioned modes remain distinct",()=>{
    for(const [token,map,wanted]of [[enabled,false,19],[enabled,true,17],["phobos-0.4.0.2",true,7],["phobos,phobos-include",true,7]] as const) {
        const g=includedCombat(token,map);try{const before=g.hp();g.shoot();for(let i=0;i<50&&g.hp()===before;i++)g.step();expect(before-g.hp()).toBe(wanted);}
        finally{g.dispose();}
    }
},25000);

test("case-neutral provenance tracks write chronology, and malformed or over-deep include graphs fail atomically",()=>{
    const entries:Record<string,string>={"parent.ini":"[Unit]\nDamage=7\n[$Include]\n1=mid.ini\n2=end.ini","mid.ini":"[uNiT]\ndamage=17","end.ini":"[Unit]\nDamage=23",
        "bad.ini":"[$Include]\n1[]=mid.ini\n1[]=end.ini"};
    for(let i=0;i<130;i++) entries["d"+i+".ini"]=i<129?"[$Include]\n"+i+"=d"+(i+1)+".ini":"[X]\nV=1";
    withIncludeSources(enabled,entries,(_v,l)=>{
        const provenance=l.explain("parent.ini","UNIT","DAMAGE")!;
        expect(provenance.shadowed.map(x=>x.value)).toEqual(["7","17"]);expect(provenance.winner?.value).toBe("23");
        expect(()=>l.loadEffectiveIni("bad.ini")).toThrow("PHOBOS_INCLUDE_INDEX");expect(()=>l.loadEffectiveIni("d0.ini")).toThrow("PHOBOS_INCLUDE_LIMIT");
        expect(()=>Engine.materializeProfileMap(asFile("map.map",entries["bad.ini"]),true)).toThrow("PHOBOS_INCLUDE_INDEX");
    });
});

test("shell only retries a missing dependency after mounting deferred sources; a still-incomplete package cannot boot",async()=>{
    const load=Engine.loadRules, prepare=Engine.prepareMatchContent, enabled=Engine.getPhobosInclude;
    try {
        Engine.getPhobosInclude=()=>true;
        let loads=0,mounts=0;
        Engine.loadRules=()=>{loads++;if(!mounts) throw new PhobosIncludeError("PHOBOS_INCLUDE_MISSING","deferred.ini");};
        Engine.prepareMatchContent=async()=>{mounts++;Engine.loadRules();};
        await Engine.prepareShellRules();expect([loads,mounts]).toEqual([2,1]);
        await Engine.prepareShellRules();expect([loads,mounts]).toEqual([3,1]);
        Engine.loadRules=()=>{throw new PhobosIncludeError("PHOBOS_INCLUDE_MISSING","absent.ini");};
        await expect(Engine.prepareShellRules()).rejects.toThrow("absent.ini");expect(mounts).toBe(2);
        Engine.loadRules=()=>{throw new PhobosIncludeError("PHOBOS_INCLUDE_INDEX","reused index");};
        await expect(Engine.prepareShellRules()).rejects.toThrow("reused index");expect(mounts).toBe(2);
        Engine.getPhobosInclude=()=>false;Engine.loadRules=()=>{throw new PhobosIncludeError("PHOBOS_INCLUDE_MISSING","absent.ini");};
        await expect(Engine.prepareShellRules()).rejects.toThrow("absent.ini");expect(mounts).toBe(2);
    }finally{Engine.loadRules=load;Engine.prepareMatchContent=prepare;Engine.getPhobosInclude=enabled;}
});

test("independent include and inheritance switches compose in the chosen sound index without opening any audio",()=>{
    const files={"soundmd.ini":"[$Include]\n0=params.ini\n[SilentDescriptor]\n$Inherits=Template","params.ini":"[Template]\nVolume=37"};
    withIncludeSources(enabled+",phobos-inheritance",files,(_v,loader)=>{
        const ini=Engine.getSoundIni();
        expect(ini.getSection("SilentDescriptor")!.getNumber("Volume")).toBe(37);
        expect(loader.explain("soundmd.ini","SilentDescriptor","Volume")?.winner?.file).toBe("params.ini");
    });
    withIncludeSources(enabled,files,()=>expect(Engine.getSoundIni().getSection("SilentDescriptor")!.getNumber("Volume")).toBe(0));
});
