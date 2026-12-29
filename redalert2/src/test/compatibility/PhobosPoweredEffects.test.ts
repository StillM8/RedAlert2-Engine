import {expect,test} from "bun:test";
import {createHash} from "node:crypto";
import {IniFile} from "@/data/IniFile";
import {NotifyTick} from "@/game/gameobject/trait/interface/NotifyTick";
import {PhobosInnateEffects} from "@/extensions/phobos/InnateEffects";
import {Replay} from "@/network/gamestate/Replay";
import {poweredEffectScenario,type PoweredEffectConfig} from "@/test/helpers/PhobosPoweredEffectScenario";

test("actual engineer capture removes a power provider; online armor drops while finite duration ages, then target capture restores surviving effect",()=>{
    const g=poweredEffectScenario();let h:ReturnType<typeof poweredEffectScenario>|undefined,k:ReturnType<typeof poweredEffectScenario>|undefined;
    function restore(){const r=new Replay();r.unserialize(g.snapshot());const other=poweredEffectScenario({},r);other.step(g.game.currentTick);expect(other.state()).toEqual(g.state());return other;}
    try{
        g.shoot();g.step(5);expect(g.state().hp).toBe(9995);
        g.captureGrid();g.step(21);expect(g.state().t).toBe(26);
        expect(g.state().gridOwner).toBe("Lead");expect(g.state().guard).toEqual({power:40,drain:50,level:0});
        // Ownership/power changed after this object's own tick; online latch updates next frame.
        expect(g.state().powerOnline).toBe(false);expect(g.state().phase.times[0].online).toBe(true);
        g.step(2);expect(g.state().phase.times.slice(0,2).map((t:any)=>t.online)).toEqual([false,false]);
        expect(g.state().phase.times[1].duration).toBe(72);h=restore();
        let hp=g.state().hp;const lowHits:number[]=[];
        for(let i=28;i<115;i++){
            g.step();h.step();expect(h.state()).toEqual(g.state());const s=g.state();
            if(hp!==s.hp)lowHits.push(hp-s.hp);hp=s.hp;
            if(s.t===100){expect(s.phase.times[1].duration).toBe(0);expect(s.phase.times[1].removed).toBe(true);}
        }
        expect(lowHits).toEqual(Array(9).fill(30));expect(g.state().hp).toBe(9715);
        for(const run of [g,h]){run.stop();run.captureDepot();}
        for(let i=115;i<157;i++){g.step();h.step();expect(h.state()).toEqual(g.state());}
        expect(g.state().owner).toBe("Lead");expect(g.state().lead).toEqual({power:100,drain:50,level:1});
        expect(g.state().phase.times.map((t:any)=>[t.online,t.removed])).toEqual([[true,false],[false,true],[undefined,false]]);
        k=restore();
        for(let i=157;i<181;i++){
            if(i===160)for(const run of [g,h,k])run.shoot(true);
            g.step();h.step();k.step();expect(h.state()).toEqual(g.state());expect(k.state()).toEqual(g.state());
        }
        expect(g.state().hp).toBe(9670);
    }finally{g.dispose();h?.dispose();k?.dispose();}
},30000);

test("real EMP attack changes online latch on the next effect tick, timer keeps aging, and binary restore preserves recovery",()=>{
    const config:PoweredEffectConfig={emp:true,duration:20},g=poweredEffectScenario(config);
    let h:ReturnType<typeof poweredEffectScenario>|undefined;
    try{
        g.shoot();g.step();expect(g.state().emp).toBe(8);expect(g.state().powerOnline).toBe(false);
        expect(g.state().phase.times[0].online).toBe(true);expect(g.state().hp).toBe(9995);
        g.step(3);expect(g.state().emp).toBe(5);expect(g.state().phase.times[0].online).toBe(false);
        expect(g.state().phase.times[1].duration).toBe(16);
        const r=new Replay();r.unserialize(g.snapshot());h=poweredEffectScenario(config,r);h.step(4);expect(h.state()).toEqual(g.state());
        for(let i=4;i<25;i++){
            g.step();h.step();expect(h.state()).toEqual(g.state());
            if(g.state().t===9){expect(g.state().emp).toBe(0);expect(g.state().phase.times[0].online).toBe(false);}
            if(g.state().t===10)expect(g.state().phase.times[0].online).toBe(true);
        }
        expect(g.state().phase.times[1].removed).toBe(true);
    }finally{g.dispose();h?.dispose();}
},30000);

test("stock edition never activates named armor, unqualified buildings omit powered slots, ordinary starting low gives only unpowered armor",()=>{
    for(const [cfg,hp,phaseCount] of [[{edition:"none"},9940,0],[{unpowered:true},9970,1],[{startingPower:0},9970,3]] as const){
        const g=poweredEffectScenario(cfg);try{
            g.shoot();g.step();expect(g.state().hp).toBe(hp);expect(g.state().phase?.times?.length??0).toBe(phaseCount);
            if("unpowered" in cfg)expect(g.game.rules.phobosInnateEffects?.diagnostics).toContain("DEPOT: powered named effects require a building online service");
            if("startingPower" in cfg)expect(g.state().phase.times[0].online).toBe(false);
        }finally{g.dispose();}
    }
},30000);

