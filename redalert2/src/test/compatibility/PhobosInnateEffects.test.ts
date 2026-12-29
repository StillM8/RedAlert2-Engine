import {expect,test} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {NotifyTick} from "@/game/gameobject/trait/interface/NotifyTick";
import {PhobosInnateEffects} from "@/extensions/phobos/InnateEffects";
import {innateScenario} from "@/test/helpers/PhobosInnateScenario";
import {Replay} from "@/network/gamestate/Replay";
test("named definitions use original indices, inherit the last override, and refuse unsafe partial effect behavior",()=>{
    const ini=new IniFile("[AttachEffectTypes]\n0=A\n1=B\n2=C\n3=X\n[A]\nDuration=9\nFirepowerMultiplier=2\n[B]\nDuration=-1\nFirepowerMultiplier=3\n[C]\nDuration=8\nFirepowerMultiplier=5\n[X]\nDiscardOn=move\nFirepowerMultiplier=10\n[Unlisted]\nFirepowerMultiplier=10\n[U]\nAttachEffect.AttachTypes=A,B,X,Unlisted,C\nAttachEffect.DurationOverrides=3,1\nAttachEffect.Delays=-1\nAttachEffect.InitialDelays=0,1\n");
    const catalog=new PhobosInnateEffects(ini),t=catalog.create("U")!;expect(catalog.diagnostics.length).toBe(3);
    const active={isSpawned:true};expect(t.getFirepower()).toBe(2);const values=[];
    for(let i=0;i<4;i++){t[NotifyTick.onTick](active);values.push(t.getFirepower());}
    expect(values).toEqual([2,2,1,1]);
    expect(t.captureState().times.every(s=>s.removed)).toBe(true);
});
test("bad timing on one object is diagnosed without blocking a valid signed indefinite effect on another",()=>{
    const c=new PhobosInnateEffects(new IniFile("[AttachEffectTypes]\n0=Invert\n1=Bad\n[Invert]\nDuration=-3\nFirepowerMultiplier=-50%\n[Bad]\nDuration=abc\n[BadUnit]\nAttachEffect.AttachTypes=Invert\nAttachEffect.Delays=nonsense\n[GoodUnit]\nAttachEffect.AttachTypes=Invert\nAttachEffect.Delays=-1"));
    expect(c.create("BadUnit")).toBeUndefined();const t=c.create("GoodUnit")!;
    for(let i=0;i<7;i++)t[NotifyTick.onTick]({isSpawned:true});
    expect([t.getFirepower(),t.captureState().times[0].duration]).toEqual([-.5,-3]);expect(c.diagnostics).toHaveLength(2);
});
test("initial, active, repeat-delay and refresh frames match the pinned innate-effect state machine",()=>{
    const t=new PhobosInnateEffects(new IniFile("[AttachEffectTypes]\n0=E\n[E]\nDuration=3\nFirepowerMultiplier=2\n[U]\nAttachEffect.AttachTypes=E\nAttachEffect.InitialDelays=1\nAttachEffect.Delays=2")).create("U")!;
    const values=[t.getFirepower()];for(let i=0;i<11;i++){t[NotifyTick.onTick]({isSpawned:true});values.push(t.getFirepower());}
    expect(values).toEqual([1,1,2,2,1,1,1,2,2,2,1,1]);
    const before=t.captureState();t[NotifyTick.onTick]({isSpawned:false});expect(t.captureState()).toEqual(before);
    const bad=structuredClone(before);bad.times[0].name="Foreign";expect(()=>t.restoreState(bad)).toThrow();expect(t.captureState()).toEqual(before);
    const corrupt=structuredClone(before);corrupt.times[0].delay=999;expect(()=>t.restoreState(corrupt)).toThrow();expect(t.captureState()).toEqual(before);
});
test("named firepower changes actual player projectile damage, composes with separate inline Ares, and is off without exact Phobos edition",()=>{
    for(const [edition,inline,want] of [["none",false,[4]],["none",true,[8]],["0.4.0.2",false,[6,12]],["0.4.0.2",true,[12,24]]] as const){
        const g=innateScenario(edition,undefined,inline);try{g.shoot();let old=g.state().hp;const changes=new Set<number>();
            for(let i=0;i<72;i++){g.step();const hp=g.state().hp;if(hp<old)changes.add(old-hp);old=hp;}
            expect([...changes].sort((a,b)=>a-b)).toEqual([...want]);}finally{g.dispose();}
    }
},30000);
test("binary checkpoint restores both named effects and exact subsequent damage without reissuing a command",()=>{
    const g=innateScenario();let h:ReturnType<typeof innateScenario>|undefined;try{
        g.shoot();g.step(9);const initial=g.state(),saved=new Replay();saved.unserialize(g.snapshot());h=innateScenario("0.4.0.2",saved);h.step(9);
        expect(h.state()).toEqual(initial);for(let i=0;i<55;i++){g.step();h.step();expect(h.state()).toEqual(g.state());}
        expect(h.state().hp).toBeLessThan(initial.hp);
    }finally{g.dispose();h?.dispose();}
},30000);

test("fractional firepower is truncated at firing before a warhead doubles damage",()=>{
    const g=innateScenario("0.4.0.2",undefined,false,true);try{
        g.shoot();let previous=g.state().hp;const hits=new Set<number>();
        for(let i=0;i<40;i++){g.step();const hp=g.state().hp;if(hp<previous)hits.add(previous-hp);previous=hp;}
        expect([...hits].sort((a,b)=>a-b)).toEqual([8,18]);
    }finally{g.dispose();}
});
