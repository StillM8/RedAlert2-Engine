import {expect,test} from "bun:test";
import {IniFile,IniSection} from "@/data/IniFile";
import {IniParser} from "@/data/IniParser";

const literalNames=["constructor","__proto__","toString","hasOwnProperty"];
for(const name of literalNames)test("literal INI section name occupies its own data namespace: "+name,()=>{
    const text=`[${name}]\nName=first\nValues[]=one\n[${name}]\nNAME=second\nValues[]=two\n[After]\nName=ordinary`;
    const raw=new IniParser().parse(text);
    expect(Object.keys(raw)).toEqual(["__ROOT__",name,"After"]);
    expect(raw[name]).toBeInstanceOf(IniSection);
    const ini=new IniFile(text);
    expect(ini.getSection(name.toUpperCase())?.name).toBe(name);
    expect(ini.getSection(name)?.getString("name")).toBe("second");
    expect(ini.getSection(name)?.getKeyArray("values")).toEqual(["one","two"]);
    expect(ini.getSection("After")?.getString("Name")).toBe("ordinary");
    expect(ini.toString()).toContain(`[${name}]\r\nName=second\r\nValues[]=one\r\nValues[]=two`);
    const roundTrip=new IniFile(ini.toString());
    expect([...roundTrip.getSection(name)!.entries]).toEqual([...ini.getSection(name)!.entries]);
});

test("selected INI parsing preserves exactly the requested literal names",()=>{
    const text="[Other]\nName=ignored\n[hasOwnProperty]\nName=selected\n[__proto__]\nName=second\n[Basic]\nName=ordinary";
    const parser=new IniParser();
    const selected=parser.parseSelectedSections(text,["HASOWNPROPERTY","__PROTO__","BASIC"]);
    expect(Object.keys(selected)).toEqual(["hasOwnProperty","__proto__","Basic"]);
    const ini=new IniFile().fromJson(selected);
    expect(ini.getSection("Other")).toBeUndefined();
    expect(ini.getSection("hasOwnProperty")?.getString("name")).toBe("selected");
    expect(ini.getSection("__proto__")?.getString("name")).toBe("second");
    expect(ini.getSection("Basic")?.getString("name")).toBe("ordinary");
});

test("JSON root section called hasOwnProperty is data, not a method",()=>{
    const json=JSON.parse('{"hasOwnProperty":{"Name":"root literal"},"__proto__":{"Name":"other literal"},"Normal":{"Name":"ordinary"}}');
    const ini=new IniFile(json);
    expect(ini.getOrderedSections().map(s=>s.name)).toEqual(["hasOwnProperty","__proto__","Normal"]);
    expect(ini.getSection("HASOWNPROPERTY")?.getString("name")).toBe("root literal");
    expect(ini.getSection("__proto__")?.getString("name")).toBe("other literal");
});

test("JSON nested literal keys and sections are not JavaScript methods",()=>{
    const json=JSON.parse('{"hasOwnProperty":"literal","constructor":"entry","__proto__":{"hasOwnProperty":"nested","toString":"another"}}');
    const section=new IniSection("Outer").fromJson(json);
    expect([...section.entries]).toEqual([["hasOwnProperty","literal"],["constructor","entry"]]);
    expect(section.getString("HASOWNPROPERTY")).toBe("literal");
    expect(section.getSection("__proto__")?.getString("hasOwnProperty")).toBe("nested");
    expect(section.getSection("__proto__")?.getString("toString")).toBe("another");
});

test("null-prototype own JSON dictionaries are accepted without method access",()=>{
    const section=Object.assign(Object.create(null),{Name:"own"});
    const root=Object.assign(Object.create(null),{Only:section});
    expect(new IniFile(root).getSection("Only")?.getString("Name")).toBe("own");
});

test("inherited JSON entries and sections remain excluded",()=>{
    const section=Object.assign(Object.create({InheritedKey:"ignore"}),{Own:"keep"});
    const root=Object.assign(Object.create({InheritedSection:{Name:"ignore"}}),{Only:section});
    const ini=new IniFile(root);
    expect(ini.getSection("InheritedSection")).toBeUndefined();
    expect(ini.getSection("Only")?.getString("InheritedKey")).toBe("");
    expect([...ini.getSection("Only")!.entries]).toEqual([["Own","keep"]]);
});

test("ordinary case variants, numeric list overlay, comments, root and array controls are unchanged",()=>{
    const base=new IniFile("rootKey=present\n[Basic]\nName=First ; comment\nValues[]=one\n[Basic]\nValues[]=two\n[basic]\nName=Second\n[Types]\n0=FIRST");
    expect(base.getSection("__ROOT__")?.getString("rootKey")).toBe("present");
    expect(base.getSection("BASIC")?.name).toBe("Basic");
    expect(base.getSection("Basic")?.getString("name")).toBe("Second");
    expect(base.getSection("Basic")?.getKeyArray("Values")).toEqual(["one","two"]);
    base.mergeWith(new IniFile("[types]\n0=SECOND\n[Basic]\nNote=ordinary"));
    expect([...base.getSection("Types")!.entries]).toEqual([["0","FIRST"],["1","SECOND"]]);
    expect(base.getSection("Basic")?.getString("Note")).toBe("ordinary");
    const cloned=base.clone();
    expect(cloned.toString()).toBe(base.toString());
});

test("selected ordinary metadata can skip unselected prototype-named sections",()=>{
    const text="[constructor]\nName=unselected\n[Basic]\nName=selected\n[__proto__]\nName=unselected";
    const result=new IniParser().parseSelectedSections(text,["Basic"]);
    expect(Object.keys(result)).toEqual(["Basic"]);
    expect(new IniFile().fromJson(result).getSection("Basic")?.getString("name")).toBe("selected");
});

test("literal reserved names are already ordinary keys within a normal parsed section",()=>{
    const ini=new IniFile("[Basic]\nconstructor=one\n__proto__=two\ntoString=three\nhasOwnProperty=four");
    expect([...ini.getSection("Basic")!.entries]).toEqual(literalNames.map((name,i)=>[name,["one","two","three","four"][i]]));
});

test("legacy null and undefined dictionary traversal remains empty",()=>{
    const ini=new IniFile("[Old]\nValue=old");
    expect(ini.fromJson(null as any).getOrderedSections()).toEqual([]);
    ini.fromString("[Old]\nValue=old");
    expect(ini.fromJson(undefined as any).getOrderedSections()).toEqual([]);
    const section=new IniSection("Outer").fromJson({Nested:null});
    expect(section.getSection("Nested")?.entries.size).toBe(0);
    expect(section.fromJson(null as any)).toBe(section);
    expect(section.fromJson(undefined as any)).toBe(section);
    expect(section.getOrderedSections().map(s=>s.name)).toEqual(["Nested"]);
});