function catalog(){return new PhobosInnateEffects(new IniFile(`[AttachEffectTypes]
0=Cycle
1=Always
2=Short
3=Stack
[Cycle]
Duration=2
Powered=yes
FirepowerMultiplier=2
[Always]
Duration=-1
Powered=no
FirepowerMultiplier=3
[Short]
Duration=1
Powered=yes
FirepowerMultiplier=5
[Stack]
Duration=10
Powered=yes
Cumulative=yes
Cumulative.MaxCount=2
Groups=Shared
FirepowerMultiplier=2
[Warheads]
0=Apply
1=Clear
[Apply]
AttachEffect.AttachTypes=Stack
[Clear]
AttachEffect.RemoveGroups=Shared
AttachEffect.CumulativeRemoveMinCounts=2
[Weapon]
AttachEffect.RequiredGroups=Shared
AttachEffect.RequiredMinCounts=2
[V]
AttachEffect.AttachTypes=Cycle,Always
AttachEffect.InitialDelays=1,0
AttachEffect.Delays=1,0
[W]
AttachEffect.AttachTypes=Short
[U]
Name=Unit
`));}
test("native online-check latch is after initial / repeat / refresh returns and never pauses durations",()=>{
    const c=catalog();
    let online=false;const building={isSpawned:true,isBuilding:()=>true,poweredTrait:{isPoweredOn:()=>online}};
    const t=c.create("V",building)!;const phases:any[]=[];
    for(let i=0;i<7;i++){
        if(i===4)online=true;
        t[NotifyTick.onTick](building);const p=t.captureState().times[0];
        phases.push([p.duration,p.initial,p.delay,p.refresh,p.online,t.getFirepower()]);
    }
    expect(phases).toEqual([[2,0,0,false,true,3],[1,0,0,false,false,3],[0,0,1,false,false,3],
        [0,0,0,true,false,3],[2,0,0,false,false,3],[1,0,0,false,true,6],[0,0,1,false,true,3]]);
    const again=c.create("V",building)!;again.restoreState(t.captureState());expect(again.getHash()).toBe(t.getHash());
    online=false;const one=c.create("W",building)!;
    // Duration-one zero-delay refresh returns before OnlineCheck every time.
    for(let i=0;i<3;i++){one[NotifyTick.onTick](building);expect(one.getFirepower()).toBe(5);}
});
test("powered cumulative external slots age offline; active minimum and required weapon checks exclude them, original latch survives cold state",()=>{
    const c=catalog();let online=false;
    const building={isSpawned:true,isBuilding:()=>true,isTechno:()=>true,poweredTrait:{isPoweredOn:()=>online}};
    const t=c.create("U",building)!,firer={id:1,isTechno:()=>true},target={...building,phobosInnateEffectTrait:t};
    const mark=c.warhead("Apply")!,clear=c.warhead("Clear")!,weapon=c.weapon("Weapon")!;
    t.applyWarhead(mark,"none",firer);t.applyWarhead(mark,"none",firer);
    expect(t.getFirepower()).toBe(4);expect(weapon(target,firer,"Apply")).toBe(true);
    t[NotifyTick.onTick](building);expect(t.getFirepower()).toBe(1);expect(t.captureState().times.map(s=>[s.duration,s.online])).toEqual([[9,false],[9,false]]);
    expect(weapon(target,firer,"Apply")).toBe(false);
    t.applyWarhead(clear,"none",firer);expect(t.captureState().times).toHaveLength(2);
    // The cumulative cap still counts attached offline stacks and refreshes
    // one; an offline renewal does not invent a new online state.
    t.applyWarhead(mark,"none",firer);expect(t.captureState().times.map(s=>[s.duration,s.online])).toEqual([[10,false],[9,false]]);
    const copy=c.create("U",building)!;copy.restoreState(t.captureState(),{resolveObjectById:()=>firer});expect(copy.getHash()).toBe(t.getHash());
    expect(copy.captureState()).toEqual(t.captureState());
    const bad=structuredClone(t.captureState());delete bad.times[0].online;
    const before=copy.captureState();expect(()=>copy.restoreState(bad,{resolveObjectById:()=>firer})).toThrow();expect(copy.captureState()).toEqual(before);
    const onlineState=structuredClone(before);onlineState.times[0].online=true;copy.restoreState(onlineState,{resolveObjectById:()=>firer});
    expect(copy.getHash()).not.toBe(t.getHash());copy.restoreState(before,{resolveObjectById:()=>firer});
    online=true;t[NotifyTick.onTick](building);copy[NotifyTick.onTick](building);
    expect(t.getFirepower()).toBe(4);expect(copy.captureState()).toEqual(t.captureState());
    t.applyWarhead(clear,"none",firer);expect(t.captureState().times).toHaveLength(0);
});
test("ordinary units ignore house low-power unless explicitly deactivated; each existing EMP/provider/operator/robot gate makes powered slot offline",()=>{
    const c=catalog(),firer={id:1,isTechno:()=>true};
    const ordinary={isSpawned:true,isBuilding:()=>false,owner:{powerTrait:{isLowPower:()=>true}}};
    const t=c.create("U",ordinary)!;t.applyWarhead(c.warhead("Apply")!,"none",firer);t[NotifyTick.onTick](ordinary);
    expect(t.getFirepower()).toBe(2);
    for(const trait of [
        {empTrait:{isUnderEMP:()=>true}},
        {empTrait:{isUnderEMP:()=>false,isDeactivated:()=>true}},
        {robotControlTrait:{isOffline:()=>true}},
        {aresPoweredByTrait:{isOffline:()=>true}},
        {operatorTrait:{isOffline:()=>true}},
    ]){
        const u=c.create("U",ordinary)!;u.applyWarhead(c.warhead("Apply")!,"none",firer);u[NotifyTick.onTick]({...ordinary,...trait});
        expect(u.getFirepower()).toBe(1);expect(u.captureState().times[0].duration).toBe(9);
        u[NotifyTick.onTick](ordinary);expect(u.getFirepower()).toBe(2);
    }
    const p=c.create("V",ordinary)!,bad=structuredClone(p.captureState());bad.times[1].online=false;
    expect(()=>p.restoreState(bad)).toThrow();
});


