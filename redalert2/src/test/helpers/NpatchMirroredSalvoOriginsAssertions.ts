import assert from "node:assert/strict";
import type {MirroredSalvoCase,runMirroredSalvoOrigins} from "./NpatchMirroredSalvoOrigins";
export const mirroredSalvoCases:MirroredSalvoCase[]=[
    {facing:"east"},{facing:"west"},{facing:"north"},{facing:"south"},
    {facing:"east",stock:true},{facing:"west",stock:true},
    {facing:"east",burst:2},{facing:"west",burst:2},
    {facing:"east",land:true},{facing:"west",land:true},
    {facing:"north",zero:true},{facing:"south",negative:true}
];
type Result=ReturnType<typeof runMirroredSalvoOrigins>;

export function assertMirroredSalvoOrigins(cfg:MirroredSalvoCase,r:Result,detached:Result,requirePixels=false){
    assert(r.present&&!detached.present);
    assert.deepEqual(r.trace,detached.trace);
    assert.deepEqual(r.ready,detached.ready);
    assert.deepEqual(r.origins,detached.origins);
    assert.deepEqual(r.shots,detached.shots);
    assert.deepEqual(r.removals,detached.removals);
    assert.deepEqual(detached.visuals,[]);assert.deepEqual(detached.retired,[]);
    const count=2*(cfg.burst??4);
    assert.equal(r.origins.length,count);
    assert.equal(r.visuals.length,count);
    assert.equal(r.shots.length,count);
    assert.equal(r.removals.length,count);
    assert.equal(new Set(r.origins.map(o=>o.id)).size,count);
    assert.deepEqual(r.shots,r.origins.map(o=>({tick:o.tick,weapon:o.weapon})));
    assert.deepEqual(r.removals.map(o=>o.id).sort((a,b)=>a-b),r.origins.map(o=>o.id).sort((a,b)=>a-b));
    assert.equal(r.ready.sourceZone,cfg.land?r.groundZone:r.waterZone);
    assert.equal(r.ready.zone,cfg.land?r.groundZone:r.airZone);
    assert.equal(r.ready.target[1],cfg.land?0:400);
    assert(r.trace.every(s=>s.sourceZone===r.ready.sourceZone));
    const facing={east:270,west:90,north:0,south:180}[cfg.facing];
    const f={east:[56,32,0],west:[-56,32,0],north:[0,32,-56],south:[0,32,56]}[cfg.facing];
    const side={east:[0,0,1],west:[0,0,-1],north:[1,0,0],south:[-1,0,0]}[cfg.facing];
    const actualLateral=cfg.zero?0:cfg.negative?-40:40;
    const relative:number[][]=[];
    for(const [i,o] of r.origins.entries()){
        assert.equal(o.targetId,r.target);
        assert.equal(o.weapon,"ProbeDisplay");
        assert.equal(o.targetZone,cfg.land?r.groundZone:r.airZone);
        assert.equal(o.targetHeight,cfg.land?0:400);
        assert.equal(o.air,!cfg.land);assert.equal(o.ground,!!cfg.land);
        assert.equal(o.facing,facing);assert.equal(o.turret,facing);assert.equal(o.ownerFacing,facing);
        assert.deepEqual(o.source,r.ready.source);
        const delta=o.origin.map((v:number,k:number)=>v-o.source[k]);
        const expected=f.map((v,k)=>v+side[k]*actualLateral*(i%2===0?1:-1));
        assert(delta.every((v:number,k:number)=>Math.abs(v-expected[k])<1e-8));
        relative.push(delta);
        const vis=r.visuals[i];
        assert.equal(vis.id,o.id);assert.equal(vis.tick,o.tick);
        assert.deepEqual(vis.root,o.origin);assert.deepEqual(vis.position,o.origin);
        assert.equal(vis.label,"projectile_ProbePiece");assert.equal(vis.art,"probepiece");assert.equal(vis.meshCount,1);
        assert.equal(vis.frames,32);assert(vis.vertices>0);
        if(requirePixels)assert(vis.pixels>0,"Actual authored projectile mesh did not rasterize");
        const removed=r.removals.find(w=>w.id===o.id);
        assert(removed&&removed.tick>o.tick);
    }
    for(let start=0;start<count;start+=r.burst){
        const salvo=relative.slice(start,start+r.burst);
        const sideCounts=salvo.map(p=>p.reduce((sum,x,k)=>sum+(x-f[k])*side[k],0));
        if(cfg.zero)assert(sideCounts.every(v=>Math.abs(v)<1e-8));
        else{
            assert.equal(sideCounts.filter(v=>v>0).length,r.burst/2);
            assert.equal(sideCounts.filter(v=>v<0).length,r.burst/2);
        }
        for(let i=0;i<salvo.length;i+=2){
            assert(salvo[i].every((v,k)=>Math.abs((v+salvo[i+1][k])/2-f[k])<1e-8));
        }
    }
    assert.deepEqual(r.retired,r.origins.map(o=>o.id));
    const last=r.trace.at(-1);
    assert.equal(last.hp,1000-count);
    assert.equal(last.removals,count);
    assert.equal(last.weapon.burstsLeft,0);
}
