import {beamFlh,visualOrigin,type BeamCase} from "./NpatchBeamMetadataCases";
import type {beamMetadataBattle} from "./NpatchBeamMetadata";
type Result=ReturnType<typeof beamMetadataBattle>;

export function verifyBeamMetadata(c:BeamCase,r:Result,eq:(a:unknown,b:unknown)=>void){
    const slot=c.slot,primary=slot==="primary",elite=slot==="elite-secondary";
    const prefix=primary?"First":elite?"Elite":"Second",damage=primary?9:elite?24:20,applied=primary?9:elite?18:10;
    const meta={weapon:prefix+"Visual",slot:primary?0:1,warhead:prefix+"WH",damage,verses:primary?1:elite ? .75 : .5,
        projectile:prefix+"Inviso",style:c.style};
    eq(r.trace.length,80);eq(r.source,3);eq(r.target,2);
    eq(r.hp,200-applied);eq(r.emissions.length,1);eq(r.presentation.length,1);
    const shot=r.emissions[0];
    eq({tick:shot.tick,id:shot.id,source:shot.source,target:shot.target,rank:shot.rank,
        actualProjectile:shot.actualProjectile,sameSlot:shot.sameSlot,sourcePos:shot.sourcePos,destination:shot.destination},{
        tick:28,id:6,source:3,target:2,rank:elite?2:0,actualProjectile:meta.projectile,sameSlot:true,
        sourcePos:[5760,0,5760],destination:[7040,0,5760]});
    eq(r.fires,[{tick:28,source:3,sameEmittedWeapon:true,...meta}]);
    eq(r.hits,[{tick:28,attacker:3,owner:"Blue",sameEmittedWeapon:true,applied,prev:100,health:(200-applied)/2,...meta}]);
    eq(r.detonations,[{tick:28,source:3,owner:"Blue",warhead:meta.warhead,sameEmittedWarhead:true}]);
    eq(Object.fromEntries(Object.keys(meta).map(k=>[k,shot[k]])),meta);
    // Independent authored visual origin oracle, not a duplicate of the
    // selected weapon object's stored FLH or mesh positions.
    const [forward,lateral,height]=beamFlh[slot],angle=Math.floor(shot.facing)*Math.PI/180;
    const wanted=[shot.sourcePos[0]+lateral*Math.cos(angle)-forward*Math.sin(angle),
        shot.sourcePos[1]+height,shot.sourcePos[2]-lateral*Math.sin(angle)-forward*Math.cos(angle)];
    eq(shot.origin.every((v,i)=>Math.abs(v-wanted[i])<.75),true);
    const visual=r.presentation[0].visual;
    eq(visual.length,1);eq(visual[0].name,c.style==="laser"?"fx_laser":c.style==="radbeam"?"fx_radbeam":"fx_tesla");
    const expectedStart=visualOrigin(wanted,c),actualStart=visualOrigin(shot.origin,c);
    eq(visual[0].geometry.length,c.style==="bolt"?3:1);
    for(const geom of visual[0].geometry){
        eq(geom.start.every((v,i)=>Math.abs(v-expectedStart[i])<.76),true);
        eq(geom.start.every((v,i)=>Math.abs(v-actualStart[i])<.002),true);
        const delta=Math.hypot(...geom.end.map((v,i)=>v-shot.destination[i]));
        // Existing rad-beam geometry discretizes into segments, so its
        // terminal vertex can be slightly short. B14 scopes the origin.
        eq(delta<(c.style==="radbeam"?18:.002),true);
        eq(c.style==="laser"?geom.points===4:c.style==="bolt"?geom.points===10:geom.points>2,true);
    }
}

export function compareBeamGameplay(actual:Result,plain:Result,eq:(a:unknown,b:unknown)=>void){
    for(const k of ["trace","fires","hits","detonations","emissions","hp"] as const)eq(actual[k],plain[k]);
}
