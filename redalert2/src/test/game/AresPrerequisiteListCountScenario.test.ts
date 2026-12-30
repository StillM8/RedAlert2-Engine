import {expect,test} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {parseAresPrerequisiteRules,evaluateAresPrerequisiteRules} from "@/extensions/ares/AresPrerequisites";
import {rules,art,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "@/test/helpers/AuthoredNpatchSkirmish";

type Profile="ordinary"|"npatch"|"phobos"|"mixed";
interface Scenario {
    name:string;
    tags:string;
    mapTags?:string;
    own:string[];
    expected:boolean;
    lists:string[][];
    profile?:Profile;
}
const usual="Prerequisite=LAB\nPrerequisite.Lists=2\nPrerequisite.List1=PERMITA\nPrerequisite.List2=PERMITB";
const common=[["LAB"],["PERMITA"],["PERMITB"]];
const scenarios:Scenario[]=[
    {name:"declared-two",tags:usual,own:["PERMITB"],expected:true,lists:common},
    {name:"later-map-shrinks-to-one",tags:usual,mapTags:"Prerequisite.Lists=1",own:["PERMITB"],expected:false,lists:common.slice(0,2)},
    {name:"later-map-shrinks-to-zero",tags:usual,mapTags:"Prerequisite.Lists=0",own:["PERMITB"],expected:false,lists:common.slice(0,1)},
    {name:"remaining-list-still-valid",tags:usual,mapTags:"Prerequisite.Lists=1",own:["PERMITA"],expected:true,lists:common.slice(0,2)},
    {name:"later-list-one-replaced",tags:usual,mapTags:"Prerequisite.Lists=1\nPrerequisite.List1=PERMITB",own:["PERMITB"],expected:true,lists:[["LAB"],["PERMITB"]]},
    {name:"base-remains-at-zero",tags:usual,mapTags:"Prerequisite.Lists=0",own:["LAB"],expected:true,lists:[["LAB"]]},
    {name:"list-zero-remains-override",tags:usual,mapTags:"Prerequisite.Lists=0\nPrerequisite.List0=PERMITB",own:["PERMITB"],expected:true,lists:[["PERMITB"]]},
    {name:"missing-holes-not-empty",tags:"Prerequisite=LAB\nPrerequisite.Lists=3\nPrerequisite.List3=PERMITA",own:["PERMITB"],expected:false,lists:[["LAB"],["PERMITA"]]},
    {name:"explicit-empty-list-still-open",tags:"Prerequisite=LAB\nPrerequisite.Lists=2\nPrerequisite.List2=",own:[],expected:true,lists:[["LAB"],[]]},
    {name:"noncanonical-leading-zero-held",tags:"Prerequisite=LAB\nPrerequisite.Lists=2\nPrerequisite.List02=PERMITB",own:["PERMITB"],expected:false,lists:[["LAB"]]},
    {name:"large-valid-sparse-index",tags:"Prerequisite=LAB\nPrerequisite.Lists=1000000000\nPrerequisite.List1000000000=PERMITB",own:["PERMITB"],expected:true,lists:[["LAB"],["PERMITB"]]},
    {name:"large-sparse-index-above-count",tags:"Prerequisite=LAB\nPrerequisite.Lists=1\nPrerequisite.List1=PERMITA\nPrerequisite.List1000000000=PERMITB",own:["PERMITB"],expected:false,lists:[["LAB"],["PERMITA"]]},
    {name:"legacy-absent-count",tags:"Prerequisite=LAB\nPrerequisite.List2=PERMITB",own:["PERMITB"],expected:true,lists:[["LAB"],["PERMITB"]]},
    {name:"legacy-malformed-count",tags:"Prerequisite=LAB\nPrerequisite.Lists=bogus\nPrerequisite.List2=PERMITB",own:["PERMITB"],expected:true,lists:[["LAB"],["PERMITB"]]},
    {name:"legacy-array-count",tags:"Prerequisite=LAB\nPrerequisite.Lists[]=0\nPrerequisite.Lists[]=1\nPrerequisite.List2=PERMITB",own:["PERMITB"],expected:true,lists:[["LAB"],["PERMITB"]]},
    {name:"negative-gate-still-wins",tags:usual+"\nPrerequisite.Negative=BLOCKER",mapTags:"Prerequisite.Lists=1",own:["PERMITA","BLOCKER"],expected:false,lists:common.slice(0,2)},
    {name:"theater-gate-still-wins",tags:usual+"\nPrerequisite.RequiredTheaters=TEMPERATE",own:["PERMITB"],expected:false,lists:common},
    {name:"numbered-stolen-tech-gate-still-wins",tags:usual+"\nPrerequisite.StolenTechs=4",own:["PERMITB"],expected:false,lists:common},
    ...(["npatch","phobos","mixed"] as const).map((profile):Scenario=>({name:"other-edition-prior-count-held",tags:usual,mapTags:"Prerequisite.Lists=1",own:["PERMITB"],expected:true,lists:common,profile})),
];

function play(s:Scenario){
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=5
Degrade.Enabled=no
[DEPOT]
Factory=InfantryType
Power=100
[BuildingTypes]
1=PERMITA
2=PERMITB
3=LAB
4=BLOCKER
${["PERMITA","PERMITB","LAB","BLOCKER"].map(name=>`[${name}]
Strength=100
Armor=steel
Owner=Indigo,Ochre
Sight=4`).join("\n")}
[InfantryTypes]
1=SCOUT
[SCOUT]
Strength=50
Speed=6
Cost=20
Sight=4
TechLevel=1
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
${s.tags}`));
    const graphics=art.clone().mergeWith(new IniFile(["PERMITA","PERMITB","LAB","BLOCKER"].map(n=>`[${n}]\nFoundation=1x1`).join("\n")+"\n[SCOUT]"));
    const placements=["Blue,DEPOT,256,20,22,0,None,0,0,1,Guard,0,0,0,0,0","Amber,DEPOT,256,28,24,0,None,0,0,1,Guard,0,0,0,0,0"];
    for(const [i,name] of s.own.entries())placements.push(`Blue,${name},256,${18+i},20,0,None,0,0,1,Guard,0,0,0,0,0`);
    const map=new MapFile().fromString(`[Basic]
Name=Authored prerequisite count
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=26026
[Structures]
${placements.map((v,i)=>`${i}=${v}`).join("\n")}
[Infantry]
0=Blue,MECHANIC,256,20,23,1,Guard,0,None,0,0,0,0
1=Amber,MECHANIC,256,26,24,1,Guard,0,None,0,0,0,0
${s.mapTags?"[SCOUT]\n"+s.mapTags:""}`);
    const profile=s.profile??"ordinary";
    const np=profile==="npatch"||profile==="mixed"?"extended-169":"none";
    const ph=profile==="phobos"||profile==="mixed"?"0.4.0.2":"none";
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,np,graphics,false,ph);
    const queue=local.production.getQueue(QueueType.Infantry),unit=game.rules.getObject("SCOUT",ObjectType.Infantry);
    const read=()=>({tick:game.currentTick,lists:unit.prerequisiteLists,visible:local.production.getAvailableObjects().includes(unit),
        queued:queue.find(unit).reduce((n,item)=>n+item.quantity,0),
        produced:game.world.getAllObjects().filter(o=>o.owner===local&&o.name==="SCOUT").length,
        credits:local.credits});
    const tick=()=>{if(!turns.doGameTurn(game.currentTick*turns.getTurnMillis()))throw Error("Authored prerequisite count game turn refused");};
    try {
        if(game.rules.npatchEdition!==np||game.rules.phobosEdition!==ph)throw Error("Actual prerequisite profile mismatch");
        const before=read();
        actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"SCOUT",1);
        tick();const afterOrder=read();
        for(let i=0;i<180;i++)tick();
        const after=read();
        return {before,afterOrder,after,hash:game.getHash()};
    }finally{turns.dispose();game.dispose();}
}
for(const scenario of scenarios)test(`Ares actual prerequisite count ${scenario.name}/${scenario.profile??"ordinary"}`,()=>{
    const row=play(scenario);
    expect(row.before.lists).toEqual(scenario.lists);
    expect(row.before.visible).toBe(scenario.expected);
    expect(row.before.queued+row.before.produced).toBe(0);
    expect(row.afterOrder.queued+row.afterOrder.produced).toBe(Number(scenario.expected));
    expect(row.after.produced).toBe(Number(scenario.expected));
    expect(row.after.queued).toBe(0);
    expect(row.before.credits-row.after.credits).toBe(scenario.expected?20:0);
    console.log("ARES_PREREQUISITE_COUNT_PAID "+JSON.stringify({scenario:scenario.name,profile:scenario.profile??"ordinary",row}));
},30000);

test("Ares prerequisite canonical sparse order and historical missing/empty equivalence",()=>{
    const ini=new IniFile("[PROBE]\nPrerequisite=LAB\nPrerequisite.Lists=3\nprerequisite.list3=THREE\nPrerequisite.List1=\nPrerequisite.List02=NOT_CANONICAL\nPrerequisite.List7=SEVEN");
    const section=ini.getSection("PROBE")!;
    const ordinary=parseAresPrerequisiteRules(section,true),legacy=parseAresPrerequisiteRules(section);
    expect(ordinary.alternativeLists).toEqual([["LAB"],[],["THREE"]]);
    expect(legacy.alternativeLists).toEqual([["LAB"],[],["THREE"],["SEVEN"]]);
    expect(evaluateAresPrerequisiteRules(ordinary,{ownedObjectNames:[]})).toBe(true);
    expect(evaluateAresPrerequisiteRules(legacy,{ownedObjectNames:[]})).toBe(true);
});
test("Ares prerequisite authored inheritance lookup stays on held accessor path",()=>{
    const ini=new IniFile("[PARENT]\nPrerequisite=LAB\nPrerequisite.Lists=2\nPrerequisite.List2=ALT\n[CHILD]\n$Inherits=PARENT").setPhobosInheritance(true);
    const section=ini.getSection("CHILD")!;
    expect(parseAresPrerequisiteRules(section).alternativeLists).toEqual([["LAB"],["ALT"]]);
    expect(parseAresPrerequisiteRules(section,true).alternativeLists).toEqual([["LAB"],["ALT"]]);
});
test("Ares prerequisite non-enumerable adapter retains finite declared accessor semantics",()=>{
    // The generic public parser also accepts adapters whose entries are
    // incomplete. A real IniSection is required for the sparse enumeration.
    let rawReads=0;
    const adapter={
        entries:new Map<string,unknown>([["Prerequisite.Lists","2"]]),
        has:(key:string)=>["Prerequisite","Prerequisite.Lists","Prerequisite.List2"].includes(key),
        get:(_key:string)=>{rawReads++;throw Error("Held structural adapter raw getter must not be used");},
        getArray:(key:string)=>key==="Prerequisite"?["LAB"]:key==="Prerequisite.List2"?["ALT"]:[],
        getNumber:(key:string,defaultValue=0)=>key==="Prerequisite.Lists"?2:defaultValue,
        getNumberArray:(_key:string)=>[],
    };
    expect(parseAresPrerequisiteRules(adapter).alternativeLists).toEqual([["LAB"],["ALT"]]);
    expect(parseAresPrerequisiteRules(adapter,true).alternativeLists).toEqual([["LAB"],["ALT"]]);
    expect(rawReads).toBe(0);
});
