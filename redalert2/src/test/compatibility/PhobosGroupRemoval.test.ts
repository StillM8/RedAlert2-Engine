import {expect,test} from "bun:test";
import {createHash} from "node:crypto";
import {IniFile} from "@/data/IniFile";
import {NotifyTick} from "@/game/gameobject/trait/interface/NotifyTick";
import {PhobosInnateEffects} from "@/extensions/phobos/InnateEffects";
import {Replay} from "@/network/gamestate/Replay";
import {externalScenario,type ExternalConfig} from "@/test/helpers/PhobosExternalScenario";
const config:ExternalConfig={cumulative:{max:2,rof:5,duration:18,minRemove:2,maxRemove:1},
    groups:{listed:"Stress,Shared",remove:"Stress,Shared"}};
function prepare(g:ReturnType<typeof externalScenario>){g.mark();g.step(15);g.stop(0);g.mark(1);g.step(5);}
test("group-only clearing player shot traverses duplicate cumulative type entries, not unique names; exact cold continuation",()=>{
    const g=externalScenario(config);let h:ReturnType<typeof externalScenario>|undefined;try{
        prepare(g);const boundary=g.state();expect(boundary.hp).toBe(3820);
        expect(boundary.phase.external.map((e:any)=>e.invoker)).toEqual([g.markers[0].id,g.markers[0].id,g.markers[1].id]);
        const r=new Replay();r.unserialize(g.snapshot());h=externalScenario(config,r);h.step(20);expect(h.state()).toEqual(boundary);
        g.stop(1);h.stop(1);g.clean();h.clean();
        for(let i=0;i<22;i++){g.step();h.step();expect(h.state()).toEqual(g.state());if(i===0){
            expect(h.state().hp).toBe(3804);expect(h.state().phase.external.map((e:any)=>e.invoker)).toEqual([h.markers[1].id]);
        }}
        expect(h.state().phase.times).toHaveLength(0);
    }finally{g.dispose();h?.dispose();}
},30000);
test("exact case-sensitive labels, unknown group, and stock control on actual clearing weapon",()=>{
    for(const [cfg,remaining,hp] of [
        [{...config,groups:{listed:"Stress,Shared",remove:"stress,shared"}},3,3756],
        [{...config,groups:{listed:"Stress,Shared",remove:"Unknown"}},3,3756],
        [{...config,edition:"none"},0,3952],
    ] as const){
        const g=externalScenario(cfg);try{prepare(g);g.stop(1);g.clean();g.step();expect(g.state().hp).toBe(hp);
            expect(g.state().phase?.times?.length??0).toBe(remaining);
        }finally{g.dispose();}
    }
},30000);
function catalog(){
    return new PhobosInnateEffects(new IniFile(`[AttachEffectTypes]
0=X
1=Y
2=Z
3=Innate
4=Bad
[X]
Duration=-1
Cumulative=yes
FirepowerMultiplier=2
Groups=Shared,Red
[Y]
Duration=-1
Cumulative=yes
FirepowerMultiplier=3
Groups=Shared,Blue
[Z]
Duration=-1
FirepowerMultiplier=5
Groups=Other
[Innate]
Duration=-1
FirepowerMultiplier=7
Groups=Innate,Shared
[Bad]
Duration=-1
FirepowerMultiplier=50
Groups=Shared
DiscardOn=move
[Warheads]
0=Mix
1=GroupOnly
2=Both
3=AddAndRemove
4=Unknown
5=RemoveInnate
6=Malformed
7=Single
8=Overlap
[Mix]
AttachEffect.AttachTypes=X,Y,X,Y,Z
[GroupOnly]
AttachEffect.RemoveGroups=Shared
AttachEffect.CumulativeRemoveMaxCounts=1,2,1
AttachEffect.CumulativeRemoveMinCounts=2,2,1
[Both]
AttachEffect.RemoveTypes=X
AttachEffect.RemoveGroups=Shared
AttachEffect.CumulativeRemoveMaxCounts=1,2
AttachEffect.CumulativeRemoveMinCounts=1,2
[AddAndRemove]
AttachEffect.AttachTypes=X,Y,Z
AttachEffect.RemoveTypes=Y
AttachEffect.RemoveGroups=Red
[Unknown]
AttachEffect.RemoveGroups=shared
[RemoveInnate]
AttachEffect.RemoveGroups=Innate
[Malformed]
AttachEffect.RemoveGroups=Shared
AttachEffect.CumulativeRemoveMinCounts=no
[Single]
AttachEffect.AttachTypes=X,X,X
[Overlap]
AttachEffect.RemoveGroups=Red,Shared
AttachEffect.CumulativeRemoveMinCounts=1,2,99
AttachEffect.CumulativeRemoveMaxCounts=1
[U]
Name=Unit
[V]
AttachEffect.AttachTypes=Innate
[W]
AttachEffect.AttachTypes=Innate
AttachEffect.RecreationDelays=2
`));
}
const shooter={id:123,isTechno:()=>true};
const unit={isSpawned:true};
test("group pass snapshots matching attachment order, reuses last bound and restarts bounds after explicit removals",()=>{
    const c=catalog();const a=c.create("U")!,b=c.create("U")!,d=c.create("U")!;
    for(const t of [a,b,d])t.applyWarhead(c.warhead("Mix")!,"none",shooter);
    expect(a.captureState().times.map(t=>t.name)).toEqual(["X","Y","X","Y","Z"]);
    a.applyWarhead(c.warhead("GroupOnly")!,"none",shooter);
    // X first -> one removed; Y second -> both; X third -> remaining one.
    expect(a.captureState().times.map(t=>t.name)).toEqual(["Z"]);expect(a.getFirepower()).toBe(5);
    b.applyWarhead(c.warhead("Both")!,"none",shooter);
    // Explicit X removes oldest once. Group snapshot [Y,X,Y]; group
    // index zero restarts at 1,1, leaving the X plus one Y untouched by
    // the later repeated min=2 guards.
    expect(b.captureState().times.map(t=>t.name)).toEqual(["X","Y","Z"]);
    const before=d.captureState();d.applyWarhead(c.warhead("Unknown")!,"none",shooter);expect(d.captureState()).toEqual(before);
    expect(c.warhead("Malformed")).toBeUndefined();expect(c.diagnostics.some(s=>s.includes("Bad: unsupported"))).toBe(true);
});
test("attach then explicit removal then group-only removal; group aliases match each slot once",()=>{
    const c=catalog(),g=c.create("U")!,overlap=c.create("U")!;
    g.applyWarhead(c.warhead("AddAndRemove")!,"none",shooter);expect(g.captureState().times.map(t=>t.name)).toEqual(["Z"]);
    // Native group matcher returns once per attachment even if more than
    // one group ID matches. X matches both Red and Shared but the second
    // count-list index must still address Y, not a duplicate X label.
    overlap.applyWarhead(c.warhead("Mix")!,"none",shooter);
    overlap.applyWarhead(c.warhead("Overlap")!,"none",shooter);
    expect(overlap.captureState().times.map(t=>t.name)).toEqual(["X","Y","Z"]);
    const s=c.create("U")!;s.applyWarhead(c.warhead("Single")!,"none",shooter);
    s.applyWarhead(c.warhead("GroupOnly")!,"iron",shooter);expect(s.captureState().times).toHaveLength(0);
});
test("group removal permits checkpoint provenance for detached innate and delayed recreation; immunity only blocks attachment",()=>{
    const c=catalog(),v=c.create("V")!,w=c.create("W")!;
    v.applyWarhead(c.warhead("RemoveInnate")!,"iron",shooter);expect(v.getFirepower()).toBe(1);
    const vv=c.create("V")!;vv.restoreState(v.captureState());expect(vv.captureState()).toEqual(v.captureState());
    w.applyWarhead(c.warhead("RemoveInnate")!,"force",shooter);expect(w.getFirepower()).toBe(1);
    const ww=c.create("W")!;ww.restoreState(w.captureState());
    const phases:number[]=[];for(let i=0;i<5;i++){phases.push(w.getFirepower());w[NotifyTick.onTick](unit);ww[NotifyTick.onTick](unit);expect(ww.captureState()).toEqual(w.captureState());}
    expect(phases).toEqual([1,1,1,7,7]);
});


