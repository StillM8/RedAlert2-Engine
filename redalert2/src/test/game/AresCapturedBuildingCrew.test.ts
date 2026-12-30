import {expect,test} from "bun:test";
import {runOrdinaryBuildingCrew,runBuildingCrewCheckpoint,type Options,type CrewType} from "@/test/helpers/AresOrdinaryBuildingCrew";
const cases:[Options,string,number,number][]=[
    [{type:"technician",mode:"yes",large:true},"AMBERTECH",80,4],
    [{type:"engineer",mode:"yes",large:true},"AMBERENG",70,4],
    [{type:"technician",mode:"capture",large:true},"BLUETECH",90,2],
    [{type:"engineer",mode:"capture",large:true},"BASIC",65,2],
    [{type:"engineer",mode:"capture"},"BASIC",65,1],
    [{type:"engineer",mode:"capture-sale",large:true},"BASIC",65,4],
    [{type:"technician",mode:"capture-sale",large:true},"BASIC",65,4],
    ...(["npatch","phobos","mixed"] as const).map((profile):[Options,string,number,number]=>[{type:"engineer",mode:"capture",profile,large:true},"BASIC",65,4]),
];
for(const [options,type,hp,count] of cases)test(`Ares captured building crew ${options.type}/${options.mode}/${options.profile??"ordinary"}/${options.large?"large":"one"}`,()=>{
    const r=runOrdinaryBuildingCrew(options),captured=options.mode==="capture"||options.mode==="capture-sale",sale=options.mode==="capture-sale",owner=captured?"Blue":"Amber";
    expect(r.deathOwner).toBe(owner);expect(r.captures).toBe(captured?1:0);
    expect(r.shots).toBe(sale?0:1);expect(r.sales).toBe(sale?1:0);expect(r.deaths).toBe(sale?0:1);
    expect(r.crew).toEqual(Array.from({length:count},()=>({type,owner,owned:true,hp,max:hp})));
    console.log("ARES_BUILDING_CREW_CAPTURE "+JSON.stringify({options,r}));
},30000);
for(const type of ["technician","engineer"] as CrewType[])test(`Ares ordinary crew ${type} actual pre/post capture cold checkpoint`,()=>{
    const r=runBuildingCrewCheckpoint(type),crewType=type==="technician"?"BLUETECH":"BASIC",hp=type==="technician"?90:65;
    expect(r.prePhase.owner).toBe("Amber");expect(r.prePhase.phase).toEqual({version:1,phase:"original"});
    expect(r.postPhase.owner).toBe("Blue");expect(r.postPhase.phase).toEqual({version:1,phase:"captured"});expect(r.postPhase.id).toBe(r.prePhase.id);
    expect(r.preIndependent).toBe(true);expect(r.preRestored).toBe(true);expect(r.postIndependent).toBe(true);expect(r.postRestored).toBe(true);
    expect(r.refusals).toEqual(["omitted","forged-original","malformed","duplicate"].map(name=>({name,rejected:true,unchanged:true})));
    expect(r.live).toEqual(r.restored);expect(r.live.deathOwner).toBe("Blue");expect(r.live.captures).toBe(1);expect(r.live.shots).toBe(1);expect(r.live.deaths).toBe(1);
    expect(r.live.crew).toEqual(Array.from({length:2},()=>({type:crewType,owner:"Blue",owned:true,hp,max:hp})));
    console.log("ARES_BUILDING_CREW_CHECKPOINT "+JSON.stringify({type,r}));
},30000);
