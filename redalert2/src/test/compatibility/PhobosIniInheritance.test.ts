import {expect,test} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {IniSourceLoader} from "@/engine/IniSourceLoader";
import {VirtualFile} from "@/data/vfs/VirtualFile";
import {VirtualFileSystem} from "@/data/vfs/VirtualFileSystem";
import {MemArchive} from "@/data/vfs/MemArchive";
import {ResourceLayer} from "@/data/vfs/ResourceLayer";
import {inheritanceCombat} from "@/test/helpers/PhobosInheritanceScenario";

test("lookups use local nonempty values then depth-first parents; raw iteration, cloning and overriding remain independent",()=>{
    const ini=new IniFile("[Root]\nValue=5\n[Left]\n$Inherits=Root\n[Right]\nValue=8\n[Child]\n$Inherits=Left, Right\nValue=\nCost=0");
    const raw=ini.toString();ini.setPhobosInheritance(true);
    const child=ini.getSection("Child")!;
    expect(child.getNumber("vAluE")).toBe(5);expect(child.getString("Cost","fallback")).toBe("0");expect(child.has("Value")).toBe(true);
    expect([...child.entries]).toContainEqual(["Value",""]);expect(ini.toString()).toBe(raw);
    const other=ini.clone();other.mergeWith(new IniFile("[Root]\nValue=15\n[New]\n$Inherits=Child"));
    expect(other.getSection("nEw")!.getNumber("Value")).toBe(15);expect(child.getNumber("Value")).toBe(5);
    child.set("VALUE","11");expect(child.getNumber("Value")).toBe(11);
    child.delete("value");expect(child.getNumber("Value")).toBe(5);
    ini.setPhobosInheritance(false);expect(child.has("Value")).toBe(false);expect(child.getNumber("Value",3)).toBe(3);
});
test("cycles, diamonds and absent parents are bounded; a later valid parent still wins",()=>{
    const ini=new IniFile("[A]\n$Inherits=B,B,missing,Finish\n[B]\n$Inherits=A,B\n[Finish]\nHealth=29").setPhobosInheritance(true);
    expect(ini.getSection("A")!.getNumber("Health")).toBe(29);
    expect(ini.getSection("A")!.getNumber("Absent",5)).toBe(5);
    expect(ini.getSection("B")!.getString("$Inherits")).toBe("A,B");
    const chain=Array.from({length:1200},(_,i)=>"[s"+i+"]\n"+(i<1199?"$Inherits=s"+(i+1):"k=ok"));
    const deep=new IniFile(chain.join("\n")).setPhobosInheritance(true);
    expect(deep.getSection("s0")!.getString("k")).toBe("ok");
});
test("effective VFS settings are edition-local and explain the winning parent source across mounts",()=>{
    let flag=false;
    const vfs=new VirtualFileSystem(undefined,{info(){},warn(){},error(){}}), enc=new TextEncoder();
    const mount=(name:string,files:Record<string,string>,layer:ResourceLayer)=>{
        const a=new MemArchive();for(const [n,s]of Object.entries(files))a.addFile(VirtualFile.fromBytes(enc.encode(s),n));
        vfs.addArchive(a,name,{layer});
    };
    mount("base",{"rules.ini":"[#include]\n0=sub.ini\n[Child]\n$Inherits=Template\n", "sub.ini":"[Template]\nCost=18"},ResourceLayer.Expansion);
    const loader=new IniSourceLoader(vfs,()=>flag);const plain=loader.loadEffectiveIni("rules.ini")!;
    expect(plain.ini.getSection("Child")!.getNumber("Cost",1)).toBe(1);
    flag=true;const enhanced=loader.loadEffectiveIni("rules.ini")!;
    expect(enhanced.ini.getSection("Child")!.getNumber("Cost")).toBe(18);
    expect(enhanced.explain("Child","Cost")).toMatchObject({inheritedFrom:"Template",winner:{section:"Template",file:"sub.ini"}});
    mount("patch",{"sub.ini":"[Template]\nCost=29"},ResourceLayer.ModPatch);
    expect(loader.loadEffectiveIni("rules.ini")!.ini.getSection("Child")!.getNumber("Cost")).toBe(29);
    vfs.removeArchive("patch");expect(loader.loadEffectiveIni("rules.ini")!.ini.getSection("Child")!.getNumber("Cost")).toBe(18);
    flag=false;expect(loader.loadEffectiveIni("rules.ini")!.ini.getSection("Child")!.getNumber("Cost",1)).toBe(1);
});
test("an ordinary attack uses an effective inherited weapon value; root direct value and disabled profiles have precedence",()=>{
    for(const [tokens,own,damage] of [
        ["phobos-0.4.0.2,phobos-inheritance","",17],["phobos-0.4.0.2,phobos-inheritance","7",7],
        ["phobos-0.4.0.2","",0],["phobos,phobos-inheritance","",0]
    ] as const) {
        const g=inheritanceCombat(tokens,own);
        try{const initial=g.hp();g.shoot();for(let i=0;i<55&&g.hp()===initial;i++)g.step();expect(initial-g.hp()).toBe(damage);}
        finally{g.dispose();}
    }
},25000);
