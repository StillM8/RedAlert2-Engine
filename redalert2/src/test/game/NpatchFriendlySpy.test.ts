import {describe,expect,test} from "bun:test";
import {OrderType} from "@/game/order/OrderType";
import {PointerType} from "@/engine/type/PointerType";
import {runFriendlySpy} from "../helpers/NpatchFriendlySpy";

describe("NPatch #169 B33: ordinary friendly spy/engineer cooperative order",()=>{
    for(const edition of ["extended-169","none"] as const)for(const kind of ["own","allied","enemy","capture-race"] as const)test(edition+" "+kind,()=>{
        const r=runFriendlySpy({edition,kind}),enemy=kind==="enemy",race=kind==="capture-race",friendly=!enemy&&!race;
        const {spy,engineer,work}=r.initial;
        expect(r.initial.credits).toBe(1000);expect(r.initial.hp).toBe(200);expect(r.initial.bonus).toBe(false);
        expect(r.initial.owner).toBe(kind==="own"?"Blue":kind==="allied"?"Azure":"Amber");expect(r.initial.friendly).toBe(friendly);
        expect(r.initial.events).toEqual([]);expect(r.initial.spyInside).toEqual([]);
        expect(spy).toMatchObject({owned:true,spawned:true,dead:false,hp:100});expect(engineer).toMatchObject({owned:true,spawned:true,dead:false,hp:100});
        expect(r.input.ids).toEqual(enemy?[spy.id]:[spy.id,engineer.id].sort((a,b)=>a-b));
        expect(r.input.clicked).toEqual([{orderType:friendly?OrderType.Repair:OrderType.Occupy,id:work}]);
        expect(r.input.pointer).toBe(friendly?PointerType.RepairMove:PointerType.Occupy);
        expect(r.input.early.spy.task).toBe(friendly?null:"InfiltrateBuildingTask");
        expect(r.input.early.engineer.task).toBe(enemy?null:race?"CaptureBuildingTask":"RepairBuildingTask");
        expect(r.contact.friendly).toBe(!enemy);
        expect(r.contact.hp).toBe(friendly?400:200);
        expect(r.contact.owner).toBe(race?"Blue":r.initial.owner);
        expect(r.contact.bonus).toBe(enemy);
        expect(r.contact.credits).toBe(1000);expect(r.after.credits).toBe(1000);
        expect(r.after.owner).toBe(r.contact.owner);expect(r.after.hp).toBe(r.contact.hp);
        expect(r.after.bonus).toBe(enemy);expect(r.after.events).toEqual(r.contact.events);
        expect(r.after.tick-r.contact.tick).toBe(150);
        const entry={kind:"entry",source:enemy?spy.id:engineer.id,tick:r.contact.tick-1};
        const effect=friendly?{kind:"repair",owner:"Blue",tick:r.contact.tick-1}:race?
            {kind:"capture",oldOwner:"Amber",owner:"Blue",tick:r.contact.tick-1}:
            {kind:"infiltration",source:spy.id,tick:r.contact.tick-1};
        expect(r.after.events).toEqual([entry,effect]);
        if(enemy){
            expect(r.after.spy).toMatchObject({id:spy.id,owned:false,spawned:false});
            expect(r.after.engineer).toMatchObject({id:engineer.id,owned:true,spawned:true,hp:100,dead:false});
            expect(r.after.spyInside.length).toBeGreaterThan(0);
            expect(r.after.spyInside.at(-1)).toBe(r.contact.tick-1);
            expect(r.raw).toBeNull();
        }else{
            expect(r.after.engineer).toMatchObject({id:engineer.id,owned:false,spawned:false});
            expect(r.after.spy).toMatchObject({id:spy.id,owned:true,spawned:true,hp:100,dead:false,task:null});
            expect(r.after.spy.at).not.toEqual([25,22]);
            if(race){
                // The spy was genuinely approaching when the owner changed,
                // later reached the new friendly footprint and was sent outside.
                expect(r.contact.spy.task).toBe("InfiltrateBuildingTask");
                expect(r.contact.spyInside).toEqual([]);
                expect(r.after.spyInside.length).toBeGreaterThan(0);
                expect(r.after.spyInside[0]).toBeGreaterThan(r.contact.tick);
                expect(r.after.spyInside.at(-1)).toBeLessThan(r.after.tick);
            }else{
                expect(r.after.spy.at).toEqual(spy.at);
                expect(r.after.spyInside).toEqual([]);
            }
            expect(r.raw).not.toBeNull();
            expect(r.raw!.spy).toEqual(r.after.spy);
            expect(r.raw!.spyInside).toEqual(r.after.spyInside);
            expect(r.raw!.events).toEqual(r.after.events);
            expect(r.raw!.owner).toBe(r.after.owner);expect(r.raw!.hp).toBe(r.after.hp);
            expect(r.raw!.bonus).toBe(false);expect(r.raw!.credits).toBe(1000);
        }
        expect(r.paid).toBe(160);
        expect(r.scout).toMatchObject({rank:enemy?1:0,owner:"Blue",hp:100,value:160});
        expect(r.produced).toEqual([{id:r.scout.id,rank:r.scout.rank,value:160,tick:expect.any(Number)}]);
    });
});
