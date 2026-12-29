import {expect,test} from "bun:test";
import {terrainDestroySoundBattle as run,type TerrainSoundCase} from "../helpers/PhobosTerrainDestroySound";

const controls:TerrainSoundCase[]=["stock","mixed","unset","none","nonlethal","crumbling","animated","direct-removal","flammable","malformed-crumble","malformed-flammable","repeated-crumble","repeated-flammable"];
for(const mode of ["ordinary",...controls] as const)test("Phobos ordinary terrain destruction sound: "+mode,()=>{
    const r=run(mode);
    expect(r.before.grove).toMatchObject({hp:mode==="nonlethal"?300:25,present:true,spawned:true,destroyed:false});
    expect(r.after.rock).toEqual(r.before.rock);
    expect(r.after.tick-r.before.tick).toBe(100);
    expect(r.after.credits).toEqual([1000,1000]);expect(r.after.scores).toEqual([0,0]);
    if(mode==="nonlethal"){
        expect(r.after.grove).toMatchObject({hp:275,present:true,spawned:true,destroyed:false});
        expect(r.deaths).toEqual([]);
    }else{
        expect(r.after.grove).toMatchObject({hp:0,present:false,spawned:false,destroyed:true});
        expect(r.deaths).toHaveLength(1);
        expect(r.deaths[0]).toMatchObject({id:r.before.grove.id,source:mode==="direct-removal"?null:r.actorId,
            weapon:mode==="direct-removal"?null:"Probe",ordinary:mode!=="direct-removal",spawned:true,destroyed:true,hp:0});
    }
    expect(r.shots.map(s=>[s.source,s.name])).toEqual(mode==="direct-removal"?[]:[[r.actorId,"Probe"]]);
    if(mode==="flammable")expect(r.flags.flammable).toBe("yes");
    if(mode==="malformed-crumble")expect(r.flags.crumble).toBe("Ycustom");
    if(mode==="malformed-flammable")expect(r.flags.flammable).toBe("ambiguous");
    if(mode==="repeated-crumble")expect(r.flags.crumble).toEqual(["no","yes"]);
    if(mode==="repeated-flammable")expect(r.flags.flammable).toEqual(["no","yes"]);
    expect(r.nonspatial).toEqual([]);
    expect(r.spatial).toEqual(mode==="ordinary"?["Blue","Amber"].map(listener=>({listener,id:"AuthoredTerrainDestroyed",
        point:r.before.point,tick:r.deaths[0].tick,owner:null})):[]);
    if(mode==="ordinary"){
        const without=run("unset");
        expect({before:r.before,after:r.after,shots:r.shots,deaths:r.deaths}).toEqual({before:without.before,after:without.after,shots:without.shots,deaths:without.deaths});
    }
},30000);
