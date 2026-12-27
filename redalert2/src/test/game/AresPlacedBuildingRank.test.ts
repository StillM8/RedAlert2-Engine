import {expect,test} from "bun:test";
import {academySkirmish,type BuildingGrant} from "../helpers/AresAcademySkirmish";
const cases:{grant:BuildingGrant;spied:boolean;entitled:boolean;rank:number|null;xp?:number}[]=[
    {grant:"country",spied:false,entitled:true,rank:1},
    {grant:"spy",spied:true,entitled:true,rank:1},
    {grant:"spy-armory",spied:true,entitled:true,rank:1},
    {grant:"spy-elite",spied:true,entitled:true,rank:2},
    {grant:"denied",spied:false,entitled:false,rank:0,xp:75.75},
    {grant:"no-grant",spied:false,entitled:false,rank:0,xp:75.75},
    {grant:"untrainable",spied:false,entitled:true,rank:null},
];
for(const c of cases)test("placed building's effective initial rank: "+c.grant,()=>{
    const r=academySkirmish("building",undefined,c.grant);
    expect(r.spyUsed).toBe(c.spied);expect(r.veteranAvailable).toBe(c.entitled);
    expect(r.accepted).toBe(1);expect(r.spent).toBe(100);
    expect(r.start).toEqual(c.rank===null?null:{level:c.rank,xp:c.xp??0});
});
