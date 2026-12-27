import {expect,test} from "bun:test";
import {createHash} from "node:crypto";
import {IniFile} from "@/data/IniFile";
import {AttackState} from "@/game/gameobject/trait/AttackTrait";
import {NotifyTick} from "@/game/gameobject/trait/interface/NotifyTick";
import {PhobosInnateEffects} from "@/extensions/phobos/InnateEffects";
import {Replay} from "@/network/gamestate/Replay";
import {weaponFilterScenario} from "@/test/helpers/PhobosWeaponFilterScenario";

test("a real ongoing order uses secondary until marked, selects eligible primary, and returns to secondary at expiry",()=>{
    const g=weaponFilterScenario();let h:ReturnType<typeof weaponFilterScenario>|undefined;
    try{
        g.shoot();const rows:any[]=[];let previous=4000;const hits:number[][]=[];
        for(let i=0;i<31;i++){
            if(i===5)g.mark();
            if(i===10){const r=new Replay();r.unserialize(g.snapshot());h=weaponFilterScenario({},r);h.step(10);expect(h.state()).toEqual(g.state());}
            g.step();h?.step();const s=g.state();if(h)expect(h.state()).toEqual(s);rows[s.t]=s;
            if(previous!==s.hp)hits.push([s.t,previous-s.hp]);previous=s.hp;
        }
        expect(rows[1].weapon).toBe("Probe");expect(rows[7].weapon).toBe("Strike");
        expect(rows[18].weapon).toBe("Probe");expect(rows[18].phase.times).toHaveLength(0);
        expect(hits).toEqual([[1,3],[5,3],[6,1],[9,20],[13,20],[17,20],[21,3],[25,3],[29,3]]);
    }finally{g.dispose();h?.dispose();}
},30000);

test("disallowed group swaps the same real order the opposite way; stock edition does not filter",()=>{
    const disallow=weaponFilterScenario({filter:"AttachEffect.DisallowedGroups=Marked"});
    const stock=weaponFilterScenario({edition:"none"});
    try{
        for(const g of [disallow,stock])g.shoot();
        const hits:number[][]=[];let old=4000;const phases:string[]=[];
        for(let i=0;i<25;i++){
            if(i===5){disallow.mark();stock.mark();}
            disallow.step();stock.step();const s=disallow.state();if(old!==s.hp)hits.push([s.t,old-s.hp]);old=s.hp;phases[s.t]=s.weapon;
        }
        expect(phases[1]).toBe("Strike");expect(phases[7]).toBe("Probe");expect(phases[18]).toBe("Strike");
        expect(hits).toEqual([[1,20],[5,20],[6,1],[9,3],[13,3],[17,3],[21,20],[25,20]]);
        expect(stock.state().hp).toBe(3859);expect(stock.state().phase).toBeNull();expect(stock.state().weapon).toBe("Strike");
    }finally{disallow.dispose();stock.dispose();}
},30000);

test("firer group rather than target controls a normal attack, single gated weapon does not fire an unmarked order",()=>{
    const own=weaponFilterScenario({firerInnate:true,filter:"AttachEffect.RequiredGroups=FirerOnly\nAttachEffect.CheckOnFirer=yes"});
    const target=weaponFilterScenario({firerInnate:true,filter:"AttachEffect.RequiredGroups=FirerOnly"});
    const none=weaponFilterScenario({fallback:false});const armed=weaponFilterScenario({fallback:false});
    try{
        own.shoot();target.shoot();none.shoot();for(const g of [own,target,none])g.step(5);
        expect(own.state().hp).toBe(3960);expect(own.state().weapon).toBe("Strike");
        expect(target.state().hp).toBe(3994);expect(target.state().weapon).toBe("Probe");
        expect(none.state().hp).toBe(4000);expect(none.state().weapon).toBeNull();
        own.step(5);expect(own.state().weapon).toBe("Probe");
        armed.mark();armed.step(2);armed.shoot();armed.step(5);expect(armed.state().hp).toBe(3959);
    }finally{own.dispose();target.dispose();none.dispose();armed.dispose();}
},30000);

test("an authored fire-up cannot complete a now-ineligible shot; cold mid-windup restores fallback and exact continuation",()=>{
    const config={duration:3,fireUp:5},g=weaponFilterScenario(config);let h:ReturnType<typeof weaponFilterScenario>|undefined;
    try{
        g.mark();g.step();g.shoot();g.step(2);
        expect(g.state().weapon).toBe("Strike");expect(g.state().attackState).toBe(AttackState.FireUp);expect(g.state().hp).toBe(3999);
        const r=new Replay();r.unserialize(g.snapshot());h=weaponFilterScenario(config,r);h.step(3);expect(h.state()).toEqual(g.state());
        const deltas:number[]=[];let hp=3999;
        for(let tick=3;tick<22;tick++){g.step();h.step();expect(h.state()).toEqual(g.state());const value=g.state().hp;if(value<hp)deltas.push(hp-value);hp=value;}
        expect(deltas).toEqual([3]);expect(g.state().weapon).toBe("Probe");
    }finally{g.dispose();h?.dispose();}
},30000);

