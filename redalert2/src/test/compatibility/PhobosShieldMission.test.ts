import {expect,test} from "bun:test";
import {startShieldMission} from "@/test/helpers/PhobosShieldMissionScenario";

test("ordinary weapon break fires event 600 only on the tagged damaged object, not its intact twin",()=>{
    const m=startShieldMission();
    try{
        m.step(15);expect(m.read().slice(1)).toEqual([200,30,false,false]);
        m.attack();for(let i=0;i<140&&m.read()[2]===30;i++)m.step();
        expect(m.read().slice(1)).toEqual([200,14,false,false]);
        for(let i=0;i<140&&m.read()[2]===14;i++)m.step();
        expect(m.read().slice(1)).toEqual([198,0,true,false]);
    }finally{m.dispose();}
},20000);

for(const mode of ["initially-empty","decay","pre-break"] as const)test("no standing or synthetic ShieldBroken trigger: "+mode,()=>{
    const m=startShieldMission(mode);
    try{
        if(mode!=="decay")m.attack();
        m.step(80);
        expect(m.read().slice(2)).toEqual([0,false,false]);
    }finally{m.dispose();}
},20000);
