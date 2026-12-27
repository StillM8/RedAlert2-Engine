import {expect,test} from "bun:test";
import {cellMission} from "@/test/helpers/PhobosCellMissionScenario";
for(const [name,event,param,house,owner,wanted] of [
    ["registered type match, any house",604,"meChAnic",-1,"Guard",true],
    ["specified country excludes this courier",604,"MECHANIC",1,"Lead",false],
    ["specified country accepts this courier",604,"MECHANIC",0,"Guard",true],
    ["trigger owner accepts its own courier",604,"MECHANIC",-2,"Lead",true],
    ["trigger owner rejects a different courier",604,"MECHANIC",-2,"Guard",false],
    ["unregistered type never matches",604,"BAD_ID",-1,"Lead",false],
    ["list is indexed by registration order, not by numeric name",605,"1",-1,"Guard",true],
    ["nonmatching registered list excludes courier",605,"0",-1,"Guard",false],
    ["invalid list cannot match",605,"nope",-1,"Guard",false],
    ["list without this index cannot match",605,"5",-1,"Guard",false],
] as const)test(name,()=>{
    const g=cellMission(event,param,house,owner);
    try{
        g.step(5);expect(g.read().slice(1)).toEqual([20,22,false]);
        g.move(21,22);g.step(60);
        expect(g.read().slice(1)).toEqual([21,22,wanted]);
    }finally{g.dispose();}
},20000);
test("the right unit entering an unrelated cell does not spring a cell tag",()=>{
    const g=cellMission(604,"MECHANIC",-1);
    try {g.move(19,22);g.step(60);expect(g.read().slice(1)).toEqual([19,22,false]);
        g.move(21,22);g.step(80);expect(g.read().slice(1)).toEqual([21,22,true]);}
    finally{g.dispose();}
},20000);

test("unresolved house reference matches the native unrestricted branch; undefined list remains rejected",()=>{
    const g=cellMission(604,"MECHANIC",900);
    try{g.move(21,22);g.step(60);expect(g.read().slice(1)).toEqual([21,22,true]);}finally{g.dispose();}
});

test("list registration preserves empty groups and does not sort numeric keys",async()=>{
    const {readPhobosAITargetTypes}=await import("@/extensions/phobos/AITargetTypes");
    expect(readPhobosAITargetTypes(["MECHANIC,UNKNOWN,VaN,Van", "", ["depot"]], ["mechanic","Van","DEPOT"]))
        .toEqual([["mechanic","van","van"],[],["depot"]]);
});