function catalog(){
    return new PhobosInnateEffects(new IniFile(`[AttachEffectTypes]
0=A
1=B
2=Key
3=Bad
[A]
Duration=10
Cumulative=yes
Groups=Shared,Red
[B]
Duration=-1
Cumulative=yes
Groups=Shared,Blue
[Key]
Duration=5
Groups=Key
[Bad]
Duration=10
Groups=Bad
DiscardOn=move
[Warheads]
0=MarkA
1=MarkB
2=Both
3=Different
4=Clear
[MarkA]
AttachEffect.AttachTypes=A
[MarkB]
AttachEffect.AttachTypes=B
[Both]
AttachEffect.AttachTypes=A,B
[Different]
AttachEffect.AttachTypes=A
[Clear]
AttachEffect.RemoveGroups=Shared
[NeedsAll]
AttachEffect.RequiredGroups=Shared,Red
[DeniesAny]
AttachEffect.DisallowedGroups=Shared
[NeedsTwo]
AttachEffect.RequiredGroups=Shared
AttachEffect.RequiredMinCounts=2
AttachEffect.RequiredMaxCounts=3,3
[NeedsPositional]
AttachEffect.RequiredTypes=A,B
AttachEffect.RequiredMinCounts=2,1
AttachEffect.RequiredMaxCounts=2
[MaxZero]
AttachEffect.RequiredGroups=Red
AttachEffect.RequiredMaxCounts=0
[DeniesAtTwo]
AttachEffect.DisallowedGroups=Red
AttachEffect.DisallowedMinCounts=2
AttachEffect.DisallowedMaxCounts=3
[Precedence]
AttachEffect.RequiredGroups=Red
AttachEffect.DisallowedTypes=A
[UnknownGroup]
AttachEffect.RequiredGroups=shared
[Ignore]
AttachEffect.RequiredGroups=Red
AttachEffect.IgnoreFromSameSource=yes
[IgnoreDisallow]
AttachEffect.DisallowedGroups=Red
AttachEffect.IgnoreFromSameSource=yes
[Firer]
AttachEffect.RequiredGroups=Key
AttachEffect.CheckOnFirer=yes
[FirerCounts]
AttachEffect.RequiredTypes=Key
AttachEffect.RequiredMinCounts=99
AttachEffect.RequiredMaxCounts=-1
AttachEffect.CheckOnFirer=yes
[UnqualifiedSource]
AttachEffect.RequiredGroups=Key
AttachEffect.IgnoreFromSameSource=yes
[UnqualifiedCount]
AttachEffect.RequiredGroups=Shared
AttachEffect.RequiredMinCounts=1,2
[UnqualifiedType]
AttachEffect.DisallowedTypes=Ghost
[UnqualifiedGroup]
AttachEffect.DisallowedGroups=Bad
[Malformed]
AttachEffect.RequiredTypes=A
AttachEffect.RequiredMinCounts=banana
[Unit]
Name=Unit
[HasKey]
AttachEffect.AttachTypes=Key
AttachEffect.InitialDelays=2
AttachEffect.Delays=-1
[Blocked]
AttachEffect.AttachTypes=A
`));
}
const object=(id:number,phobosInnateEffectTrait?:ReturnType<PhobosInnateEffects["create"]>)=>({id,isTechno:()=>true,phobosInnateEffectTrait});
test("source-pinned group union requires all types; any disallowed matching count overrides, explicit lists retain positions",()=>{
    const c=catalog(),t=c.create("Unit")!,target=object(1,t),firer=object(2);
    const apply=(name:string)=>t.applyWarhead(c.warhead(name)!,"none",firer);
    const can=(name:string)=>c.weapon(name)!(target,firer,"MarkA");
    expect(can("NeedsAll")).toBe(false);expect(can("DeniesAny")).toBe(true);expect(can("UnknownGroup")).toBe(true);
    apply("MarkA");expect(can("NeedsAll")).toBe(false);expect(can("DeniesAny")).toBe(false);
    expect(can("MaxZero")).toBe(false);expect(can("DeniesAtTwo")).toBe(true);expect(can("Precedence")).toBe(false);
    apply("MarkB");expect(can("NeedsAll")).toBe(true);expect(can("NeedsTwo")).toBe(false);expect(can("NeedsPositional")).toBe(false);
    apply("MarkA");expect(can("NeedsPositional")).toBe(true);expect(can("DeniesAtTwo")).toBe(false);
    apply("MarkB");expect(can("NeedsTwo")).toBe(true);apply("MarkA");expect(can("NeedsPositional")).toBe(false);
    apply("MarkA");expect(can("NeedsTwo")).toBe(false);expect(can("DeniesAtTwo")).toBe(true);
    apply("Clear");expect(can("NeedsAll")).toBe(false);expect(can("DeniesAny")).toBe(true);
});
test("cumulative same-source exclusion uses exact firer and warhead; firer-only noncumulative counts ignored and delayed phase respected",()=>{
    const c=catalog(),t=c.create("Unit")!,target=object(10,t),firer=object(11,c.create("HasKey")),other=object(12);
    t.applyWarhead(c.warhead("MarkA")!,"none",firer);
    const allow=c.weapon("Ignore")!,deny=c.weapon("IgnoreDisallow")!;
    expect(allow(target,firer,"MarkA")).toBe(false);expect(deny(target,firer,"MarkA")).toBe(true);
    expect(allow(target,other,"MarkA")).toBe(true);expect(allow(target,firer,"Different")).toBe(true);
    t.applyWarhead(c.warhead("MarkA")!,"none",other);expect(allow(target,firer,"MarkA")).toBe(true);expect(deny(target,firer,"MarkA")).toBe(false);
    const check=c.weapon("Firer")!,counts=c.weapon("FirerCounts")!;
    expect(check(target,firer,"MarkA")).toBe(false);
    for(let i=0;i<3;i++)firer.phobosInnateEffectTrait![NotifyTick.onTick]({isSpawned:true});
    expect(check(target,firer,"MarkA")).toBe(true);expect(counts(target,firer,"MarkA")).toBe(true);
    expect(check(firer,other,"MarkA")).toBe(false);
});
test("unqualified types, mixed unsupported groups, malformed bounds and pointer-ordered nonuniform count combinations fail closed",()=>{
    const c=catalog(),target=object(1,c.create("Unit")),firer=object(2);
    for(const key of ["UnqualifiedSource","UnqualifiedCount","UnqualifiedType","UnqualifiedGroup","Malformed"])expect(c.weapon(key)!(target,firer,"MarkA")).toBe(false);
    const blocked=object(3,c.create("Blocked"));expect(c.weapon("DeniesAny")!(blocked,firer,"MarkA")).toBe(false);
    expect(c.diagnostics.some(s=>s.includes("nonuniform cumulative group bounds"))).toBe(true);
    expect(c.diagnostics.some(s=>s.includes("noncumulative same-source filter"))).toBe(true);
    const noList=new PhobosInnateEffects(new IniFile("[W]\nAttachEffect.RequiredTypes=Ghost"));
    expect(noList.weapon("W")!(target,firer,"MarkA")).toBe(false);
});

