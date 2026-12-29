import { describe, expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { Replay } from "@/network/gamestate/Replay";
import { EventType } from "@/game/event/EventType";
import { SelfHealingTrait, SELF_HEALING_STATE_KEY } from "@/game/gameobject/trait/SelfHealingTrait";
import { captureWorldState, restoreWorldState, type WorldStateSnapshot } from "@/game/state/WorldStateSnapshot";
import { startBranchingCampaign } from "../helpers/BranchingCampaign";

// Actual timed map Action 63 (100 HP damage), not a manually invoked trait or
// HP setter. The same authored mission runs independently during cold catch-up.
const map=(source:string)=>source
    .replace("[Houses]","2=22020\n[Houses]")
    .replace("1=Lead,MECHANIC,256,20,21", "1=Lead,MECHANIC,128,18,19")
    .replace("[Triggers]","HITTAG=0,Timed damage,HIT\n[Triggers]")
    .replace("[Events]","HIT=Lead,<none>,Timed damage,0,1,1,1,0\n[Events]")
    .replace("[Actions]","HIT=1,13,0,1\n[Actions]") + "HIT=1,63,0,2,0,0,0,0,A\n";
const timerTags="SelfHealing=yes\nSelfHealing.Rate=.1\nSelfHealing.Amount=8\nSelfHealing.Max=60%\nSelfHealing.CombatDelay=80";
function mission(tags=timerTags,resume?:Replay){
    const m=startBranchingCampaign(resume,undefined,1,map,{
        edition:"none",rulesOverlay:new IniFile(`[General]
RepairRate=.1
[MECHANIC]
Strength=200
Armor=none
${tags}
[Warheads]
1=HE
[HE]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=1`),
    });
    const unit=m.game.world.getAllObjects().find(o=>o.name==="MECHANIC"&&o.tile.rx===20&&o.tile.ry===22)! as any;
    const warm=m.game.world.getAllObjects().find(o=>o.name==="MECHANIC"&&o.tile.rx===18&&o.tile.ry===19)! as any;
    if(!unit||!warm)throw Error("Authored self-healing actors missing");
    const trait=()=>unit.traits.get(SelfHealingTrait) as SelfHealingTrait;
    const hp=()=>unit.healthTrait.getHitPoints();
    const changes:{tick:number; hp:number}[]=[];
    m.game.events.subscribe(EventType.HealthChange,(event:any)=>{
        if(event.target===unit)changes.push({tick:m.game.currentTick,hp:hp()});
    });
    const restore=(state:WorldStateSnapshot,strict=true)=>restoreWorldState(m.game,state,{strict});
    return {...m,unit,warm,trait,hp,changes,restore};
}
const copy=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const recorded=(s:ReturnType<typeof mission>)=>{ const r=new Replay();r.unserialize(s.checkpoint(true));return r; };
const objectRow=(s:WorldStateSnapshot,id:number)=>s.objects.find(o=>o.id===id)!;
const timerRow=(s:WorldStateSnapshot,id:number)=>objectRow(s,id).traits.find(t=>t.key===SELF_HEALING_STATE_KEY)!;

describe("Ares source-pinned global self-heal combat-only checkpoint",()=>{
    test("actual authored timed hit, exact cold resume and global pulse continuation",()=>{
        const a=mission();let b:ReturnType<typeof mission>|undefined;
        try{
            a.step(20);expect(a.game.currentTick).toBe(20);expect(a.hp()).toBe(100);
            expect(a.changes).toEqual([{tick:15,hp:100}]);
            const state=a.trait().captureState();expect(state.version).toBe(2);
            expect(state.combatTicks).toBeGreaterThan(0);expect(state.combatTicks).toBeLessThanOrEqual(80);
            const saved=recorded(a);expect(timerRow(saved.worldState as WorldStateSnapshot,a.unit.id).state).toEqual(state);
            b=mission(timerTags,saved);b.step(20);
            expect(b.hp()).toBe(a.hp());expect(b.trait().captureState()).toEqual(state);
            expect(b.game.getHash()).toBe(a.game.getHash());
            for(let i=0;i<280;i++){
                a.step();b.step();expect(b.hp()).toBe(a.hp());
                expect(b.trait().captureState()).toEqual(a.trait().captureState());
                expect(b.game.getHash()).toBe(a.game.getHash());
            }
            // Delay through global tick90, then 2 pulses at180/270; no local cooldown.
            expect(a.changes).toEqual([{tick:15,hp:100},{tick:180,hp:108},{tick:270,hp:116}]);
            expect(b.changes).toEqual(a.changes);
            expect(a.trait().captureState()).toEqual({version:2,combatTicks:0});
            expect(b.game.prng.captureState()).toEqual(a.game.prng.captureState());
        }finally{b?.dispose();a.dispose();}
    },30000);
    test("malformed, contradictory, omitted and legacy-local timers fail before any wallet or actor mutation",()=>{
        const a=mission(),b=mission();
        try{
            a.step(20);b.step(20);const save=copy(captureWorldState(a.game)),id=a.unit.id;
            expect(b.trait().captureState()).toEqual(a.trait().captureState());
            const state=timerRow(save,id).state as {version:number;combatTicks:number};
            const alter=(w:WorldStateSnapshot,value:unknown)=>{timerRow(w,id).state=value;};
            const edits:((w:WorldStateSnapshot)=>void)[]=[
                w=>alter(w,{version:1,combatTicks:state.combatTicks,cooldownTicks:0}),
                w=>alter(w,{...state,cooldownTicks:0}), w=>alter(w,{...state,version:3}),
                w=>alter(w,{...state,combatTicks:-1}),w=>alter(w,{...state,combatTicks:1.5}),
                w=>alter(w,{...state,combatTicks:"1"}),w=>alter(w,{...state,combatTicks:Infinity}),
                w=>alter(w,{...state,combatTicks:0}),w=>alter(w,{...state,combatTicks:state.combatTicks-1}),
                w=>alter(w,{...state,combatTicks:81}),w=>alter(w,{version:2}),
                w=>objectRow(w,id).traits.push({...timerRow(w,id)}),
                w=>w.traits.push({...timerRow(w,id)}),
                w=>w.players[0].traits.push({...timerRow(w,id)}),
                w=>w.traits.push({key:"SelfHealingTrait2",state}),
                w=>{objectRow(w,id).attachedTraits=[{key:SELF_HEALING_STATE_KEY,state,context:{}}];},
                w=>{timerRow(w,id).key="SelfHealingTrait2";},
                w=>{objectRow(w,id).traits=objectRow(w,id).traits.filter(t=>t.key!==SELF_HEALING_STATE_KEY);},
                w=>{w.objects=w.objects.filter(o=>o.id!==id);},
                w=>{w.tick--;},w=>{objectRow(w,id).core.healthHitPoints=99;},
                w=>{objectRow(w,id).ownerIndex=1;},
                w=>{objectRow(w,id).position!.rx++;},
            ];
            for(const edit of edits){
                const bad=copy(save),before=captureWorldState(b.game),hash=b.game.getHash();
                bad.players[0].credits+=37;edit(bad);
                expect(()=>b.restore(bad)).toThrow(/self-healing/i);
                expect(captureWorldState(b.game)).toEqual(before);expect(b.game.getHash()).toBe(hash);
            }
            const before=captureWorldState(b.game),hash=b.game.getHash();
            expect(()=>b.restore(save,false)).toThrow(/self-healing/i);
            expect(captureWorldState(b.game)).toEqual(before);expect(b.game.getHash()).toBe(hash);
            b.restore(save);expect(b.game.getHash()).toBe(a.game.getHash());
            b.step(4);const displaced=captureWorldState(b.game),displacedHash=b.game.getHash();
            expect(()=>b.restore(save)).toThrow(/self-healing/i);
            expect(captureWorldState(b.game)).toEqual(displaced);expect(b.game.getHash()).toBe(displacedHash);
        }finally{b.dispose();a.dispose();}
    },30000);
    test("legacy absent row only with replay-proven zero timer; no deferred wound-relative cooldown",()=>{
        const a=mission(),b=mission();
        try{
            a.step(10);b.step(10);expect(a.trait().captureState()).toEqual({version:2,combatTicks:0});
            const save=copy(captureWorldState(a.game));for(const row of save.objects)row.traits=row.traits.filter(t=>t.key!==SELF_HEALING_STATE_KEY);
            b.restore(save);expect(b.game.getHash()).toBe(a.game.getHash());
            for(let i=0;i<180;i++){a.step();b.step();expect(b.game.getHash()).toBe(a.game.getHash());}
        }finally{b.dispose();a.dispose();}
    },30000);
    test("trait-local malformed timer does not mutate; valid combat state contributes to same-HP hash",()=>{
        const a=mission();
        try{
            a.step(20);const trait=a.trait(),state=trait.captureState(),hash=a.unit.getHash(),hp=a.hp();
            for(const bad of [{...state,combatTicks:-1},{...state,combatTicks:1.5},{...state,version:1},{...state,cooldownTicks:0}]){
                expect(()=>trait.restoreState(bad)).toThrow(/self-healing/i);
                expect(trait.captureState()).toEqual(state);expect(a.unit.getHash()).toBe(hash);
            }
            trait.restoreState({...state,combatTicks:state.combatTicks-1});
            expect(a.hp()).toBe(hp);expect(a.unit.getHash()).not.toBe(hash);
            trait.restoreState(state);expect(a.unit.getHash()).toBe(hash);
        }finally{a.dispose();}
    });
    test("ordinary stock fallback and dormant earned rank healing use global clock, no duplicate or demoted healing",()=>{
        const stock=mission("SelfHealing=yes"), earned=mission("Trainable=yes\nVeteranAbilities=SELF_HEAL\nEliteAbilities=SELF_HEAL\nSelfHealing.Rate=.001\nSelfHealing.VeteranAmount=3\nSelfHealing.VeteranMax=60%"),
            disabled=mission("SelfHealing.Rate=.001\nSelfHealing.Amount=7");
        try{
            expect(stock.warm.rules.aresUnit).toBeUndefined();
            stock.step(10);expect(stock.warm.healthTrait.getHitPoints()).toBe(101);
            earned.step(3);disabled.step(3);
            expect(earned.warm.healthTrait.getHitPoints()).toBe(100);expect(disabled.warm.healthTrait.getHitPoints()).toBe(100);
            expect(earned.warm.traits.filter(SelfHealingTrait)).toHaveLength(1);
            earned.warm.veteranTrait.promote(1,earned.game);earned.step(3);
            expect(earned.warm.healthTrait.getHitPoints()).toBe(109);expect(earned.warm.traits.filter(SelfHealingTrait)).toHaveLength(1);
            earned.warm.veteranTrait.promoteToRank(0);earned.step(3);
            expect(earned.warm.healthTrait.getHitPoints()).toBe(109);
        }finally{disabled.dispose();earned.dispose();stock.dispose();}
    });
});
