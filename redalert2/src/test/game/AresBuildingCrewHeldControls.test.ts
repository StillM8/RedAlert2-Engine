import {expect,test} from "bun:test";
import {runOrdinaryBuildingCrew,runBuildingCrewPrngParity,type Options,type CrewType} from "@/test/helpers/AresOrdinaryBuildingCrew";
for(const type of ["technician","engineer"] as CrewType[]) {
    test(`Ares building crew ${type} second actual engineer capture stays held`,()=>{
        const r=runOrdinaryBuildingCrew({type,mode:"recapture",large:true});
        expect(r.deathOwner).toBe("Amber");expect(r.captures).toBe(2);expect(r.captureRows.map(x=>[x.old,x.owner])).toEqual([["Amber","Blue"],["Blue","Amber"]]);
        expect(r.captureRows[0].id).toBe(r.captureRows[1].id);expect(r.captureRows[1].tick>r.captureRows[0].tick).toBe(true);
        expect(r.crewPhase).toEqual({version:1,phase:"held"});expect(r.hostState).toEqual({tunnel:false,fence:false,ordinary:true});
        expect(r.shots).toBe(1);expect(r.deaths).toBe(1);expect(r.sales).toBe(0);
        expect(r.crew).toEqual(Array.from({length:4},()=>({type:"BASIC",owner:"Amber",owned:true,hp:65,max:65})));
        console.log("ARES_BUILDING_CREW_RECAPTURE_HELD "+JSON.stringify({type,r}));
    },30000);
    for(const host of ["tunnel","fence-post"] as const)test(`Ares building crew ${type} actual ${host} stays held`,()=>{
        const r=runBuildingCrewPrngParity({type,mode:"yes",host});
        const expected={tunnel:host==="tunnel",fence:host==="fence-post",ordinary:false};
        expect(r.authored.result.hostState).toEqual(expected);expect(r.omitted.result.hostState).toEqual(expected);
        expect(r.authored.result.crewPhase).toBe(null);expect(r.omitted.result.crewPhase).toBe(null);
        expect(r.authored.result.shots).toBe(1);expect(r.authored.result.deaths).toBe(1);expect(r.authored.result.captures).toBe(0);
        expect(r.authored.result.crew).toEqual([{type:"BASIC",owner:"Amber",owned:true,hp:65,max:65}]);expect(r.authored.result.crew).toEqual(r.omitted.result.crew);
        expect(r.authored.before).toEqual(r.omitted.before);expect(r.authored.after).toEqual(r.omitted.after);
        console.log("ARES_BUILDING_CREW_SPECIAL_HELD "+JSON.stringify({type,host,r}));
    },30000);
    const controls:Options[]=[{type,mode:"zero"},{type,mode:"bad-id"},{type,mode:"list"},{type,mode:"yes",profile:"mixed"}];
    for(const options of controls)test(`Ares building crew ${type} ${options.mode}/${options.profile??"ordinary"} raw PRNG parity to omission`,()=>{
        const r=runBuildingCrewPrngParity(options);
        expect(r.authored.result.shots).toBe(1);expect(r.authored.result.deaths).toBe(1);expect(r.omitted.result.shots).toBe(1);expect(r.omitted.result.deaths).toBe(1);
        expect(r.authored.result.crew).toEqual([{type:"BASIC",owner:"Amber",owned:true,hp:65,max:65}]);expect(r.authored.result.crew).toEqual(r.omitted.result.crew);
        expect(r.authored.before).toEqual(r.omitted.before);expect(r.authored.after).toEqual(r.omitted.after);
        console.log("ARES_BUILDING_CREW_PRNG_HELD "+JSON.stringify({options,r}));
    },30000);
}
