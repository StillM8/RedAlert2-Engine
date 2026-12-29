import {expect,test} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {NotifyTick} from "@/game/gameobject/trait/interface/NotifyTick";
import {PhobosInnateEffects} from "@/extensions/phobos/InnateEffects";
import {Replay} from "@/network/gamestate/Replay";
import {externalScenario, type ExternalConfig} from "@/test/helpers/PhobosExternalScenario";

const config:ExternalConfig={cumulative:{max:2,rof:5,duration:18,minRemove:3,maxRemove:1}};
test("actual repeated player attacks cap a matching source, admit a distinct invoker over cap, then remove the oldest stack",()=>{
    const g=externalScenario(config);try{
        g.mark();let hp=4000;const hits:number[][]=[];const rows:any[]=[];
        for(let i=0;i<42;i++){
            if(i===15){g.stop(0);g.mark(1);}
            if(i===20){g.stop(1);g.clean();}
            g.step();const s=g.state();if(s.hp!==hp)hits.push([s.t,hp-s.hp]);hp=s.hp;rows[s.t]=s.phase;
        }
        expect(hits).toEqual([[1,20],[6,40],[11,40],[16,80],[21,32]]);
        expect(rows[6].times.map((t:any)=>t.duration)).toEqual([13,18]);
        expect(rows[11].times.map((t:any)=>t.duration)).toEqual([18,13]);
        expect(rows[16].external.map((e:any)=>e.invoker)).toEqual([g.markers[0].id,g.markers[0].id,g.markers[1].id]);
        expect(rows[21].times.map((t:any)=>t.duration)).toEqual([3,13]);
        expect(rows[21].external.map((e:any)=>e.invoker)).toEqual([g.markers[0].id,g.markers[1].id]);
        expect(rows[24].times).toHaveLength(1);expect(rows[34].times).toHaveLength(0);
    }finally{g.dispose();}
},30000);

test("both mid-attack and distinct-invoker binary checkpoints preserve exact future renewal, removal, expiry and hashes",()=>{
    const g=externalScenario(config);let h:ReturnType<typeof externalScenario>|undefined,k:ReturnType<typeof externalScenario>|undefined;
    function restore(){const r=new Replay();r.unserialize(g.snapshot());const other=externalScenario(config,r);other.step(g.game.currentTick);expect(other.state()).toEqual(g.state());return other;}
    try{g.mark();g.step(7);h=restore();
        for(let i=7;i<42;i++){
            if(i===15){for(const run of [g,h]){run.stop(0);run.mark(1);}}
            if(i===20){k=restore();for(const run of [g,h,k]){run.stop(1);run.clean();}}
            g.step();h.step();expect(h.state()).toEqual(g.state());if(k){k.step();expect(k.state()).toEqual(g.state());}
        }
        expect(g.state().hp).toBe(3788);
    }finally{g.dispose();h?.dispose();k?.dispose();}
},30000);

test("stock profile remains unstacked and explicit all-source refresh caps across distinct attackers",()=>{
    const stock=externalScenario({...config,edition:"none"});
    const global=externalScenario({cumulative:{...config.cumulative!,sameSource:false,all:true}});
    try{
        for(const g of [stock,global]){g.mark();g.step(15);g.stop(0);g.mark(1);g.step(1);}
        expect(stock.state().hp).toBe(3960);expect(stock.state().phase).toBeNull();
        expect(global.state().hp).toBe(3860);
        expect(global.state().phase.times.map((t:any)=>t.duration)).toEqual([18,18]);
        expect(global.state().phase.external.map((e:any)=>e.invoker)).toEqual([global.markers[0].id,global.markers[0].id]);
    }finally{stock.dispose();global.dispose();}
});

