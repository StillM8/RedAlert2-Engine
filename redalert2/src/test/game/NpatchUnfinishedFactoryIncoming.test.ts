import {describe,expect,test} from "bun:test";
import {OrderType} from "@/game/order/OrderType";
import {BuildStatus} from "@/game/gameobject/Building";
import {QueueStatus} from "@/game/player/production/ProductionQueue";
import {startUnfinishedFactory,runUnfinishedFactory,rebindUnfinishedFactory} from "../helpers/NpatchUnfinishedFactoryIncoming";

describe("NPatch #169 B49: actual paid vehicle delivery from a completed factory",()=>{
    for(const edition of ["extended-169","none"] as const)for(const kind of ["unfinished-primary","ready-primary","sole-unfinished","select-after-ready","routed-only"] as const)test(edition+" "+kind,()=>{
        const r=runUnfinishedFactory({edition,kind}),sole=kind==="sole-unfinished",late=kind==="select-after-ready",routed=kind==="routed-only",select=kind==="unfinished-primary"||late;
        const old=r.initial.old,fresh=r.placed.fresh!,birth=r.delivered.paidBirths[0],ready=r.settled.statuses.find(s=>s.id===fresh.id&&s.status===BuildStatus.Ready);
        expect(r.initial.credits).toBe(1000);expect(r.initial.primary).toBe(old?.id??null);
        expect(r.initial.fresh).toBeNull();expect(!!old).toBe(!sole);
        if(old)expect(old.status).toBe(BuildStatus.Ready);
        expect(r.paidPlacement).toEqual({spent:240,credits:760});
        expect(fresh.status).toBe(BuildStatus.BuildUp);expect(fresh.name).toBe("FIELD_B");
        expect(r.placed.placements).toEqual([{id:fresh.id,tick:r.placed.tick-1,at:[26,22],status:BuildStatus.BuildUp}]);
        expect(r.placed.primary).toBe(old?.id??fresh.id);
        if(select){
            expect(r.input).not.toBeNull();expect(r.input.ids).toEqual([fresh.id]);
            expect(r.input.clicked).toEqual([{orderType:OrderType.Deploy,id:fresh.id}]);expect(r.input.clickedOk).toBe(true);
            expect(r.input.state.primary).toBe(fresh.id);
            expect(r.input.state.fresh.status).toBe(late?BuildStatus.Ready:BuildStatus.BuildUp);
            expect(r.input.state.primaryEvents).toEqual([{id:fresh.id,status:late?BuildStatus.Ready:BuildStatus.BuildUp,tick:r.input.state.tick-1}]);
        }else expect(r.input).toBeNull();
        expect(r.queued.queue.size).toBe(1);expect(r.queued.queue.status).toBe(QueueStatus.Active);
        if(routed)expect(r.queued.queue.spent).toBe(0);
        expect(r.firstPaidReady).not.toBeNull();expect(r.firstPaidReady!.queue).toEqual({status:QueueStatus.Ready,size:1,spent:120,progress:1});
        expect(r.firstPaidReady!.credits).toBe(640);expect(r.firstPaidReady!.paidBirths).toEqual([]);
        expect(r.firstPaidReady!.couriers).toEqual([]);
        expect(r.delivered.paidBirths.length).toBe(1);expect(r.delivered.queue).toEqual({status:QueueStatus.Idle,size:0,spent:null,progress:null});
        expect(birth).toMatchObject({owner:"Blue",hp:100,value:120,queueStatus:QueueStatus.Ready,spent:120,credits:640});
        expect(r.delivered.credits).toBe(640);expect(ready).toBeDefined();
        const expectReady=edition==="extended-169"||kind==="ready-primary"||late||routed;
        expect(birth.facility.status).toBe(expectReady?BuildStatus.Ready:BuildStatus.BuildUp);
        if(kind==="ready-primary"||(kind==="unfinished-primary"&&edition==="extended-169")){
            expect(birth.facility.id).toBe(old!.id);
            expect(birth.tick).toBeLessThan(ready!.tick);
        }else{
            expect(birth.facility.id).toBe(fresh.id);
            if(sole&&edition==="extended-169"){
                expect(r.firstPaidReady!.fresh.status).toBe(BuildStatus.BuildUp);
                expect(birth.tick).toBeGreaterThan(r.firstPaidReady!.tick);
                expect(birth.tick).toBeGreaterThanOrEqual(ready!.tick);
                expect(r.heldPaidTicks).toBeGreaterThan(300);expect(r.heldPaidConsistent).toBe(true);
            }else if(late||routed)expect(birth.tick).toBeGreaterThan(ready!.tick);
            else expect(birth.tick).toBeLessThan(ready!.tick);
        }
        if(routed)expect(r.firstPaidReady!.fresh.status).toBe(BuildStatus.Ready);
        expect(r.settled.primary).toBe(select||sole?fresh.id:old!.id);
        expect(r.settled.paidBirths).toEqual(r.delivered.paidBirths);
        expect(r.settled.credits).toBe(640);expect(r.settled.couriers.length).toBe(1);
        expect(r.settled.couriers[0]).toMatchObject({id:birth.id,owner:"Blue",spawned:true,hp:100,dead:false,task:null});
        expect(r.settled.couriers[0].at).not.toEqual(birth.at);
        expect(r.settled.fresh?.delivering).toBeNull();
        if(old)expect(r.settled.old?.delivering).toBeNull();
    });
    test("strict rebind of a fully paid Ready ticket holds it until actual factory readiness",()=>{
        const r=rebindUnfinishedFactory(),birth=r.first.delivered.paidBirths[0];
        expect(r.pre.fresh.status).toBe(BuildStatus.BuildUp);
        expect(r.pre.queue).toEqual({status:QueueStatus.Ready,size:1,spent:120,progress:1});
        expect(r.pre.credits).toBe(640);expect(r.pre.couriers).toEqual([]);
        expect(birth.facility.status).toBe(BuildStatus.Ready);
        expect(r.first.heldPaidTicks).toBeGreaterThan(300);expect(r.first.heldPaidConsistent).toBe(true);
        expect(r.first.settled.paidBirths).toEqual([birth]);expect(r.first.settled.credits).toBe(640);
        expect(r.first.settled.couriers).toHaveLength(1);expect(r.first.settled.couriers[0].id).toBe(birth.id);
        expect(r.compared).toBeGreaterThan(400);expect(r.equal).toBe(true);
    },30000);
});

