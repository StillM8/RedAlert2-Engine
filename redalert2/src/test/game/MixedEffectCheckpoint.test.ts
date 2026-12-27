import {expect,test} from "bun:test";
import {Replay} from "@/network/gamestate/Replay";
import {mixedEffectCheckpoint} from "@/test/helpers/AuthoredMixedEffectCheckpoint";

test("two real attacks keep legacy EMP duration separate from ordinary shield, named armor, firepower and falloff, then cold-restore both effects",()=>{
    const live=mixedEffectCheckpoint();let cold:ReturnType<typeof mixedEffectCheckpoint>|undefined;
    try {
        expect(live.state()).toMatchObject({target:{body:200,shield:30,emp:0},witness:{body:200,shield:30,emp:0}});
        live.shootPulse();for(let n=0;n<50&&!live.empEvents.length;n++)live.step();
        const pulsed=live.state();
        expect(pulsed).toMatchObject({target:{body:200,shield:30},witness:{body:200,shield:30}});
        expect(live.empEvents.find(e=>e.which==="target")?.frames).toBe(30);
        expect(live.empEvents.find(e=>e.which==="witness")?.frames).toBe(22);
        live.shootOrdinary();for(let n=0;n<20&&live.state().target.body===200;n++)live.step();
        const atSave=live.state();
        expect(atSave.target.body).toBe(170);expect(atSave.witness.body).toBe(178);
        expect(atSave.target.shield).toBe(30);expect(atSave.witness.shield).toBe(30);
        expect(atSave.target.emp).toBeGreaterThan(0);expect(atSave.witness.emp).toBeGreaterThan(0);
        expect(live.shots.map(s=>s.weapon)).toEqual(["LegacyPulse","OrdinaryBlast"]);
        const r=new Replay();r.unserialize(live.checkpoint());cold=mixedEffectCheckpoint(r);cold.step(r.finishedTick);
        expect(cold.state()).toEqual(atSave);
        for(let i=0;i<40;i++){cold.step();live.step();expect(cold.state()).toEqual(live.state());}
        expect(cold.state()).toMatchObject({target:{body:170,shield:30,emp:0},witness:{body:178,shield:30,emp:0}});
        expect(live.shots.length).toBe(2);
    } finally{live.dispose();cold?.dispose();}
},30000);


test("legacy status-only pulse deliberately does not run ordinary external effect attachment in a mixed profile",()=>{
    const g=mixedEffectCheckpoint(undefined,true);
    try{
        g.shootPulse();for(let n=0;n<50&&!g.empEvents.length;n++)g.step();
        expect(g.empEvents.map(e=>e.frames).sort((a,b)=>a-b)).toEqual([22,30]);
        const after=g.state();expect(after.target.body).toBe(200);expect(after.witness.body).toBe(200);
        expect(after.target.shield).toBe(30);expect(after.witness.shield).toBe(30);
        expect(after.target.innate.external).toBeUndefined();expect(after.witness.innate.external).toBeUndefined();
        expect(after.target.innate.times.map((t:any)=>t.name)).toEqual(["MixedArmor"]);
        g.shootOrdinary();for(let n=0;n<20&&g.state().target.body===200;n++)g.step();
        expect(g.state().target.body).toBe(170);expect(g.state().witness.body).toBe(178);
    }finally{g.dispose();}
},30000);
