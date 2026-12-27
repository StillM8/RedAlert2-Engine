import {expect,test} from "bun:test";
import {cloningSoundCases,runCloningSound,type CloningSoundCase} from "@/test/helpers/NpatchCloningSound";
function expectedNear(mode:CloningSoundCase){
    return mode==="remote"?["VATFOREIGN"]:mode==="nonclone"?[]:mode==="custom"?["CUSTOM"]:mode==="blocked"?["VATRIGHT"]:["VATLEFT","VATRIGHT"];
}
for(const mode of cloningSoundCases)test("actual #169 legacy cloning cue: "+mode,()=>{
    const a=runCloningSound(mode),paid=a.events.filter(e=>e.paid),clones=a.events.filter(e=>!e.paid),owner=mode==="remote"?"Amber":"Blue";
    expect(a.initial).toEqual({credits:1000,events:0,sounds:0});
    expect(paid).toHaveLength(1);expect(paid[0]).toMatchObject({owner,name:"SCOUT",paid:true,spawned:true,source:null,price:100});
    expect(clones.map(e=>e.near)).toEqual(expectedNear(mode));
    expect(a.credits).toBe(900);expect(a.scoutCount).toBe((mode==="remote"?1:2)+clones.length);
    expect(a.generated.map(e=>e.id)).toEqual(a.events.map(e=>e.id));
    const voice=a.voices.filter(v=>v.name==="ProbePaidVoice");
    expect(voice.map(v=>[v.listener,v.unit])).toEqual(mode==="phobos"?[["Blue",paid[0].id]]:[]);
    const sounds=a.voices.filter(v=>v.name!=="ProbePaidVoice");
    const expected=mode==="authored"||mode==="phobos"?["Blue:ProbeVatLeft:VATLEFT","Blue:ProbeVatRight:VATRIGHT","Amber:ProbeVatRight:VATRIGHT"]:
        mode==="blocked"?["Blue:ProbeVatRight:VATRIGHT","Amber:ProbeVatRight:VATRIGHT"]:mode==="remote"?["Amber:ProbeForeign:VATFOREIGN"]:[];
    expect(sounds.map(v=>[v.listener,v.name,v.target].join(":"))).toEqual(expected);
    expect(sounds.every(v=>v.owner===owner&&v.channel==="Effect"&&v.volume===1&&v.loops===0&&clones.some(e=>e.id===v.unit&&e.sourceId===v.targetId))).toBe(true);
    if(expected.length)expect(clones.map(e=>e.source)).toEqual(expectedNear(mode));
});
