import {expect,test} from "bun:test";
import {aresWaterImageCases,expectedAresWaterImage,runAresWaterImageVisual} from "../helpers/AresWaterImageVisual";
import {LandType} from "@/game/type/LandType";

for(const kind of aresWaterImageCases)test(`Ares WaterImage ${kind} authored VXL renderer`,()=>{
    const r=runAresWaterImageVisual(kind),mode=expectedAresWaterImage(kind),enabled=mode!=="none";
    expect(r.creates).toEqual(enabled?[{resource:"dry",hva:"dry-hva"},{resource:"wet",hva:kind==="alt-nohva"?null:"wet-hva"}]:[{resource:"dry",hva:"dry-hva"}]);
    expect(r.states.map(s=>s.label)).toEqual(["land","surface","above","below","air","bridge","ground-over-water","surface-again","land-again"]);
    expect(r.states.map(s=>s.visible)).toEqual(["dry",enabled?"wet":"dry","dry","dry","dry","dry",mode==="npatch"?"wet":"dry",enabled?"wet":"dry","dry"].map(v=>[v]));
    expect(r.states.map(s=>s.state.height)).toEqual([0,0,.5,-.25,0,0,0,0,0]);
    expect(r.states.map(s=>s.state.land)).toEqual([LandType.Clear,...Array(7).fill(LandType.Water),LandType.Clear]);
    expect(r.states.every(s=>s.unchanged&&s.state.id===r.states[0].state.id&&s.state.name==="VAN"&&s.state.hp===120&&s.state.rawImage==="VAN")).toBe(true);
    expect(r.metadata.rulesUnchanged).toBe(true);expect(r.metadata.artUnchanged).toBe(true);
    if(enabled){expect(r.metadata.alternateRegistered).toBe(true);expect(r.metadata.alternateArt).toBe(true);expect(r.metadata.alternateImage).toBe("SWIM_IMAGE");}
    if(kind==="wrong-section")expect(r.metadata.rawWaterImage).toBe("");
    console.log("ARES_WATER_IMAGE_VISUAL",JSON.stringify({kind,mode,...r}));
});