describe("B49 paid queue transitions",()=>{
    test("an unfinished selected factory which completes during production becomes the exit",()=>{
        const g=startUnfinishedFactory({shortBuildup:true});try {
            expect(g.read().fresh!.status).toBe(BuildStatus.BuildUp);
            g.wait(()=>g.read().fresh!.status===BuildStatus.Ready,"preferred facility did not complete");
            const during=g.read();
            expect(during.queue.status).toBe(QueueStatus.Active);
            expect(during.queue.spent!).toBeGreaterThan(0);expect(during.queue.spent!).toBeLessThan(120);
            expect(during.credits+during.queue.spent!).toBe(760);expect(during.paidBirths).toHaveLength(0);
            const {settled}=g.finish();
            expect(settled.paidBirths).toHaveLength(1);
            expect(settled.paidBirths[0].facility.id).toBe(during.primary);
            expect(settled.credits).toBe(640);
        }finally{g.dispose();}
    });
    test("losing the completed alternate holds the paid item until the selected facility opens",()=>{
        const g=startUnfinishedFactory();try {
            const paid=g.awaitReady();expect(paid.old!.status).toBe(BuildStatus.Ready);
            expect(paid.fresh!.status).toBe(BuildStatus.BuildUp);
            g.destroyFactory("FIELD_A");g.step(15);
            expect(g.read().queue).toEqual(paid.queue);expect(g.read().primary).toBe(paid.primary);
            expect(g.read().credits).toBe(640);expect(g.read().paidBirths).toHaveLength(0);
            const {settled}=g.finish();
            expect(settled.paidBirths).toHaveLength(1);
            expect(settled.paidBirths[0].facility).toMatchObject({id:paid.primary,status:BuildStatus.Ready});
            expect(settled.credits).toBe(640);
        }finally{g.dispose();}
    });
    test("cancel the fully paid held ticket, refund exactly once, requeue one ordinary vehicle",()=>{
        const g=startUnfinishedFactory({kind:"sole-unfinished"});try {
            g.awaitReady();g.step(4);
            expect(g.read().queue.spent).toBe(120);expect(g.read().paidBirths).toHaveLength(0);
            g.cancel();g.cancel();
            expect(g.read().credits).toBe(760);expect(g.read().queue.size).toBe(0);
            g.wait(()=>g.read().fresh!.status===BuildStatus.Ready,"factory never opened");
            expect(g.read().paidBirths).toHaveLength(0);
            g.requeue();const {settled}=g.finish();
            expect(settled.paidBirths).toHaveLength(1);expect(settled.couriers).toHaveLength(1);
            expect(settled.credits).toBe(640);
        }finally{g.dispose();}
    });
    test("exit policy leaves debit, cadence and the paid-ready tick unchanged",()=>{
        const states=(edition:"none"|"extended-169")=>{
            const g=startUnfinishedFactory({edition});try {
                const trace:Array<[number,number,number|null,number|null]>=[];
                for(let i=0;i<300;i++){
                    const {tick,credits,queue}=g.read();
                    trace.push([tick,credits,queue.spent,queue.progress]);
                    if(queue.status===QueueStatus.Ready)return trace;
                    g.step();
                }
                throw new Error("no paid ticket");
            }finally{g.dispose();}
        };
        const profiled=states("extended-169");
        expect(profiled.length).toBeGreaterThan(2);expect(profiled.at(-1)!.slice(1)).toEqual([640,120,1]);
        expect(profiled).toEqual(states("none"));
    });
    for(const phase of ["partial","paid"] as const)for(const edition of ["extended-169","none"] as const)test("no owned war factory refunds and rejects new orders / "+edition+" "+phase,()=>{
        const g=startUnfinishedFactory({edition,kind:"sole-unfinished"});try {
            if(phase==="paid")g.awaitReady();else g.wait(()=>Number(g.read().queue.spent)>0,"no debit");
            const before=g.read();
            if(phase==="paid")expect(before.queue.spent).toBe(120);else expect(before.queue.spent!).toBeLessThan(120);
            expect(before.credits+before.queue.spent!).toBe(760);
            g.destroyFactory("FIELD_B");g.step(10);
            expect(g.read().primary).toBeNull();expect(g.read().queue.status).toBe(QueueStatus.Idle);
            expect(g.read().queue.size).toBe(0);expect(g.read().credits).toBe(760);
            g.requeue();g.step(100);
            expect(g.read().queue.size).toBe(0);expect(g.read().credits).toBe(760);
            expect(g.read().paidBirths).toHaveLength(0);
        }finally{g.dispose();}
    });
});
