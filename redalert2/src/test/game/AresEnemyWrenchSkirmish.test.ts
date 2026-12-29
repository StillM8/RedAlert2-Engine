import { describe, expect, test } from "bun:test";
import { enemyWrenchSkirmish,wrenchCases } from "@/test/helpers/AresEnemyWrenchSkirmish";
const all=(yes:boolean)=>({enemy:yes,owner:yes,ally:yes,observer:yes,unbound:yes,enemyAgain:yes});
const friendly={enemy:false,owner:true,ally:true,observer:true,unbound:true,enemyAgain:false};

describe("Ares EnemyWrench world/overlay qualification",()=>{
    for (const mode of wrenchCases) {
        const r=enemyWrenchSkirmish(mode);
        test(`${mode}: two real repair clicks, owner paid and repaint leaves simulation unchanged`,()=>{
            expect(r.clicks).toBe(2);expect(r.allied).toBe(true);
            expect(r.initial.state.enabled).toBe(false);expect(r.repairing.state.enabled).toBe(true);
            expect(r.repairing.state.credits).toBeLessThan(r.initial.state.credits);
            expect(r.cancelled.state.enabled).toBe(false);
            for(const sample of [r.initial,r.repairing,r.changed,r.recovered,r.cancelled])if(sample)expect(sample.presentationOnly).toBe(true);
        });
        test(`${mode}: initial, active and cancelled cue visibility`,()=>{
            expect(r.authoredFlag).toBe(mode!=="no");expect(r.initial.views).toEqual(all(false));
            expect(r.repairing.views).toEqual(mode==="no"?friendly:all(true));
            expect(r.cancelled.views).toEqual(all(false));expect(r.counters.stale).toBe(0);
            expect(r.counters.created).toBe(r.counters.disposed);
        });
        if(mode==="no")test("changing live alliance changes the cue on the next render",()=>expect(r.alliance).toEqual({hostile:false,restored:true}));
        if(mode==="cloaked")test("actual cloaking hides only the enemy repair cue",()=>{
            expect(r.changed.state.cloaked).toBe(true);expect(r.changed.state.enabled).toBe(true);expect(r.changed.views).toEqual(friendly);
        });
        if(mode==="temporal")test("actual temporal attack removes all cues; Stop restores eligible views",()=>{
            expect(r.changed.state.warped).toBe(true);expect(r.changed.state.enabled).toBe(true);expect(r.changed.views).toEqual(all(false));
            expect(r.recovered.state.warped).toBe(false);expect(r.recovered.state.enabled).toBe(true);expect(r.recovered.views).toEqual(all(true));
        });
    }
});
