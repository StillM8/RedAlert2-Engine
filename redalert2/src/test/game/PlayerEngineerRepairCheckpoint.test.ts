import {test,expect} from "bun:test";
import {engineerRepairScenario as scenario} from "../helpers/PlayerEngineerRepairScenario";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {OrderType} from "@/game/order/OrderType";
import {RepairBuildingTask} from "@/game/gameobject/task/RepairBuildingTask";
const clone=(v:any)=>JSON.parse(JSON.stringify(v));
for(const mode of ["ordinary","explicit"] as const)for(const tick of [1,2,8,30,35]){
    test("actual explicit engineer repair cold approach "+mode+" "+tick,()=>{
        const a=scenario(undefined,mode);let b:typeof a|undefined,c:typeof a|undefined;
        try{
            a.begin();a.step(tick);const view=a.view(),world=captureWorldState(a.game),ext=captureExtensionState(a.game);
            expect(view.order).toBe("player-engineer-repair");expect(view.parent).toBe(true);expect(view.inside).toBe(true);
            expect(view.hp).toBe(100);expect(view.owned).toBe(true);expect(view.actorHp).toBe(50);expect(view.actorLimbo).toBe(false);
            expect(view.last).toEqual(tick===35?{rx:24,ry:22}:null);expect(view.credits).toBe(10);
            const inner=a.actor.unitOrderTrait.getCurrentTask().getDeterministicState().children[0];
            expect(inner.type).toBe("player-engineer-repair-inside");expect(inner.blocking).toBe(false);expect(inner.status).toBe(tick===1?0:1);
            if(tick!==1){expect(view.waypoint).toBeGreaterThanOrEqual(0);expect(view.reservations.every((i:number)=>i>=0)).toBe(true);}
            const r=new Replay();r.unserialize(a.save());b=scenario(r,mode);b.step(tick);
            expect(b.view()).toEqual(view);expect(captureWorldState(b.game)).toEqual(world);expect(captureExtensionState(b.game)).toEqual(ext);
            expect(b.repeat(r.worldState)).toBe(0);expect(b.view()).toEqual(view);expect(b.events).toEqual([]);
            let consumed=0;
            while(a.game.currentTick<50){a.step();b.step();expect(b.view()).toEqual(a.view());if(!a.view().present&&!consumed)consumed=a.game.currentTick;}
            const repaired=a.view();expect(consumed).toBe(40);expect(repaired.hp).toBe(200);expect(repaired.owner).toBe("Lead");expect(repaired.credits).toBe(10);
            expect(repaired.present).toBe(false);expect(repaired.spawned).toBe(false);expect(repaired.owned).toBe(false);
            expect(repaired.occupied).toBe(false);expect(repaired.actorLimbo).toBe(false);expect(a.events).toEqual([39]);expect(b.events).toEqual(a.events);
            expect(captureWorldState(b.game)).toEqual(captureWorldState(a.game));
            expect(captureWorldState(a.game).objects.some(o=>o.id===a.actor.id)).toBe(false);
            expect(captureWorldState(a.game).limboObjects.some(o=>o.id===a.actor.id)).toBe(false);
            const done=new Replay();done.unserialize(a.save());c=scenario(done,mode);c.step(50);expect(c.view()).toEqual(repaired);expect(c.repeat(done.worldState)).toBe(0);
            while(a.game.currentTick<100){a.step();b.step();c.step();expect(b.view()).toEqual(a.view());expect(c.view()).toEqual(a.view());}
            expect(a.events).toEqual([39]);expect(b.events).toEqual([39]);expect(c.events).toEqual([39]);
            console.log("actual repair",mode,tick,"consumed",consumed,"HP",repaired.hp,"wallet",repaired.credits);
        }finally{a.dispose();b?.dispose();c?.dispose();}
    },30000);
}
test("malformed explicit engineer actor/target membership health path or phase refuses before any mutation",()=>{
    const a=scenario();try{
        a.begin();a.step(35);const good=captureWorldState(a.game),before=a.view(),ext=captureExtensionState(a.game);
        const changes:Array<(d:any)=>void>=[
            d=>d.s.tick--,d=>d.a.ownerIndex++,d=>d.h.ownerIndex++,d=>d.a.spawned=false,d=>d.h.spawned=false,
            d=>{d.s.objects=d.s.objects.filter((o:any)=>o!==d.a);d.s.limboObjects.push(d.a);},
            d=>d.a.position.rx++,d=>d.h.position.ry++,d=>d.a.position.tileOffset[0]++,d=>d.a.core.onBridge=true,
            d=>d.a.traits.splice(d.a.traits.indexOf(d.o),1),d=>d.a.traits.push(clone(d.o)),d=>d.o.state.tasks=[],d=>d.o.state.tasks.push(clone(d.p)),
            d=>d.p.version=2,d=>d.p.actor=d.h.id,d=>d.p.host=d.a.id,d=>d.p.status=0,d=>d.p.blocking=false,d=>d.p.type="unclassified-task",
            d=>d.p.children=[],d=>d.p.children.push(clone(d.c)),d=>d.p.lastOutsideTile=null,d=>d.p.lastOutsideTile.rx++,d=>delete d.p.lastOutsideTile,
            d=>d.o.state.tasks=[d.c],d=>d.c.actor=d.h.id,d=>d.c.host=d.a.id,d=>d.c.version=2,d=>d.c.type="move",d=>d.c.targetTile.rx++,
            d=>d.c.toBridge=true,d=>d.c.pathOnBridge[0]=true,d=>d.c.path[0].rx++,d=>d.c.targetOffset.x++,
            d=>d.c.options.ignoredBlockerIds=[],d=>d.c.options.forceMove=true,d=>d.c.plainMoveState.binding.reservedIndices.push(999),
            d=>d.c.plainMoveState.binding.waypointIndex=-1,d=>d.c.plainMoveState.binding.layers[0]=true,
            d=>d.c.plainMoveState.binding.hasPreviewPlan=true,d=>d.c.currentWaypointLeptons.y++,d=>d.c.blocking=true,
            d=>d.h.core.healthHitPoints=200,d=>d.health.hitPoints=200,d=>d.health.projectedHitPoints=200,d=>d.health.hitPoints=0,
            d=>d.am.disabled=true,d=>d.peer.traits.push({key:"TransportTrait",state:{heldUnitIds:[d.a.id]}}),
            d=>d.peer.traits.push({key:"GarrisonTrait",state:{occupantObjectIds:[d.a.id]}}),
            d=>d.peer.traits.push({key:"ares-carryall-hold",state:{cargoId:d.a.id}}),
            d=>d.peer.traits.find((t:any)=>Array.isArray(t.state?.orders)).state.orders.push({version:1,orderType:OrderType.Repair,queued:false,target:{objectId:d.h.id,rx:d.h.position.rx,ry:d.h.position.ry,bridgeMode:0}})
        ];
        for(const change of changes){
            const s=clone(good),obj=(id:number)=>s.objects.find((o:any)=>o.id===id),actor=obj(a.actor.id),host=obj(a.host.id);
            const o=actor.traits.find((t:any)=>Array.isArray(t.state?.orders)&&Array.isArray(t.state?.tasks)),p=o.state.tasks[0],c=p.children[0];
            change({s,a:actor,h:host,o,p,c,health:host.traits.find((t:any)=>t.state?.hitPoints!==undefined).state,
                am:actor.traits.find((t:any)=>t.state?.moveState!==undefined).state,peer:obj(a.peer.id)});
            s.players[0].credits+=73;
            expect(()=>a.restore(s),"corruption "+change.toString()).toThrow();
            expect(a.view()).toEqual(before);expect(captureWorldState(a.game)).toEqual(good);expect(captureExtensionState(a.game)).toEqual(ext);
        }
        console.log("rejected corruptions",changes.length);
    }finally{a.dispose();}
});
for(const unsupported of ["autonomous","two entrants","garrison"]){
    test("unsupported active engineer approach "+unsupported+" stays unclassified",()=>{
        const a=scenario(undefined,unsupported==="garrison"?"occupied":"ordinary");try{
            if(unsupported==="autonomous")a.actor.unitOrderTrait.addTask(new RepairBuildingTask(a.game,a.host));
            else a.begin();
            if(unsupported==="two entrants")a.actions.orderUnits([a.peer.id],OrderType.Repair,a.host.id);
            a.step();expect(a.view().order).toBe("unclassified-task");
            if(unsupported!=="autonomous"){
                const r=new Replay();r.unserialize(a.save());const b=scenario(r,unsupported==="garrison"?"occupied":"ordinary");
                try{expect(()=>b.step(a.game.currentTick)).toThrow(/unclassified-task/);}finally{b.dispose();}
            }
        }finally{a.dispose();}
    });
}
for(const mode of ["blocked","enemy","full"] as const)test("ineligible repair action still denied "+mode,()=>{
    const a=scenario(undefined,mode);try{a.begin();a.step(50);const end=a.view();
        expect(end.present).toBe(true);expect(end.owned).toBe(true);expect(end.order).toBe(mode==="enemy"?"move":null);
        expect(end.hp).toBe(mode==="full"?200:100);expect(a.events).toEqual([]);
    }finally{a.dispose();}
});
test("ordinary engineer approaching a host with active paid wrench stays unclassified",()=>{
    const a=scenario();try{
        a.actions.toggleRepairWrench(a.host.id);a.begin();a.step();
        expect(a.host.autoRepairTrait.isDisabled()).toBe(false);expect(a.view().hp).toBeLessThan(200);
        expect(a.view().present).toBe(true);expect(a.view().order).toBe("unclassified-task");
        const r=new Replay();r.unserialize(a.save());const b=scenario(r);
        try{expect(()=>b.step(a.game.currentTick)).toThrow(/unclassified-task/);}finally{b.dispose();}
    }finally{a.dispose();}
});
