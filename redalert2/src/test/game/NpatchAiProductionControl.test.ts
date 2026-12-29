import {describe,expect,test} from "bun:test";
import {aiProductionControl as start} from "../helpers/NpatchAiProductionControl";
import {BuildStatus} from "@/game/gameobject/Building";
import {QueueStatus} from "@/game/player/production/ProductionQueue";

describe("#169 F04 ordinary AI paid production",()=>{
    for(const parallel of [undefined,"yes","no","invalid"])for(const limitation of [undefined,"yes","no","invalid"])test(`independent readers: ${parallel}/${limitation}`,()=>{
        const g=start({parallel,limitation});try{
            expect(g.flags()).toEqual({parallel:parallel==="yes",limits:limitation==="yes"});
        }finally{g.dispose();}
    });
    test("non-selected edition ignores both tags",()=>{
        const g=start({edition:"none",parallel:"yes",limitation:"yes"});try{
            expect(g.flags()).toEqual({parallel:false,limits:false});
            expect(g.read().ai).toBe(true);
        }finally{g.dispose();}
    });
    for(const opts of [{parallel:"yes",limitation:"yes"},{parallel:"no",limitation:"yes"},{parallel:"yes",limitation:"no"},{edition:"none" as const,parallel:"yes",limitation:"yes"}])test(`AI zero cap availability agrees with strict request: ${JSON.stringify(opts)}`,()=>{
        const g=start({...opts,limit:0});try{
            const strict=opts.edition!=="none"; // Proven selected ordinary zero-cap route is hidden under either switch; stock unchanged.
            const before=g.read();expect(before.ai).toBe(true);
            expect(before.available.includes("COURIER")).toBe(!strict);
            g.purchase(2);g.step(100);
            const after=g.read();expect(after.count).toBe(0);expect(after.credits).toBe(before.credits);
            expect(after.birth).toEqual([]);
            expect(after.available).not.toContain("BLOCKED");
        }finally{g.dispose();}
    });
    for(const limit of [1,-1])for(const parallel of ["no","yes"])for(const unfinished of [false,true])test(`cap ${limit}, disableParallel ${parallel}, unfinished ${unfinished}`,()=>{
        const g=start({parallel,limitation:"yes",limit,factories:2,unfinished});try{
            const before=g.read();
            expect(before.factories).toHaveLength(2);
            expect(before.factories.some(f=>f.status===BuildStatus.BuildUp)).toBe(unfinished);
            expect(before.available).toContain("COURIER");
            g.purchase(3);expect(g.read().count).toBe(1);
            g.wait(()=>g.read().birth.length===1);g.step(50);
            const paid=g.read();
            expect(paid.birth).toHaveLength(1);expect(paid.birth[0].spent).toBe(120);
            expect(paid.birth[0].source).toBe(before.factories[0].id);
            expect(paid.credits).toBe(before.credits-120);expect(paid.units).toHaveLength(1);
            expect(paid.available).not.toContain("COURIER");
            g.purchase();expect(g.read().count).toBe(0);
            g.destroyCourier();expect(g.read().available.includes("COURIER")).toBe(limit>0);
            const dead=g.read();
            g.purchase();if(limit>0){
                g.wait(()=>g.read().birth.length===2);g.step(50);
                expect(g.read().units).toHaveLength(1);
                expect(g.read().credits).toBe(paid.credits-120);
                expect(g.read().birth[1].id).not.toBe(paid.birth[0].id);
            }else{g.step(100);expect(g.read().credits).toBe(dead.credits);expect(g.read().birth).toEqual(dead.birth);expect(g.read().limited).toBe(1);}
        }finally{g.dispose();}
    });
    test("disabled parallel flag does not change paid cadence or Phobos speed bonus",()=>{
        const run=(parallel:string,phobos:boolean)=>{
            const g=start({parallel,limitation:"yes",factories:2,limit:2,phobos});try{
                const before=g.read();g.purchase();
                g.wait(()=>g.read().birth.length===1);return {ticks:g.read().birth[0].tick-before.tick,spent:before.credits-g.read().credits};
            }finally{g.dispose();}
        };
        const plain=run("no",false),mixed=run("no",true);
        expect(run("yes",false)).toEqual(plain);expect(run("yes",true)).toEqual(mixed);
        expect(plain.spent).toBe(120);expect(mixed.spent).toBe(120);expect(mixed.ticks).toBeGreaterThan(plain.ticks);
    });
    for(const edition of ["extended-169","none"] as const)test("human zero cap remains forbidden / "+edition,()=>{
        const g=start({human:true,edition,limitation:"yes",parallel:"yes",limit:0});try{
            expect(g.read().ai).toBe(false);expect(g.read().available).not.toContain("COURIER");
            const before=g.read();g.purchase();g.step(100);
            expect(g.read().birth).toHaveLength(0);expect(g.read().credits).toBe(before.credits);
        }finally{g.dispose();}
    });
    test("outside scoped ordinary paid building policy, default-off zero planner and rejected paid production remain distinct",()=>{
        const g=start({parallel:"yes",limitation:"no",missingPrereq:true,factories:2});try{
            const before=g.read();expect(before.ai).toBe(true);expect(before.available).toContain("ZEROARM");expect(before.available).not.toContain("COURIER");
            g.purchase();g.step(400);expect(g.read().birth).toEqual([]);expect(g.read().credits).toBe(before.credits);
        }finally{g.dispose();}
    });
    test("no valid AI build despite two flags: missing defensive and vehicle prerequisites",()=>{
        const g=start({parallel:"yes",limitation:"yes",missingPrereq:true,factories:2});try{
            const before=g.read();expect(before.ai).toBe(true);
            expect(before.available).not.toContain("COURIER");expect(before.available).not.toContain("BLOCKED");
            expect(before.available).not.toContain("ZEROARM");expect(before.available).toEqual([]);
            g.purchase();expect(g.read().count).toBe(0);
            g.step(400);expect(g.read().birth).toEqual([]);expect(g.read().status).toBe(QueueStatus.Idle);
            expect(g.read().credits).toBe(before.credits);expect(g.read().available).toEqual([]);
        }finally{g.dispose();}
    });
});
