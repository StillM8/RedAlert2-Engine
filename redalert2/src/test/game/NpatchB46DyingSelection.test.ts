import {expect,test} from "bun:test";
import {runB46Selection} from "@/test/helpers/NpatchB46DyingSelection";
for(const edition of ["extended-169","none"] as const)for(const preselected of [false,true])for(const lethal of [false,true]){
    test(`B46 ${edition} live-to-${lethal?"dying":"injured"} infantry, initially selected=${preselected}`,()=>{
        const r=runB46Selection(edition,lethal,preselected);
        expect(r.alive.pick).toBe(r.id);expect(r.alive.box).toEqual([r.id]);expect(r.alive.state.hover).toBe(r.id);
        expect(r.before.selected).toEqual(preselected?[r.id]:[]);
        expect(r.impact.elevation).toBeGreaterThan(0);expect(r.impact.present).toBe(true);expect(r.impact.destroyed).toBe(false);
        if(lethal){
            expect(r.impact.hp).toBe(0);expect(r.impact.crashing).toBe(true);
            expect(r.staleHover.hover).toBeNull();expect(r.staleHover.selected).toEqual([]);
            expect(r.afterHit.pick).toBeNull();expect(r.afterHit.box).toEqual([]);expect(r.afterHit.state.hover).toBeNull();
            expect(r.accepted).toBe(false);expect(r.afterClick.selected).toEqual([]);
            expect(r.settled).toEqual({destroyed:true,present:false});expect(r.afterDeath.rawSelected).toBe(false);
        }else{
            expect(r.impact.hp).toBe(7);expect(r.impact.crashing).toBe(false);
            expect(r.staleHover.hover).toBe(r.id);expect(r.staleHover.selected).toEqual(preselected?[r.id]:[]);
            expect(r.afterHit.pick).toBe(r.id);expect(r.afterHit.box).toEqual([r.id]);expect(r.afterHit.state.hover).toBe(r.id);
            // An already-selected live unit remains selected; force-select
            // makes the ordinary click valid in both initial states.
            expect(r.accepted).toBe(true);expect(r.afterClick.selected).toEqual([r.id]);expect(r.afterClick.modelSelected).toBe(true);
            expect(r.settled).toEqual({destroyed:false,present:true});
        }
        console.log(JSON.stringify({edition,lethal,preselected,...r}));
    });
}
