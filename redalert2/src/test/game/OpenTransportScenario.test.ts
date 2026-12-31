import {expect,test} from "bun:test";
import {startOpenTransportScenario,type OpenTransportCase} from "@/test/helpers/OpenTransportScenario";
export const transportCases:Array<[OpenTransportCase,string,number,number]>=[
    ["default","RiderPrimary",20,1],["primary-bonus","RiderPrimary",30,1],
    ["secondary-bonus","RiderSecondary",60,1],["elite-secondary","RiderEliteSecondary",90,1],
    ["no-multiplier","RiderSecondary",40,1],["audited-global","RiderSecondary",110,1],
    ["missing-secondary","OwnShot",10,0],["closed-transport","OwnShot",10,0],["unsafe-secondary","OwnShot",10,0],
];
for(const [name,weapon,damage,armed] of transportCases) test("live transport fire: "+name,()=>{
    const g=startOpenTransportScenario(name);
    try {
        expect(g.read().weapon).toBe("OwnShot");
        g.board();const loaded=g.step(100);
        expect(loaded.passengers).toBe(1);expect(loaded.armedRiders).toBe(armed);
        expect(loaded.weapon).toBe(weapon);
        const before=loaded.hp;g.attack();
        for(let i=0;i<100&&g.read().hp===before;i++)g.step(1);
        expect(g.read().hp).toBe(before-damage/10);
        g.evacuate();const empty=g.step(100);
        expect(empty.passengers).toBe(0);expect(empty.weapon).toBe("OwnShot");
        expect(empty.armedRiders).toBe(0);
        if(armed) {
            g.attack();
            for(let i=0;i<100&&g.read().hp===empty.hp;i++)g.step(1);
            expect(g.read().hp).toBe(empty.hp-1);
        }
    }finally{g.dispose();}
});


for(const mode of ["front","rear","blocked"] as const)test("stock voluntary transport evacuation with "+mode+" only opening",()=>{
    const g=startOpenTransportScenario("closed-transport",{npatchEdition:"none",evacuationRing:mode});
    try{
        const r=g.evacuationProbe();
        expect(r.boarded.hold.heldUnitIds).toEqual([r.before.rider.id]);
        expect(r.boarded.hold.loadQueueUnitIds).toEqual([]);
        expect(r.boarded.entries).toHaveLength(1);
        expect(r.boarded.rider).toMatchObject({id:r.before.rider.id,spawned:false,dead:false,limbo:true,hp:100,owner:r.before.rider.owner});
        expect(r.ready.host.tile).toEqual(r.before.host.tile);
        expect(r.ready.host.direction).toBe(r.before.host.direction);
        expect(r.final.host.tile).toEqual(r.ready.host.tile);
        expect(r.final.host.hp).toBe(r.ready.host.hp);
        expect(r.final.host.owner).toBe(r.ready.host.owner);
        expect(r.final.deaths).toEqual([]);
        if(mode==="blocked"){
            expect(r.ready.geometry.every(t=>!t.legal&&t.obstacles.length>0)).toBe(true);
            expect(r.final.hold).toEqual(r.ready.hold);
            expect(r.final.rider).toEqual(r.ready.rider);
            expect(r.final.leaves).toEqual([]);
            expect(r.final.spawns).toEqual([]);
        }else{
            expect(r.ready.geometry.filter(t=>t.legal).map(t=>t.at)).toEqual([r.opening]);
            expect(r.opening).toEqual(mode==="front"?r.frontCell:r.rearCell);
            expect(r.final.hold.heldUnitIds).toEqual([]);
            expect(r.final.hold.loadQueueUnitIds).toEqual([]);
            expect(r.final.rider).toMatchObject({id:r.before.rider.id,spawned:true,dead:false,limbo:false,hp:100,owner:r.before.rider.owner});
            expect(r.final.leaves).toHaveLength(1);
            expect(r.final.leaves[0].id).toBe(r.ready.host.id);
            expect(r.final.spawns).toEqual([{tick:r.final.leaves[0].tick,id:r.before.rider.id,at:r.opening}]);
        }
    }finally{g.dispose();}
},30000);