test("480 authored group/type traversal cases match the SHA-verified pinned C++ stat-only reference digest",()=>{
    // Reference digest obtained by compiling the exact group matcher,
    // Detach/DetachByGroups/DetachTypes/RemoveAllOfType and cumulative-count
    // bodies from v0.4.0.2 with independent minimal data-only stubs.
    const layouts=["XYXYZ","YXXYZ","XXZ","YZYX","Z"],groups=[["Shared"],["shared"],["Red","Shared"],["Other","Blue"]],
        mins=[[],[2],[1,2,99],[-1,0,2]],maxs=[[],[1],[2,1]],rows:string[]=[];
    for(const layout of layouts)for(const group of groups)for(const min of mins)for(const max of maxs)for(const direct of [false,true]){
        const c=new PhobosInnateEffects(new IniFile(`[AttachEffectTypes]\n0=X\n1=Y\n2=Z
[X]
Duration=-1
Cumulative=yes
Groups=Shared,Red
[Y]
Duration=-1
Cumulative=yes
Groups=Shared,Blue
[Z]
Duration=-1
Groups=Other
[Warheads]
0=A
1=R
[A]
AttachEffect.AttachTypes=${[...layout].join(",")}
[R]
AttachEffect.RemoveTypes=${direct?"X":""}
AttachEffect.RemoveGroups=${group.join(",")}
AttachEffect.CumulativeRemoveMinCounts=${min.join(",")}
AttachEffect.CumulativeRemoveMaxCounts=${max.join(",")}
[U]
Name=Unit`));
        const t=c.create("U")!;t.applyWarhead(c.warhead("A")!,"none");t.applyWarhead(c.warhead("R")!,"none");
        rows.push(t.captureState().times.map(x=>x.name).join(""));
    }
    expect(rows).toHaveLength(480);
    expect(createHash("sha256").update(rows.join("\n")+"\n").digest("hex")).toBe("472bb0e07d80fb6377a0d463b71ccfec3a33adfb690470ba4cb71dfb854be08c");
});
