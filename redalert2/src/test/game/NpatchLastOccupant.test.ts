import {describe,expect,test} from "bun:test";
import {runLastOccupant,rebindLastOccupant} from "../helpers/NpatchLastOccupant";
type State=ReturnType<typeof runLastOccupant>["before"];
const significant=(s:State)=>s.assets.filter(a=>a.significant).map(a=>a.id);
const live=(s:State)=>{
    expect(s.blueDefeated).toBe(false);expect(s.combatant).toBe(true);expect(s.ended).toBe(false);
    expect(s.amberDefeated).toBe(false);expect(s.defeats).toEqual([]);
};
const garrisoned=(s:State)=>{
    live(s);expect(s.soldier.spawned).toBe(false);expect(s.soldier.dead).toBe(false);expect(s.soldier.hp).toBe(100);
    expect(s.shelter.owner).toBe("Blue");expect(s.shelter.temporary).toBe(true);
    expect(s.shelter.occupants).toEqual([s.soldier.id]);
    expect(s.assets.find(a=>a.id===s.shelter.id)).toMatchObject({significant:false,keepAlive:false,spawned:true});
    expect(s.assets.find(a=>a.id===s.soldier.id)).toMatchObject({significant:true,keepAlive:false,spawned:false,limbo:true,inTransport:false});
};
const defeat=(s:State)=>{
    expect(s.blueDefeated).toBe(true);expect(s.ended).toBe(true);expect(s.combatant).toBe(false);
    expect(s.amberDefeated).toBe(false);expect(s.assets).toEqual([]);
    expect(s.defeats).toEqual([{owner:"Blue",tick:s.tick-1}]);expect(s.soldier.dead).toBe(true);
};
describe("NPatch #169 B57: last infantry in a garrison and actual defeat",()=>{
    for(const edition of ["extended-169","none"] as const)for(const options of [{shortGame:false,anchor:false},{shortGame:false,anchor:true},{shortGame:true,anchor:true}]){
        test(edition+" "+JSON.stringify(options),()=>{
            const r=runLastOccupant({edition,...options}),id=r.before.soldier.id;
            live(r.initial);live(r.before);
            expect(r.before.shortGame).toBe(options.shortGame);
            expect(r.initial.assets.map(a=>a.id)).toContain(r.initial.startVehicle);
            expect(r.before.assets.map(a=>a.id)).not.toContain(r.before.startVehicle);
            expect(r.before.destructions).toEqual([{id:r.before.startVehicle,tick:expect.any(Number),by:"Amber"}]);
            expect(significant(r.before)).toEqual(options.anchor?[r.before.base,id]:[id]);
            expect(r.before.soldier.spawned).toBe(true);
            expect(r.before.shelter.owner).toBe(r.before.shelter.neutral);
            garrisoned(r.entered);garrisoned(r.held);
            expect(r.held.tick-r.entered.tick).toBe(120);
            expect(r.held.destructions).toEqual(r.before.destructions);
            expect(significant(r.held)).toEqual(options.anchor?[r.before.base,id]:[id]);
            if(!options.anchor)expect(r.held.assets.filter(a=>a.significant&&a.spawned)).toEqual([]);
            if(options.anchor){
                expect(r.held.assets.filter(a=>a.keepAlive).map(a=>a.id)).toEqual([r.before.base]);
                expect(r.after.sales).toEqual([{id:r.before.base,tick:r.held.tick,credits:r.held.credits+50}]);
                expect(r.after.credits-r.held.credits).toBe(50);
            }else expect(r.after.sales).toEqual([]);
            if(options.shortGame){
                defeat(r.after);expect(r.after.defeats[0].tick).toBeGreaterThan(r.after.sales[0].tick);
                expect(r.after.destructions[1]).toMatchObject({id,by:null});
                expect(r.left).toBeNull();expect(r.reentered).toBeNull();
            }else{
                expect(r.afterSale).not.toBeNull();expect(r.left).not.toBeNull();expect(r.reentered).not.toBeNull();
                const sold=r.afterSale!,left=r.left!,reentered=r.reentered!;
                garrisoned(sold);expect(significant(sold)).toEqual([id]);expect(sold.assets.filter(a=>a.significant&&a.spawned)).toEqual([]);
                live(left);expect(left.soldier.spawned).toBe(true);expect(left.soldier.id).toBe(id);expect(left.soldier.hp).toBe(100);
                expect(left.shelter.occupants).toEqual([]);expect(left.shelter.owner).toBe(left.shelter.neutral);
                expect(left.assets.map(a=>a.id)).toEqual([id]);garrisoned(reentered);expect(significant(reentered)).toEqual([id]);
                expect(reentered.destructions).toEqual(r.before.destructions);
                defeat(r.after);expect(r.after.destructions).toEqual([...r.before.destructions,{id,tick:expect.any(Number),by:"Amber"}]);
                expect(r.after.defeats[0].tick).toBeGreaterThanOrEqual(r.after.destructions[1].tick);
            }
        });
    }
    test("strict last-occupant rebind remains alive until actual final loss",()=>{
        const r=rebindLastOccupant();
        garrisoned(r.before);expect(significant(r.before)).toEqual([r.before.soldier.id]);
        expect(r.before.assets.filter(a=>a.significant&&a.spawned)).toEqual([]);
        defeat(r.after);expect(r.after.destructions[1]).toMatchObject({id:r.before.soldier.id,by:"Amber"});
        expect(r.after.defeats[0].tick).toBeGreaterThanOrEqual(r.after.destructions[1].tick);
        expect(r.compared).toBe(r.after.tick-r.before.tick);expect(r.compared).toBeGreaterThan(100);expect(r.equal).toBe(true);
    });
});