test("ordinary warhead attaches powered external armor while low power; creation starts online, next AI check disables without freezing expiry",()=>{
    const config:PoweredEffectConfig={startingPower:0,external:true,duration:10},g=poweredEffectScenario(config);
    let h:ReturnType<typeof poweredEffectScenario>|undefined;
    try{
        g.shoot();g.step();expect(g.state().powerOnline).toBe(false);
        expect(g.state().hp).toBe(9990);
        expect(g.state().phase.external).toEqual([{name:"Reserve",original:10}]);
        expect(g.state().phase.times.at(-1).online).toBe(true);
        g.step();expect(g.state().phase.times.at(-1).online).toBe(false);
        const r=new Replay();r.unserialize(g.snapshot());h=poweredEffectScenario(config,r);h.step(2);
        expect(h.state()).toEqual(g.state());
        for(let i=2;i<14;i++){g.step();h.step();expect(h.state()).toEqual(g.state());}
        expect(g.state().phase.external).toBeUndefined();
    }finally{g.dispose();h?.dispose();}
},30000);

test("3120 powered/online timer frames match the exact compiled pinned C++ stat-only phase digest",()=>{
    // Original AI, OnlineCheck, RefreshDuration, HasExpired,
    // IsActiveIgnorePowered and IsActive bodies, compiled with a private
    // no-animation/no-discard data scaffold matching these inputs.
    const rows:string[]=[];
    for(const duration of [-1,1,2,3,5])for(const self of [false,true])
        for(const initial of self?[0,1,2]:[0])for(const delay of self?[-1,0,1,2]:[-1])
        for(const building of [false,true])for(const powered of [false,true]){
            const c=new PhobosInnateEffects(new IniFile(`[AttachEffectTypes]
0=E
[E]
Duration=${duration}
FirepowerMultiplier=2
Powered=${powered?"yes":"no"}
[Warheads]
0=Apply
[Apply]
AttachEffect.AttachTypes=E
[U]
Name=Unit
${self?`AttachEffect.AttachTypes=E\nAttachEffect.InitialDelays=${initial}\nAttachEffect.Delays=${delay}`:""}`));
            let online=true,emp=false,deactivated=false;
            const host={isSpawned:true,isBuilding:()=>building,poweredTrait:{isPoweredOn:()=>online},
                empTrait:{isUnderEMP:()=>emp},robotControlTrait:{isOffline:()=>deactivated}};
            const t=c.create("U",host)!;if(!self)t.applyWarhead(c.warhead("Apply")!,"none");
            for(let frame=1;frame<=12;frame++){
                online=!(frame>=3&&frame<=5||frame===8);deactivated=frame===4||frame===9;emp=frame===6||frame===7;
                t[NotifyTick.onTick](host);const p=t.captureState().times[0];
                rows.push(!p||p.removed?"X":[p.duration,p.initial,p.delay,+p.initialized,+p.refresh,+(p.online??true),+(t.getFirepower()===2)].join(","));
            }
        }
    expect(rows).toHaveLength(3120);
    expect(createHash("sha256").update(rows.join("\n")+"\n").digest("hex")).toBe("a174f7144719cf822f7902b45958d63db07af4083fe52e1de650f4f32b5f852b");
});
