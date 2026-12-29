import {test,expect} from "bun:test";
import {playerGroundBoarding as scenario} from "../helpers/PlayerGroundBoardingScenario";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EnterTransportTask} from "@/game/gameobject/task/EnterTransportTask";
import {OrderType} from "@/game/order/OrderType";
const clone=(v:any)=>JSON.parse(JSON.stringify(v));
for(const stock of [true,false])for(const tick of [1,2,8,25,46]){
    test("actual explicit first boarding; cold strict replay "+(stock?"stock ":"extensions ")+tick,()=>{
        const a=scenario(stock);let b:typeof a|undefined,c:typeof a|undefined;
        try{
            a.begin();a.step(tick);
            const pending=a.read(),s=captureWorldState(a.game),x=captureExtensionState(a.game);
            expect(pending.task).toBe("player-ground-enter-transport");expect(pending.child).toBe(true);
            expect(pending.parent).toBe(true);expect(pending.cargo.rider.spawned).toBe(true);
            expect(pending.cargo.ordinary.loadQueueUnitIds).toEqual([a.rider.id]);expect(pending.cargo.ordinary.heldUnitIds).toEqual([]);
            const descriptor=a.rider.unitOrderTrait.getCurrentTask().getDeterministicState();
            expect(descriptor.children[0].type).toBe("player-ground-transport-inside");
            expect(descriptor.children[0].status).toBe(tick===1?0:1);
            if(tick!==1){expect(pending.waypoint).toBeGreaterThanOrEqual(0);expect(pending.reservations.every((v:number)=>v>=0)).toBe(true);}
            const replay=new Replay();replay.unserialize(a.snapshot());b=scenario(stock,replay);b.step(tick);
            expect(b.read()).toEqual(pending);expect(captureWorldState(b.game)).toEqual(s);expect(captureExtensionState(b.game)).toEqual(x);
            expect(b.repeat(replay.worldState)).toBe(0);expect(b.read()).toEqual(pending);expect(b.boarded).toEqual([]);
            let joined=0;
            while(a.game.currentTick<51){a.step();b.step();expect(b.read()).toEqual(a.read());if(!a.cargoRead().rider.spawned&&!joined)joined=a.game.currentTick;}
            const held=a.read();expect(joined).toBe(47);expect(held.cargo.ordinary.heldUnitIds).toEqual([a.rider.id]);
            expect(held.cargo.ordinary.loadQueueUnitIds).toEqual([]);expect(held.cargo.rider.limbo).toBe(true);
            expect(held.cargo.rider.hp).toBe(100);expect(a.boarded.length).toBe(1);expect(b.boarded).toEqual(a.boarded);
            const r=new Replay();r.unserialize(a.snapshot());c=scenario(stock,r);c.step(51);
            expect(c.read()).toEqual(held);expect(c.repeat(r.worldState)).toBe(0);
            a.release();b.release();c.release();
            while(a.game.currentTick<81){a.step();b.step();c.step();expect(b.read()).toEqual(a.read());expect(c.read()).toEqual(a.read());}
            const released=a.cargoRead();expect(released.rider.spawned).toBe(true);expect(released.rider.hp).toBe(100);
            expect(released.rider.tile).toEqual([23,23]);expect(released.rider.occupied).toBe(true);
            expect(released.ordinary.heldUnitIds).toEqual([]);expect(released.ordinary.loadQueueUnitIds).toEqual([]);
        }finally{a.dispose();b?.dispose();c?.dispose();}
    },30000);
}
test("malformed actor, host, queue, children, path or conflicting holder cannot mutate the running world",()=>{
    const a=scenario(false,undefined,true);
    try{
        a.begin();a.step(8);const good=captureWorldState(a.game),before=a.read(),ext=captureExtensionState(a.game);
        const changes:Array<(d:any)=>void>=[
            d=>d.s.tick--,d=>d.a.ownerIndex++,d=>d.h.ownerIndex++,d=>d.a.spawned=false,d=>d.h.spawned=false,
            d=>{d.s.objects=d.s.objects.filter((v:any)=>v!==d.a);d.s.limboObjects.push(d.a);},
            d=>d.a.position.rx++,d=>d.h.position.ry++,d=>d.a.position.tileOffset[0]++,d=>d.a.core.onBridge=true,
            d=>d.a.traits.splice(d.a.traits.indexOf(d.orders),1),d=>d.a.traits.push(clone(d.orders)),
            d=>d.orders.state.tasks=[],d=>d.orders.state.tasks.push(clone(d.p)),d=>d.orders.state.orders.push({}),
            d=>d.p.version=22,d=>d.p.actor=d.h.id,d=>d.p.host=d.a.id,d=>d.p.status=0,d=>d.p.blocking=false,
            d=>d.p.type="unclassified-task",d=>d.p.children=[],d=>d.p.children.push(clone(d.c)),d=>d.p.initialTargetTile.rx++,
            d=>d.orders.state.tasks=[d.c],d=>d.c.actor=d.h.id,d=>d.c.host=d.a.id,d=>d.c.version=4,
            d=>d.c.type="move",d=>d.c.targetTile.rx++,d=>d.c.toBridge=true,d=>d.c.pathOnBridge[0]=true,
            d=>d.c.path[0].rx++,d=>d.c.targetOffset.x++,d=>d.c.options.ignoredBlockerIds=[],
            d=>d.c.options.forceMove=true,d=>d.c.plainMoveState.binding.reservedIndices.push(999),
            d=>d.c.plainMoveState.binding.waypointIndex=-1,d=>d.c.plainMoveState.binding.layers[0]=true,
            d=>d.c.plainMoveState.binding.hasPreviewPlan=true,d=>d.c.currentWaypointLeptons.y++,
            d=>d.q.loadQueueUnitIds=[],d=>d.q.loadQueueUnitIds.push(d.a.id),d=>d.q.heldUnitIds=[d.a.id],
            d=>d.q.crashPassengersResolved=true,d=>d.hm.velocity.x++,d=>d.am.disabled=true,
            d=>d.lift.state.cargoId=d.a.id,d=>d.other.traits.push({key:"GarrisonTrait",state:{occupantObjectIds:[d.a.id]}}),
            d=>d.other.traits.push({key:"TransportTrait",state:{loadQueueUnitIds:[d.a.id]}}),
        ];
        for(const change of changes){
            const s=clone(good),obj=(id:number)=>s.objects.find((v:any)=>v.id===id);
            const actor=obj(a.rider.id),host=obj(a.host.id);
            const orders=actor.traits.find((t:any)=>Array.isArray(t.state?.orders)&&Array.isArray(t.state?.tasks));
            const p=orders.state.tasks[0],child=p.children[0],q=host.traits.find((t:any)=>Array.isArray(t.state?.loadQueueUnitIds)).state;
            const move=(o:any)=>o.traits.find((t:any)=>t.state?.moveState!==undefined).state;
            const lift=s.objects.find((v:any)=>v.name==="SKYLIFT").traits.find((t:any)=>t.key==="ares-carryall-hold");
            change({s,a:actor,h:host,p,c:child,orders,q,am:move(actor),hm:move(host),lift,other:s.objects.find((v:any)=>v.name==="CARGO")});
            // An unrelated earlier mutation would be visible even when the corrupt object is restored last.
            s.players[0].credits+=73;
            expect(()=>a.restore(s),"corruption "+change.toString()).toThrow();expect(a.read()).toEqual(before);expect(captureWorldState(a.game)).toEqual(good);
            expect(captureExtensionState(a.game)).toEqual(ext);
        }
        console.log("transactional malformed cases",changes.length);
    }finally{a.dispose();}
});
for(const kind of ["autonomous","two riders","occupied host","moving host"]){
    test("unqualified transport phases fail closed: "+kind,()=>{
        const a=scenario(true);try{
            const cargo=a.game.world.getObjectById(a.cargoRead().cargo.id) as any;
            if(kind==="occupied host")a.boardCargo();
            if(kind==="autonomous")a.rider.unitOrderTrait.addTask(new EnterTransportTask(a.game,a.host));
            else a.begin();
            a.step();
            if(kind==="two riders"){a.actions.orderUnits([cargo.id],OrderType.EnterTransport,a.host.id);a.step();}
            if(kind==="moving host"){a.actions.orderUnits([a.host.id],OrderType.Move,27,22);a.step();}
            const t=a.rider.unitOrderTrait.getCurrentTask();expect(t?.getDeterministicState().type).toBe("unclassified-task");
            expect(a.cargoRead().ordinary.loadQueueUnitIds).toContain(a.rider.id);
            if(kind==="two riders")expect(a.cargoRead().ordinary.loadQueueUnitIds.length).toBe(2);
            if(kind==="occupied host")expect(a.cargoRead().ordinary.heldUnitIds).toEqual([cargo.id]);
        }finally{a.dispose();}
    });
}
