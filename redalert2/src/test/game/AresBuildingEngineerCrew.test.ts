import {expect,test} from "bun:test";
import {runOrdinaryBuildingCrew,type Options} from "@/test/helpers/AresOrdinaryBuildingCrew";
const cases:[Options,string|undefined,number][]=[
    [{type:"engineer",mode:"yes"},"AMBERENG",70],
    [{type:"engineer",mode:"yes",owner:"Blue"},"BLUEENG",75],
    ...(["zero","omitted","malformed","list","missing","bad-id","non-infantry","dual","sale"] as const).map((mode):[Options,string,number]=>[{type:"engineer",mode},"BASIC",65]),
    [{type:"engineer",mode:"override"},"OVERRIDE",60],
    [{type:"engineer",mode:"uncrewed"},undefined,0],
    ...(["npatch","phobos","mixed"] as const).map((profile):[Options,string,number]=>[{type:"engineer",mode:"yes",profile},"BASIC",65]),
];
for(const [options,type,hp] of cases)test(`Ares ordinary building engineer ${options.mode}/${options.profile??"ordinary"}/${options.owner??"Amber"}`,()=>{
    const r=runOrdinaryBuildingCrew(options),owner=options.owner??"Amber";
    expect(r.deathOwner).toBe(owner);expect(r.captures).toBe(0);
    expect(r.shots).toBe(options.mode==="sale"?0:1);expect(r.sales).toBe(options.mode==="sale"?1:0);expect(r.deaths).toBe(options.mode==="sale"?0:1);
    expect(r.crew).toEqual(type?[{type,owner,owned:true,hp,max:hp}]:[]);
    console.log("ARES_BUILDING_CREW_ENGINEER "+JSON.stringify({options,r}));
},30000);
