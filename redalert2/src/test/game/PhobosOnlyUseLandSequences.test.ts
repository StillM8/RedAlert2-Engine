import {expect,test} from "bun:test";
import {SequenceType as Seq} from "@/game/art/SequenceType";
import {runPassengerShoreline,type LandSequenceProbe} from "../helpers/NpatchPassengerShoreline";

const run=(probe:LandSequenceProbe)=>runPassengerShoreline("none",true,true,probe);
const frames=new Map([[Seq.Ready,0],[Seq.Guard,1],[Seq.Walk,2],[Seq.Swim,3],[Seq.Tread,4],
    [Seq.Idle1,5],[Seq.Idle2,6],[Seq.WetIdle1,7],[Seq.WetIdle2,8],[Seq.FireUp,9],[Seq.WetAttack,10]]);
const groundStill=[Seq.Ready,Seq.Guard,Seq.Idle1,Seq.Idle2],waterStill=[Seq.Tread,Seq.WetIdle1,Seq.WetIdle2];
function verify(a:ReturnType<typeof run>,landOnly:boolean,missingWalk=false){
    const r=a.sequenceReport!;
    expect(r.artwork).toMatchObject({rawFrameCount:22,drawableFrameCount:11,shadowPresent:true,pairedShadows:true});
    if(r.artwork?.shadowBuilderFrameCount!==undefined)expect(r.artwork.shadowBuilderFrameCount).toBe(22);
    expect(a.swimmerWet.walker.zone).toBe(a.water);expect(a.swimmerDry.walker.zone).toBe(a.ground);
    expect(a.swimmerWet.walker.rendered&&a.swimmerDry.walker.rendered).toBe(true);
    const waterMove=r.sequences.filter(x=>x.phase==="into-water"&&x.zone===a.water&&x.moving);
    const landMove=r.sequences.filter(x=>(x.phase==="into-water"||x.phase==="onto-land")&&x.zone===a.ground&&x.moving);
    const allowedWalk=missingWalk?[Seq.Guard,Seq.Ready]:[Seq.Walk];
    expect(waterMove.length).toBeGreaterThan(0);expect(landMove.length).toBeGreaterThan(0);
    const assertFrames=(rows:typeof waterMove,allowed:Seq[])=>{
        expect(rows.length).toBeGreaterThan(0);
        expect(rows.every(x=>allowed.includes(x.sequence!)&&x.startFrame===frames.get(x.sequence!)&&x.frame===x.startFrame)).toBe(true);
    };
    assertFrames(waterMove,landOnly?allowedWalk:[Seq.Swim]);assertFrames(landMove,allowedWalk);
    expect(r.settled.map(x=>x.zone)).toEqual([a.water,a.ground]);
    assertFrames([r.settled[0]],landOnly?groundStill:waterStill);assertFrames([r.settled[1]],groundStill);
    expect(r.idle.map(x=>x.zone)).toEqual([a.water,a.ground]);
    expect((landOnly?[Seq.Idle1,Seq.Idle2]:[Seq.WetIdle1,Seq.WetIdle2]).includes(r.idle[0].sequence)).toBe(true);
    expect([Seq.Idle1,Seq.Idle2]).toContain(r.idle[1].sequence);
    expect(r.idle.every(x=>x.startFrame===frames.get(x.sequence))).toBe(true);
    expect(r.fire.map(x=>x.zone)).toEqual([a.water,a.ground]);
    expect(r.fire.every(x=>x.shots>0)).toBe(true);
    assertFrames(r.fire[0].rows,[landOnly?Seq.FireUp:Seq.WetAttack]);assertFrames(r.fire[1].rows,[Seq.FireUp]);
    expect(r.shots).toBeGreaterThanOrEqual(2);
    const walker=a.initial.walker.id,rider=a.initial.rider.id;
    expect(a.calls.map(c=>[c.object,c.name])).toEqual([[walker,"ProbeEnter"],[walker,"ProbeLeave"],[rider,"ProbeEnter"],[rider,"ProbeLeave"]]);
    expect(a.calls.every(c=>c.owner==="Blue"&&c.spawned&&!c.limbo&&c.volume===1&&c.loops===0)).toBe(true);
    expect(a.events.map(e=>e.event)).toEqual(["enter","leave"]);
    expect(a.lifetimes.filter(x=>x.id===rider)).toHaveLength(2);
}

test("selected Phobos art flag uses actual land frames for living water move still and fire",()=>{
    const a=run({tag:"yes"});expect(a.sequenceReport!.edition).toBe("0.4.0.2");expect(a.sequenceReport!.flag).toBe(true);verify(a,true);
});

test("selected absent false and malformed infantry art flags keep actual swim sequences",()=>{
    for(const tag of [undefined,"no","bad"]){const a=run({tag});expect(a.sequenceReport!.flag).toBe(false);verify(a,false);}
});

test("stock profile and wrong rules section keep actual swimming sequences",()=>{
    const stock=run({tag:"yes",stock:true});expect(stock.sequenceReport!.edition).toBe("none");verify(stock,false);
    const wrong=run({wrongRules:true});expect(wrong.sequenceReport!.flag).toBe(false);verify(wrong,false);
});

test("selected missing land walk uses ordinary land fallback without leaking swim frames",()=>{
    const a=run({tag:"yes",missingLandMove:true});verify(a,true,true);
});

test("selected living sequence override keeps real shoreline cue lifecycle and world hashes unchanged",()=>{
    const a=run({tag:"yes"}),b=run({tag:"no"});
    verify(a,true);verify(b,false);
    expect(a.rows).toEqual(b.rows);expect(a.calls).toEqual(b.calls);expect(a.events).toEqual(b.events);expect(a.lifetimes).toEqual(b.lifetimes);
    expect(a.sequenceReport!.shots).toBe(b.sequenceReport!.shots);
});
