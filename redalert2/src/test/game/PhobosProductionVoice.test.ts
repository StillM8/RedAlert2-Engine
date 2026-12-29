import {expect,test} from "bun:test";
import {productionVoiceCases,productionVoiceSkirmish} from "@/test/helpers/PhobosProductionVoice";
for(const mode of productionVoiceCases)test("authored Phobos production voice "+mode,()=>{
    const r=productionVoiceSkirmish(mode);
    if(process.env.RA2_CREATION_VOICE_TRACE==="yes"){
        const {sounds,events,...state}=r; void sounds;
        console.log("TRACE",mode,JSON.stringify({...state,events:events.map(({paid,...event})=>event)}));
    }
    expect(r.reentered).toBe(mode==="unlimbo");
    expect(r.initial).toEqual({scoutCount:1,events:0,sounds:0});
    expect(r.credits).toEqual([800,900]);expect(r.counts).toEqual([mode==="clone"?3:2,1,1]);
    expect(r.events.map(e=>[e.owner,e.name,e.price,e.spawned])).toEqual([
        ["Blue","SCOUT",100,true],...(mode==="clone"?[["Blue","SCOUT",100,true]]:[]),
        ["Amber","SCOUT",100,true],["Blue","PLAIN",100,true]]);
    if(mode==="clone")expect(r.events.map(e=>e.paid)).toEqual([true,false,true,true]);
    const global=mode==="global"||mode==="vehicle-global",custom=mode!=="stock"&&mode!=="no-voice";
    const wanted=custom?r.events.filter((e,i)=>e.name==="SCOUT"&&(mode!=="clone"||i!==1)).flatMap(e=>(global?["Blue","Amber"]:[e.owner]).map(listener=>({
        listener,channel:"Effect",id:"AuthoredCreationCue",tick:e.tick}))):[];
    expect(r.sounds).toEqual(wanted);
});