function catalog(cap=2,extra=""){
    return new PhobosInnateEffects(new IniFile(`[AttachEffectTypes]
0=Stack
1=Other
[Stack]
Duration=10
Cumulative=yes
Cumulative.MaxCount=${cap}
FirepowerMultiplier=2
ArmorMultiplier=2
[Other]
Duration=-1
Cumulative=yes
FirepowerMultiplier=3
[Warheads]
0=Mark
1=Alt
2=Forever
3=RefreshAll
4=GuardedRemove
5=Clear
6=AddBoth
7=ClearBoth
8=OnlyOnAttach
[Mark]
AttachEffect.AttachTypes=Stack
${extra}
[Alt]
AttachEffect.AttachTypes=Stack
AttachEffect.DurationOverrides=7
[Forever]
AttachEffect.AttachTypes=Stack
AttachEffect.DurationOverrides=-1
[RefreshAll]
AttachEffect.AttachTypes=Stack
AttachEffect.CumulativeRefreshSameSourceOnly=no
AttachEffect.CumulativeRefreshAll=yes
AttachEffect.DurationOverrides=15
[GuardedRemove]
AttachEffect.RemoveTypes=Stack
AttachEffect.CumulativeRemoveMinCounts=3
AttachEffect.CumulativeRemoveMaxCounts=1
[Clear]
AttachEffect.RemoveTypes=Stack
AttachEffect.CumulativeRemoveMaxCounts=0
[AddBoth]
AttachEffect.AttachTypes=Stack,Other,Other
AttachEffect.DurationOverrides=3
[ClearBoth]
AttachEffect.RemoveTypes=Stack,Other
AttachEffect.CumulativeRemoveMaxCounts=1
[OnlyOnAttach]
AttachEffect.AttachTypes=Stack
AttachEffect.CumulativeRefreshAll.OnAttach=yes
[U]
Name=Unit
[V]
AttachEffect.AttachTypes=Stack
`));
}
const shooter=(id:number)=>({id,isDestroyed:false,isDisposed:false,isTechno:()=>true});
test("refresh-all-on-attach is conditional, source matching is warhead AND invoker, caps zero/negative retain pinned semantics",()=>{
    const a=shooter(1),b=shooter(2);
    const unit={isSpawned:true};
    const c=catalog(3,"AttachEffect.CumulativeRefreshAll=yes\nAttachEffect.CumulativeRefreshAll.OnAttach=yes");
    const t=c.create("U")!;const apply=(name:string,source=a)=>t.applyWarhead(c.warhead(name)!,"none",source);
    apply("Mark");t[NotifyTick.onTick](unit);apply("Mark");expect(t.captureState().times.map(s=>s.duration)).toEqual([10,10]);
    t[NotifyTick.onTick](unit);apply("Mark",b);expect(t.captureState().times.map(s=>s.duration)).toEqual([9,9,10]);
    apply("Alt",a);expect(t.captureState().external!.map(s=>[s.source,s.invoker])).toEqual([["mark",1],["mark",1],["mark",2],["alt",1]]);
    t[NotifyTick.onTick](unit);apply("Mark");expect(t.captureState().times.map(s=>s.duration)).toEqual([10,10,9,6]);
    expect(t.getFirepower()).toBe(16);expect(t.adjustArmor(32,"arbitrary")).toBe(2);
    apply("RefreshAll");expect(t.captureState().times.map(s=>s.duration)).toEqual([15,15,15,15]);
    t.applyWarhead(c.warhead("GuardedRemove")!,"iron",b);expect(t.captureState().external!.map(s=>s.invoker)).toEqual([1,2,1]);
    t.applyWarhead(c.warhead("Clear")!,"none",a);expect(t.captureState().times).toHaveLength(0);
    for(const [cap,want] of [[0,1],[-1,3],[-2,3]]){
        const cs=catalog(cap),u=cs.create("U")!;for(let i=0;i<3;i++)u.applyWarhead(cs.warhead("Mark")!,"none",a);
        expect(u.captureState().times).toHaveLength(want);
    }
    const plain=catalog(3),p=plain.create("U")!;
    p.applyWarhead(plain.warhead("OnlyOnAttach")!,"none",a);p[NotifyTick.onTick](unit);p.applyWarhead(plain.warhead("OnlyOnAttach")!,"none",a);
    expect(p.captureState().times.map(s=>s.duration)).toEqual([9,10]);
});

