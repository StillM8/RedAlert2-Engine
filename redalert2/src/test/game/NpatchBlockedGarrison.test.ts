import {describe,expect,test} from "bun:test";
import {runBlockedGarrison,rebindBlockedGarrison} from "../helpers/NpatchBlockedGarrison";

describe("NPatch Extended #169 B52: voluntary blocked garrison evacuation",()=>{
    for(const edition of ["extended-169","none"] as const)for(const owned of [false,true]){
        test(edition+" "+(owned?"owned":"temporarily occupied")+" structure retains actual entrants until sole exit reopens",()=>{
            const r=runBlockedGarrison({edition,owned});
            const ids=r.entered.people.map(p=>p.id);
            expect(ids.length).toBe(2);expect(new Set(ids).size).toBe(2);
            expect(r.entered.exits.filter(e=>!e.obstacles.length).map(e=>e.at)).toEqual([[24,22]]);
            const state=r.entered.occupation;
            expect(state.occupantObjectIds).toEqual(ids);
            expect(state.temporaryOccupation).toBe(!owned);
            if(!owned)expect(state.trueOwnerPlayerIndex).toBe(r.entered.originalOwnerIndex);
            expect(r.entered.owner).toBe("Blue");
            expect(r.closed.blocker.at).toEqual([24,22]);
            expect(r.closed.exits.every(e=>e.obstacles.length>0)).toBe(true);
            expect(r.closed.exits.find(e=>e.at[0]===24&&e.at[1]===22)?.obstacles).toEqual([r.closed.blocker.id]);
            for(const s of [r.closed,r.first,r.second,r.retained,r.opened]){
                expect(s.people).toEqual(r.entered.people);
                expect(s.occupation).toEqual(state);
                expect(s.owner).toBe("Blue");
                expect(s.hp).toBe(1000);
                expect(s.deaths).toEqual([]);
                expect(s.releases).toEqual([]);
            }
            expect(r.first.attempts).toEqual([r.closed.tick]);
            expect(r.second.attempts).toEqual([r.closed.tick,r.first.tick]);
            expect(r.retained.attempts).toEqual(r.second.attempts);
            expect(r.retained.tick-r.second.tick).toBe(60);
            for(const s of [r.first,r.second,r.retained])expect(s.exits.every(e=>e.obstacles.length>0)).toBe(true);
            expect(r.opened.blocker.at).toEqual([26,24]);
            expect(r.opened.exits.filter(e=>!e.obstacles.length).map(e=>e.at)).toEqual([[24,22]]);
            expect(r.evacuated.occupation.occupantObjectIds).toEqual([]);
            expect(r.evacuated.occupation.temporaryOccupation).toBe(false);
            expect(r.evacuated.owner).toBe(r.entered.originalOwner);
            expect(r.evacuated.people.map(p=>p.id)).toEqual(ids);
            expect(r.evacuated.people.every(p=>p.spawned&&!p.dead&&p.owned&&p.hp===100)).toBe(true);
            expect(r.evacuated.people.every(p=>p.at.join(",")!=="23,22")).toBe(true);
            expect(new Set(r.evacuated.people.map(p=>p.at.join(","))).size).toBe(2);
            expect(r.evacuated.attempts).toEqual([...r.second.attempts,r.opened.tick]);
            expect(r.evacuated.deaths).toEqual([]);
            expect(r.evacuated.releases).toEqual(ids.map(id=>({id,tick:r.opened.tick,at:[24,22]})));
            expect(r.reentered.people).toEqual(r.entered.people);
            expect(r.reentered.occupation).toEqual(state);
            expect(r.reentered.owner).toBe("Blue");
            expect(r.reentered.deaths).toEqual([]);
            expect(r.reentered.releases).toEqual(r.evacuated.releases);
        });
    }
    test("strict extension rebind preserves blocked occupants and actual later evacuation every tick",()=>{
        const r=rebindBlockedGarrison();
        expect(r.pre.occupation.occupantObjectIds.length).toBe(2);
        expect(r.pre.exits.every(e=>e.obstacles.length>0)).toBe(true);
        expect(r.pre.attempts.length).toBe(1);
        expect(r.after.attempts.length).toBe(3);
        expect(r.after.occupation.occupantObjectIds).toEqual([]);
        expect(r.after.owner).toBe(r.pre.originalOwner);
        expect(r.after.people.map(p=>p.id)).toEqual(r.pre.people.map(p=>p.id));
        expect(r.after.people.every(p=>p.spawned&&!p.dead&&p.owned&&p.hp===100)).toBe(true);
        expect(r.after.deaths).toEqual([]);
        expect(r.pre.releases).toEqual([]);
        expect(r.after.releases).toEqual(r.pre.people.map(p=>({id:p.id,tick:r.after.attempts[2],at:[24,22]})));
        expect(r.compared).toBe(r.after.tick-r.pre.tick);
        expect(r.compared).toBeGreaterThan(100);
        expect(r.equal).toBe(true);
    });
});
