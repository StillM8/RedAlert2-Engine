import {expect,test} from "bun:test";
import {externalScenario} from "@/test/helpers/PhobosExternalScenario";
import {IniFile} from "@/data/IniFile";
import {NotifyTick} from "@/game/gameobject/trait/interface/NotifyTick";
import {PhobosInnateEffects} from "@/extensions/phobos/InnateEffects";
import {Replay} from "@/network/gamestate/Replay";
test("two player marker hits refresh one incoming armor effect; an ordinary second weapon removes it before damage",()=>{
    const g=externalScenario();try{
        g.mark();g.step(5);const once=g.state();expect(once.hp).toBe(3980);expect(once.phase.external).toEqual([{name:"Expose",original:12}]);
        const remain=once.phase.times[0].duration;g.mark(1);g.step(2);const twice=g.state();expect(twice.hp).toBe(3960);expect(twice.phase.times).toHaveLength(1);expect(twice.phase.times[0].duration).toBeGreaterThan(remain);
        g.clean();g.step(3);const clean=g.state();expect(clean.hp).toBe(3952);expect(clean.phase.times).toHaveLength(0);
    }finally{g.dispose();}
},30000);
test("an external type expires without renewal after a normal shot; cold save preserves exact expiry and impacts",()=>{
    const g=externalScenario();let h:ReturnType<typeof externalScenario>|undefined;try{
        g.mark();g.step(5);const initial=g.state(),r=new Replay();r.unserialize(g.snapshot());h=externalScenario({},r);h.step(5);expect(h.state()).toEqual(initial);
        const r0=initial.phase.times[0].duration;for(let i=0;i<30;i++){g.step();h.step();expect(h.state()).toEqual(g.state());if(i===r0-1)expect(h.state().phase.times).toHaveLength(0);}
    }finally{g.dispose();h?.dispose();}
},30000);
test("Iron Curtain/force shield penetration settings are independent; stock edition and attach-then-remove controls",()=>{
    for(const [cfg,protection,present] of [[{},"iron-curtain",false],[{iron:true},"iron-curtain",true],[{iron:true},"force-shield",true],[{iron:true,force:false},"force-shield",false],[{iron:false,force:true},"force-shield",true],[{applyBoth:true},undefined,false],[{edition:"none"},undefined,false]] as const){
        const g=externalScenario(cfg);try{if(protection)g.depot.invulnerableTrait.setActiveFor(20,g.game,protection);
            g.mark();g.step(3);expect(!!g.state().phase?.times?.length).toBe(present);expect(g.state().hp).toBe(protection?4000:3990);
        }finally{g.dispose();}
    }
},30000);

test("external noncumulative reapplication refreshes without changing its original fallback, invalid states reject without mutation",()=>{
    const c=new PhobosInnateEffects(new IniFile("[AttachEffectTypes]\n0=E\n[E]\nDuration=7\nFirepowerMultiplier=2\n[Warheads]\n0=Start\n1=Refresh\n2=Default\n3=Clear\n[Start]\nAttachEffect.AttachTypes=E\nAttachEffect.DurationOverrides=4\n[Refresh]\nAttachEffect.AttachTypes=E\nAttachEffect.DurationOverrides=-1\n[Default]\nAttachEffect.AttachTypes=E\n[Clear]\nAttachEffect.RemoveTypes=E\n[U]\nName=Unit"));
    const a=c.create("U")!;a.applyWarhead(c.warhead("Start")!,"none");a.applyWarhead(c.warhead("Refresh")!,"none");
    expect(a.captureState().times[0].duration).toBe(-1);a.applyWarhead(c.warhead("Default")!,"none");expect(a.captureState().times[0].duration).toBe(4);
    const saved=a.captureState(),other=c.create("U")!;other.restoreState(saved);expect(other.captureState()).toEqual(saved);
    for(const change of [(s:any)=>s.external[0].original=999,(s:any)=>s.external[0].name="Ghost",(s:any)=>s.times[0].lastOverride=1000,(s:any)=>s.external.push(s.external[0])]){
        const bad=structuredClone(saved);change(bad);expect(()=>a.restoreState(bad)).toThrow();expect(a.captureState()).toEqual(saved);}
    a.applyWarhead(c.warhead("Clear")!,"iron");expect(a.getFirepower()).toBe(1);
});
test("warhead removal can remove an innate effect or start its explicit recreation delay; no accidental duplicate",()=>{
    const c=new PhobosInnateEffects(new IniFile("[AttachEffectTypes]\n0=E\n[E]\nDuration=7\nFirepowerMultiplier=2\n[Warheads]\n0=A\n1=R\n[A]\nAttachEffect.AttachTypes=E\n[R]\nAttachEffect.RemoveTypes=E\n[U]\nAttachEffect.AttachTypes=E\n[V]\nAttachEffect.AttachTypes=E\nAttachEffect.RecreationDelays=3"));
    const unit={isSpawned:true};const u=c.create("U")!,v=c.create("V")!;
    u.applyWarhead(c.warhead("R")!,"none");expect(u.getFirepower()).toBe(1);
    u.applyWarhead(c.warhead("A")!,"none");expect(u.getFirepower()).toBe(2);
    const us=c.create("U")!;us.restoreState(u.captureState());expect(us.captureState()).toEqual(u.captureState());
    v.applyWarhead(c.warhead("R")!,"none");v[NotifyTick.onTick](unit);const vs=c.create("V")!;vs.restoreState(v.captureState());
    const frames=[];for(let i=0;i<6;i++){frames.push(v.getFirepower());v[NotifyTick.onTick](unit);vs[NotifyTick.onTick](unit);expect(vs.captureState()).toEqual(v.captureState());}
    expect(frames).toEqual([1,1,1,2,2,2]);
});

test("house gates, zero verses opt-out, and the strict quarter-cell single-target impact radius",()=>{
    for(const [config,offset,want] of [[{},63,true],[{},64,false],[{enemy:false},0,false],[{verses:0},0,false],[{verses:0,requireVerses:false},0,true]] as const){
        const g=externalScenario(config);try{
            const w=g.markers[0].primaryWeapon,pos=g.depot.position.worldPosition.clone();pos.x+=offset;
            w.warhead.detonate(g.game,0,g.depot.tile,g.depot.tileElevation,pos,g.depot.zone,undefined,{obj:g.depot,tile:g.depot.tile},
                {weapon:w,obj:g.markers[0],player:g.markers[0].owner},false,undefined);
            expect(g.state().phase.times.length>0).toBe(want);
        }finally{g.dispose();}
    }
});
