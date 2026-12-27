import {expect,test} from "bun:test";
import {runB16AlternateFactory} from "@/test/helpers/NpatchB16AlternateFactory";
import {BuildStatus} from "@/game/gameobject/Building";
import {FactoryStatus} from "@/game/gameobject/trait/FactoryTrait";
import {QueueStatus} from "@/game/player/production/ProductionQueue";
for(const edition of ["extended-169","none"] as const)for(const kind of ["alternate-open","both-blocked","primary-only"] as const){
    test(`B16 paid crowded primary alternate ${edition} / ${kind}`,()=>{
        const r=runB16AlternateFactory(edition,kind),A=r.initial.fields[0].id,B=r.initial.fields[1].id;
        expect(r.initial.credits).toBe(1000);expect(r.initial.primary).toBe(A);
        expect(r.initial.fields.map(f=>[f.build,f.status])).toEqual([[BuildStatus.Ready,FactoryStatus.Idle],[BuildStatus.Ready,FactoryStatus.Idle]]);
        expect(r.firstDelivery.units[0].inA).toBe(true);expect(r.firstDelivery.fields[0].status).toBe(FactoryStatus.Delivering);
        expect(r.births.every(b=>b.build===BuildStatus.Ready&&b.paid===100&&b.value===100&&b.owner==="Blue"&&b.hp===100)).toBe(true);
        expect(new Set(r.births.map(b=>b.id)).size).toBe(r.births.length);
        if(kind==="alternate-open"){
            expect(r.births.map(b=>b.facilityId)).toEqual([A,B,A]);expect(r.routed!.units[0].inA).toBe(true);
            expect(r.sales.map(s=>s.facility)).toEqual(["FIELD_A"]);expect(r.settled.credits).toBe(750);
        }else if(kind==="both-blocked"){
            expect(r.births.map(b=>b.facilityId)).toEqual([A,B,B]);expect(r.atBlockedSecond!.units.map(u=>[u.inA,u.inB])).toEqual([[true,false],[false,true]]);
            expect(r.held?.credits).toBe(700);expect(r.held?.queue).toEqual({status:QueueStatus.Ready,size:1,spent:100,progress:1});
            expect(r.holdTicks).toBe(180);expect(r.holdConsistent).toBe(true);expect(r.routed!.units[0].inA).toBe(true);expect(r.routed!.units[1].inB).toBe(false);
            expect(r.sales.map(s=>s.facility)).toEqual(["FIELD_B","FIELD_A"]);expect(r.settled.credits).toBe(800);
        }else{
            expect(r.births.map(b=>b.facilityId)).toEqual([A,A]);expect(r.held?.credits).toBe(800);expect(r.held?.queue).toEqual({status:QueueStatus.Ready,size:1,spent:100,progress:1});
            expect(r.holdTicks).toBe(180);expect(r.holdConsistent).toBe(true);expect(r.sales.map(s=>s.facility)).toEqual(["FIELD_A"]);expect(r.settled.credits).toBe(850);
        }
        expect(r.sales.every(s=>s.refund===50)).toBe(true);
        expect(r.routed?.primary).toBe(A);expect(r.settled.primary).toBe(A);
        expect(r.primaryUnchanged).toBe(true);expect(r.primaryChanges).toEqual([]);expect(r.physicalPositions.every(n=>n>2)).toBe(true);
        expect(r.settled.units.every(u=>u.live&&!u.inA&&!u.inB&&u.hp===100&&u.owner==="Blue"&&u.value===100)).toBe(true);
        expect(r.settled.fields.map(f=>f.status)).toEqual([FactoryStatus.Idle,FactoryStatus.Idle]);
        expect(r.settled.queue.size).toBe(0);expect(r.settled.births).toBe(r.births.length);
        console.log(JSON.stringify({edition,kind,...r}));
    });
}