test("minimum count, ordered last-value expansion, signed indefinite shortest renewal, and unsupported innate controls",()=>{
    const c=catalog(2),a=shooter(1),t=c.create("U")!,unit={isSpawned:true};
    const apply=(name:string)=>t.applyWarhead(c.warhead(name)!,"none",a);
    apply("Forever");apply("Mark");apply("GuardedRemove");expect(t.captureState().times.map(s=>s.duration)).toEqual([-1,10]);
    // The global override compares signed remaining durations; -1 is least.
    const d=catalog(2,"AttachEffect.CumulativeRefreshSameSourceOnly=no\nAttachEffect.DurationOverrides=10");
    const u=d.create("U")!;u.applyWarhead(d.warhead("Forever")!,"none",a);u.applyWarhead(d.warhead("Alt")!,"none",a);
    u.applyWarhead(d.warhead("Mark")!,"none",a);expect(u.captureState().times.map(s=>s.duration)).toEqual([10,7]);
    apply("AddBoth");expect(t.captureState().external!.map(s=>s.original)).toEqual([-1,10,3,3,3]);
    apply("ClearBoth");expect(t.captureState().external!.map(s=>s.name)).toEqual(["Stack","Stack","Other"]);
    for(let i=0;i<12;i++)t[NotifyTick.onTick](unit);expect(t.captureState().times).toHaveLength(0);
    const v=c.create("V")!;v.applyWarhead(c.warhead("Mark")!,"none",a);expect(v.getFirepower()).toBe(1);
    expect(c.diagnostics).toContain("V: cumulative innate effect Stack unsupported");
});

test("cumulative checkpoints validate source+duration provenance and live invoker; dead invokers become null not new identities",()=>{
    const c=catalog(),a=shooter(1),b=shooter(2);
    const t=c.create("U")!;t.applyWarhead(c.warhead("Mark")!,"none",a);t.applyWarhead(c.warhead("Alt")!,"none",b);
    const hashControl=c.create("U")!;hashControl.applyWarhead(c.warhead("Mark")!,"none",b);hashControl.applyWarhead(c.warhead("Alt")!,"none",a);
    expect(hashControl.captureState().times).toEqual(t.captureState().times);expect(hashControl.getHash()).not.toBe(t.getHash());
    const saved=t.captureState(),copy=c.create("U")!,context={resolveObjectById:(id:number)=>[a,b].find(x=>x.id===id)};
    copy.restoreState(saved,context);expect(copy.captureState()).toEqual(saved);expect(copy.getHash()).toBe(t.getHash());
    for(const change of [(s:any)=>s.external[0].source="clear",(s:any)=>s.external[0].source="alt",(s:any)=>delete s.external[0].invoker,
        (s:any)=>s.external[0].invoker=999,(s:any)=>s.external[0].original=7]){
        const bad=structuredClone(saved);change(bad);expect(()=>copy.restoreState(bad,context)).toThrow();expect(copy.captureState()).toEqual(saved);
    }
    a.isDestroyed=true;expect(t.captureState().external![0].invoker).toBeNull();
    const dead=t.captureState();copy.restoreState(dead,context);expect(copy.getHash()).toBe(t.getHash());
    t.applyWarhead(c.warhead("Mark")!,"none",null);copy.applyWarhead(c.warhead("Mark")!,"none",null);
    expect(copy.captureState()).toEqual(t.captureState());expect(t.captureState().times).toHaveLength(2);
    const unchanged=t.captureState();t.applyWarhead(c.warhead("Mark")!,"iron",b);expect(t.captureState()).toEqual(unchanged);
    const limbo=shooter(3);t.applyWarhead(c.warhead("Mark")!,"none",limbo);
    expect(t.captureState().external!.at(-1)!.invoker).toBe(3);expect(t.captureState().times).toHaveLength(3);
});

test("real invoker destruction preserves its finite effects but nulls source pointers across a binary reload",()=>{
    const deathConfig={...config,killFirstAtSecond:true};
    const g=externalScenario(deathConfig);let h:ReturnType<typeof externalScenario>|undefined;
    try{
        g.mark();g.step(7);g.stop(0);
        while(!g.markers[0].isDestroyed&&g.game.currentTick<18)g.step();
        expect(g.markers[0].isDestroyed).toBe(true);
        g.step(); // Drain deterministic same-frame death events before taking the checkpoint.
        expect(g.state().phase.external.map((e:any)=>e.invoker)).toEqual([null,null]);
        const r=new Replay();r.unserialize(g.snapshot());h=externalScenario(deathConfig,r);h.step(g.game.currentTick);
        expect(h.state()).toEqual(g.state());
        // Both scenario helpers retain their original object-list order.
        g.mark(1);h.mark(1);for(let i=0;i<24;i++){g.step();h.step();expect(h.state()).toEqual(g.state());}
    }finally{g.dispose();h?.dispose();}
},30000);