test("768 cumulative stat-only group/type filter cases match the exact compiled pinned C++ eligibility digest",()=>{
    // Independent data-only reference uses the original GetTypesFromGroups,
    // HasAttachedEffects, GetAttachedEffectCumulativeCount and
    // WeaponTypeExt::ExtData::HasRequiredAttachedEffects bodies.
    const layouts=["","A","AA","AB","AAB","AABB"];
    const criteria=[
        ["","","Shared",""],["A,B","","",""],["","","","Red"],["","A","Shared",""],
        ["B","","Red",""],["","","unknown","unknown"],["","B","",""],["","","Red,Shared",""],
    ];
    const mins=["","2"],maxs=["","1"],rows:string[]=[];
    for(const layout of layouts)for(const [req,deny,rg,dg] of criteria)for(const min of mins)for(const max of maxs)
        for(const ignore of [false,true])for(const onFirer of [false,true]){
            const c=new PhobosInnateEffects(new IniFile(`[AttachEffectTypes]
0=A
1=B
[A]
Duration=-1
Cumulative=yes
Groups=Shared,Red
[B]
Duration=-1
Cumulative=yes
Groups=Shared,Blue
[Warheads]
0=Mark
1=Alt
[Mark]
AttachEffect.AttachTypes=A,B
[Alt]
AttachEffect.AttachTypes=A,B
[W]
AttachEffect.RequiredTypes=${req}
AttachEffect.DisallowedTypes=${deny}
AttachEffect.RequiredGroups=${rg}
AttachEffect.DisallowedGroups=${dg}
AttachEffect.RequiredMinCounts=${min}
AttachEffect.DisallowedMinCounts=${min}
AttachEffect.RequiredMaxCounts=${max}
AttachEffect.DisallowedMaxCounts=${max}
AttachEffect.IgnoreFromSameSource=${ignore?"yes":"no"}
AttachEffect.CheckOnFirer=${onFirer?"yes":"no"}
[U]
Name=Unit`));
            const target=object(1,c.create("U")),firer=object(2,c.create("U")),other=object(3);
            const fill=(subject:typeof target,types:string)=>{
                // Data-only input slots: keep the original declared source
                // but select only the authored fixture's one type per slot.
                for(const [i,type] of [...types].entries()){
                    const rule=c.warhead(i%3===2?"Alt":"Mark")!;
                    subject.phobosInnateEffectTrait!.applyWarhead({...rule,attach:rule.attach.filter(a=>a.def.name===type)},
                        "none",i%3===1?other:firer);
                }
            };
            fill(target,layout);fill(firer,"BAA");
            rows.push(c.weapon("W")!(target,firer,"Mark")?"1":"0");
        }
    expect(rows).toHaveLength(768);
    expect(createHash("sha256").update(rows.join("\n")+"\n").digest("hex")).toBe("7f9ed87b9a5507697f8d5025eca80246585a4f60c2498574f435b8749f390a70");
});
