import {test,expect} from "bun:test";
import {startNpatchLegacyEmpScenario,type EmpClass} from "@/test/helpers/NpatchLegacyEmpScenario";
import {SoundHandler} from "@/gui/screen/game/SoundHandler";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import type {PhobosEdition} from "@/extensions/phobos/MissionVariables";

// Actual existing legacy pulse scenario, real SoundHandler event subscription.
// Only the unrelated audio device is symbolic; no sample formats or playback.
function cueRun(o:{edition?:NpatchEdition;kind?:EmpClass;target?:string;legacy?:boolean;canonical?:number;phobos?:PhobosEdition;global?:string}={}){
    const g=startNpatchLegacyEmpScenario(o.edition??"extended-169",o.kind??"vehicle",o.target??"",false,100,
        o.legacy??true,o.canonical??0,false,{rules:o.global??"[AudioVisual]\nActivateSound=CueEmpOn\nDeactivateSound=CueEmpOff",phobos:o.phobos});
    const audio:{tick:number;id:string;target:number;owner:string}[]=[];
    const sound=new SoundHandler(g.game,{playEffect(id:any,target:any,owner:any){if(String(id).startsWith("Cue"))audio.push({tick:g.game.currentTick,id:String(id),target:target.id,owner:owner.name});}},
        {play(){}},{play(){},getSoundSpec(){return undefined;}},g.game.events,{addSystemMessage(){}},{get:(k:string)=>k},g.local);
    sound.init();
    try{
        g.attack();for(let i=0;i<95;i++)g.stepBlue();
        const state=g.read();return {state,audio,id:g.target.id,owner:g.target.owner.name};
    }finally{sound.dispose();g.dispose();}
}
test("F03 documented AudioVisual legacy pulse onset/expiry, real transition times and unchanged health",()=>{
    const r=cueRun();
    expect(r.state.effects).toHaveLength(2);expect(r.state.effects.map(e=>e.enabled)).toEqual([true,false]);
    expect(r.state.target.hp).toBe(200);expect(r.state.target.disabled).toBe(false);
    expect(r.audio).toEqual(r.state.effects.map((e,i)=>({tick:e.tick,id:i?"CueEmpOff":"CueEmpOn",target:r.id,owner:r.owner})));
    console.log("NPATCH_F03_CUE "+JSON.stringify({events:r.state.effects,audio:r.audio}));
});
test("F03 per-type independent overrides and explicit none suppress only selected cue",()=>{
    const own=cueRun({target:"ActivateSound=CueUnitOn"});expect(own.audio.map(e=>e.id)).toEqual(["CueUnitOn","CueEmpOff"]);
    const none=cueRun({target:"ActivateSound=nOnE\nDeactivateSound=CueUnitOff"});expect(none.state.effects).toHaveLength(2);expect(none.audio.map(e=>e.id)).toEqual(["CueUnitOff"]);
    const wrong=cueRun({global:"[General]\nActivateSound=CueWrongOn\nDeactivateSound=CueWrongOff"});expect(wrong.state.effects).toHaveLength(2);expect(wrong.audio).toEqual([]);
});
test("F03 stock, canonical Ares-only pulse, building, hardened and explicitly mixed retain no new cues",()=>{
    for(const o of [
        {edition:"none" as const},
        {legacy:false,canonical:25},
        {kind:"building" as const},
        {target:"EMPHardened=yes"},
        {phobos:"0.4.0.2" as const},
    ]){
        const r=cueRun(o);expect(r.audio).toEqual([]);
        if(o.legacy===false||o.kind==="building"||o.phobos)expect(r.state.effects).toHaveLength(2);
        else expect(r.state.effects).toHaveLength(0);
    }
});
