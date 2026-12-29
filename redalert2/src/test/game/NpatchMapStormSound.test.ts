import {expect,test} from "bun:test";
import {mapStormSoundCases,runMapStormSound,type MapStormSoundCase} from "@/test/helpers/NpatchMapStormSound";
function cues(mode:MapStormSoundCase):string[]{
    if(mode==="layered"||mode==="map-only")return ["MapBolt"];
    if(mode==="inherited")return ["ExtraBolt"];
    if(mode==="dual")return ["CanonicalBolt"];
    if(mode==="multiple")return ["MapBolt","MapBoltTwo"];
    return ["GlobalBolt"];
}
for(const mode of mapStormSoundCases)test("actual map-defined #169 LightningStorm strike cue: "+mode,()=>{
    const a=runMapStormSound(mode),silent=runMapStormSound(mode,false),strikes=a.events.filter(e=>e.kind==="strike");
    expect(a.rule).toMatchObject({name:"MAP_STORM",index:1,type:"LightningStorm",aresPresent:mode==="dual"||mode==="canonical-only"});
    expect(a.before.events).toBe(0);expect(a.events.filter(e=>e.kind==="activate")).toHaveLength(1);
    expect(a.events.filter(e=>e.kind==="manifest")).toHaveLength(1);
    expect(strikes).toHaveLength(3);expect(a.finalHp).toBe(285);
    expect(a.sounds.filter(e=>e.kind==="manifest").map(e=>e.name)).toEqual(["GlobalIntro"]);
    const sounds=a.sounds.filter(e=>e.kind==="strike");
    expect(sounds).toHaveLength(strikes.length);
    if(cues(mode)[0]!=="GlobalBolt")expect(strikes.every(s=>JSON.stringify(s.authored)===JSON.stringify(cues(mode)))).toBe(true);
    expect(sounds.map(e=>e.tick)).toEqual(strikes.map(e=>e.tick));
    expect(sounds.map(e=>e.position)).toEqual(strikes.map(e=>e.position));
    expect(sounds.every(e=>cues(mode).includes(e.name)&&e.channel==="Effect"&&e.source==="Blue"&&e.volume===1&&e.loops===0)).toBe(true);
    expect(a.fxCalls.filter(f=>f.name==="ProbeCloud")).toHaveLength(3);expect(a.fxCalls.filter(f=>f.name==="ProbeBolt")).toHaveLength(3);
    expect(silent.fxCalls).toEqual([]);expect(silent.sounds).toEqual([]);expect(a.hashes).toEqual(silent.hashes);expect(a.hitPoints).toEqual(silent.hitPoints);expect(a.events).toEqual(silent.events);
});
