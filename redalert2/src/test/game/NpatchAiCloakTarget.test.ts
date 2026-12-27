import {expect,test} from "bun:test";
import {runAiCloakTarget as run} from "../helpers/NpatchAiCloakTarget";
import {SuperWeaponStatus} from "@/game/SuperWeapon";
for(const weapon of ["LightningStorm","MultiMissile"] as const){
    for(const mode of ["hidden","revealed","uncloaked","hidden-only"] as const){
        test("B09 actual "+weapon+" AI launch: "+mode,()=>{
            const r=run("extended-169",weapon,mode);
            expect(r.before.botIsAi).toBe(true);expect(r.before.highCell).toEqual([29,19]);expect(r.afterMove.highCell).toEqual([29,23]);
            expect(r.afterMove.highId).toBe(r.before.highId);expect(r.before.highShrouded).toBe(false);expect(r.afterMove.highShrouded).toBe(false);
            // The cloaked actor is in the map visibility query; the actual
            // offensive targeting decision must reject its cloak state, not
            // just the shroud or missing registry entry.
            expect(r.afterMove.visible).toContain(r.before.highId);
            expect(r.before.highCloaked).toBe(mode!=="uncloaked");
            expect(r.afterMove.highCloaked).toBe(mode==="hidden"||mode==="hidden-only");
            if(mode==="revealed")expect(r.afterMove.cloaks.map(e=>e.cloaked)).toEqual([true,false]);
            if(mode==="hidden-only"){
                expect(r.after.visibleStates.every(s=>s.cloaked)).toBe(true);
                expect(r.after.status).toBe(SuperWeaponStatus.Ready);expect(r.after.tick-r.afterMove.tick).toBe(2000);
                expect(r.after.launches).toEqual([]);expect(r.after.impacts).toEqual([]);expect(r.after.hp).toEqual([100,null]);
            }else{
                const expected=mode==="hidden"?r.afterMove.lowCell:r.afterMove.highCell;
                expect(r.after.launches).toHaveLength(1);expect(r.after.impacts).toHaveLength(1);
                expect(r.after.launches[0].cell).toEqual(expected);expect(r.after.impacts[0].cell).toEqual(expected);
                expect(r.after.launches[0].cloaked).toBe(mode==="hidden");expect(r.after.launches[0].name).toBe("PROBE");
                expect(r.after.impacts[0].wh).toBe("EFFECTWH");
                expect(r.after.hp).toEqual(mode==="hidden"?[100,69]:[69,100]);
            }
            expect(run("none",weapon,mode)).toEqual(r);
        });
    }
}
