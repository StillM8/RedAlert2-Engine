import {describe,test,expect} from "bun:test";
import {gateCases,gateSkirmish} from "../helpers/AresGateSkirmish";
describe("documented Ares friendly ground gate and authored sound direction",()=>{
    for(const mode of gateCases)test(mode,()=>{
        const r=gateSkirmish(mode),entry=r.positions.find(x=>x.cell[0]===25);
        console.log("GATE",mode,JSON.stringify({obstacles:r.obstacles,entry,sounds:r.sounds,boundaries:r.boundaries,end:r.end}));
        expect(r.door.present).toBe(true);expect(r.door.hp).toBe(500);expect(r.end.hp).toBe(200);
        expect(r.teleports).toEqual([]);
        if(mode==="hostile"||mode==="infantry-hostile"){
            expect(entry).toBeUndefined();expect(r.end.cell).toEqual([24,25]);expect(r.sounds).toEqual([]);
            expect(r.obstacles.map(x=>x.name)).toEqual(["DOOR"]);return;
        }
        expect(r.obstacles).toEqual([]);expect(r.end.cell).toEqual([28,25]);expect(r.end.state).toEqual([]);
        expect(entry).toBeDefined();expect(r.positions.every(x=>x.cell[1]===25)).toBe(true);
        if(mode.startsWith("passable")){expect(r.sounds).toEqual([]);expect(r.end.open).toBeNull();return;}
        expect(r.end.open).toBe(false);
        if(mode==="no-sounds"){expect(r.sounds).toEqual([]);expect(r.states.some(s=>s.open===true)).toBe(true);return;}
        expect(r.sounds.map(e=>e.key)).toEqual(mode==="global"?["GlobalOpen","GlobalClose"]:mode==="mixed"?["AuthoredOpen","GlobalClose"]:mode==="mixed-up"?["GlobalOpen","AuthoredClose"]:["AuthoredOpen","AuthoredClose"]);
        expect(r.sounds.map(e=>e.gate)).toEqual([true,false]);
        if(mode==="break-before"||mode==="break-late"){
            const reform=r.boundaries.find(x=>x.change==="before-reform");
            expect(reform.cell).toEqual([24,25]);expect(reform.actors).toEqual([]);expect(reform.friendly).toBe(false);
            expect(entry.t).toBeGreaterThan(180);
            expect(r.positions.every(x=>x.cell[0]!==25||x.friendly)).toBe(true);
            if(mode==="break-late"){
                const before=r.boundaries.find(x=>x.change==="before-break"),after=r.boundaries.find(x=>x.change==="after-break-turn");
                expect(before.waypoint).toEqual([25,25]);expect(before.reserved).toContainEqual([25,25]);
                expect(after.cell).toEqual(before.cell);expect(after.offset).toEqual(before.offset);
                expect(after.reserved).toEqual([]);expect(after.waypoint).toBeNull();
            }
        }else if(mode==="break-on-cell"){
            expect(entry.friendly).toBe(true);expect(r.sounds.map(e=>e.tick)).toEqual([57,58]);
            expect(r.boundaries.find(x=>x.change==="after-break-turn").cell).toEqual([25,25]);
            expect(r.end.friendly).toBe(false);
        }else if(mode==="start-on-gate"){
            expect(r.sounds.map(e=>e.tick)).toEqual([0,32]);
        }else if(mode!=="infantry"){
            expect(entry.t).toBe(57);expect(r.sounds.map(e=>e.tick)).toEqual([57,68]);
        }
    },30000);
});
