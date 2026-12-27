import {test,expect} from "bun:test";
import {runSwimmingSuppression as run} from "../helpers/NpatchSwimmingSuppression";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { SequenceType } from "@/game/art/SequenceType";
for(const fromShore of [false,true])test("#169 amphibious swimmer stays upright after genuine hit: shoreline entry "+fromShore,()=>{
    const r=run({fromShore});
    expect(r.before.zone).toBe(ZoneType.Water);expect(r.before.stance).toBe(StanceType.None);expect(r.before.idle).toBe(true);
    expect(r.hit.hp).toBe(280);expect(r.shots).toHaveLength(1);expect(r.impacts).toHaveLength(1);
    expect(r.hit.stance).toBe(StanceType.None);expect(r.hit.suppressed).toBe(false);expect(r.transition).toBe(null);
    expect(r.hit.stillSequence).toBe(SequenceType.Tread);expect(r.after.every(s=>s.stance===StanceType.None)).toBe(true);
});
for(const cfg of [{stock:true},{land:true},{stock:true,land:true}])test("ordinary suppression control: "+JSON.stringify(cfg),()=>{
    const r=run(cfg);expect(r.hit.hp).toBe(280);expect(r.hit.stance).toBe(StanceType.Prone);expect(r.transition).toBe(SequenceType.Down);
    expect(r.hit.suppressed).toBe(true);expect(r.after.at(-1)!.suppressed).toBe(false);
});
for(const cfg of [{fearless:true},{preventScatter:true},{stock:true,preventScatter:true}])test("existing suppression opt-out: "+JSON.stringify(cfg),()=>{
    const r=run(cfg);expect(r.hit.hp).toBe(280);expect(r.hit.stance).toBe(StanceType.None);expect(r.hit.suppressed).toBe(false);expect(r.transition).toBe(null);
});
test("#169 swimming move after real hit matches normal speed, unlike stock prone crawl",()=>{
    const fixed=run({move:true}),ordinary=run({move:true,preventScatter:true}),stock=run({stock:true,move:true});
    expect(fixed.hit.hp).toBe(280);expect(stock.hit.hp).toBe(280);
    expect(fixed.after.map(s=>s.position)).toEqual(ordinary.after.map(s=>s.position));
    expect(fixed.after[0].position[0]-fixed.hit.position[0]).toBe(20);
    expect(stock.after[0].position[0]-stock.hit.position[0]).toBe(10);
    expect(fixed.after.at(-1)!.position[0]).toBeGreaterThan(stock.after.at(-1)!.position[0]);
    expect(fixed.after.every(s=>s.zone===ZoneType.Water)).toBe(true);
    expect(fixed.after.map(s=>s.hash)).toEqual(run({move:true}).after.map(s=>s.hash));
});
