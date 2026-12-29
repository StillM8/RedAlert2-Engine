import {test,expect} from "bun:test";
import {neutralCaptureScenario as scenario,type CaptureCase} from "../helpers/PlayerNeutralCaptureScenario";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {OrderType} from "@/game/order/OrderType";
import {CaptureBuildingTask} from "@/game/gameobject/task/CaptureBuildingTask";
import {getEngineerBuildingAction} from "@/extensions/ares/AresMultiEngineer";
const clone=(v:any)=>JSON.parse(JSON.stringify(v));
for(const mode of ["west","south"] as const)for(const tick of [1,2,8,30,35]){
    test("actual explicit neutral capture cold approach "+mode+" "+tick,()=>{
        const a=scenario(undefined,mode);let b:typeof a|undefined,c:typeof a|undefined;
        try{
            a.begin();a.step(tick);const view=a.view(),world=captureWorldState(a.game),ext=captureExtensionState(a.game);
            expect(a.game.gameOpts.multiEngineer).toBe(false);expect(a.host.owner.isNeutral).toBe(true);
            expect(view.order).toBe("player-neutral-capture");expect(view.parent).toBe(true);expect(view.inside).toBe(true);
            expect(view.hp).toBe(200);expect(view.owned).toBe(true);expect(view.actorHp).toBe(50);expect(view.actorLimbo).toBe(false);
            expect(view.hostOwned).toBe(true);expect(view.formerOwned).toBe(true);expect(view.newOwned).toBe(false);
            expect(view.origin).toBe("Civilian");expect(view.captures).toBe(0);expect(view.plans).toEqual([]);
            expect(view.last).toEqual((tick===35||(mode==="south"&&tick===30))?{rx:24,ry:22}:null);expect(view.credits).toBe(10);
            const inner=a.actor.unitOrderTrait.getCurrentTask().getDeterministicState().children[0];
            expect(inner.type).toBe("player-neutral-capture-inside");expect(inner.blocking).toBe(false);expect(inner.status).toBe(tick===1?0:1);
            if(tick!==1){expect(view.waypoint).toBeGreaterThanOrEqual(0);expect(view.reservations.every((i:number)=>i>=0)).toBe(true);}
            const r=new Replay();r.unserialize(a.save());b=scenario(r,mode);b.step(tick);
            expect(b.view()).toEqual(view);expect(captureWorldState(b.game)).toEqual(world);expect(captureExtensionState(b.game)).toEqual(ext);
            expect(b.repeat(r.worldState)).toBe(0);expect(b.view()).toEqual(view);expect(b.captures).toEqual([]);expect(b.entries).toEqual([]);
            let consumed=0;
            while(a.game.currentTick<50){a.step();b.step();expect(b.view()).toEqual(a.view());if(!a.view().present&&!consumed)consumed=a.game.currentTick;}
            const captured=a.view();expect(consumed).toBe(40);expect(captured.hp).toBe(200);expect(captured.owner).toBe("Lead");expect(captured.credits).toBe(10);
            expect(captured.origin).toBe("Civilian");expect(captured.captures).toBe(1);expect(captured.plans).toEqual([]);
            expect(captured.hostOwned).toBe(true);expect(captured.formerOwned).toBe(false);expect(captured.newOwned).toBe(true);
            expect(captured.present).toBe(false);expect(captured.spawned).toBe(false);expect(captured.owned).toBe(false);
            expect(captured.occupied).toBe(false);expect(captured.actorLimbo).toBe(false);
            expect(a.entries).toEqual([39]);expect(a.captures).toEqual([{tick:39,previous:"@@NEUTRAL@@",now:"Lead"}]);
            expect(b.entries).toEqual(a.entries);expect(b.captures).toEqual(a.captures);
            expect(captureWorldState(b.game)).toEqual(captureWorldState(a.game));
            expect(captureWorldState(a.game).objects.some(o=>o.id===a.actor.id)).toBe(false);
            expect(captureWorldState(a.game).limboObjects.some(o=>o.id===a.actor.id)).toBe(false);
            const done=new Replay();done.unserialize(a.save());c=scenario(done,mode);c.step(50);expect(c.view()).toEqual(captured);expect(c.repeat(done.worldState)).toBe(0);
            while(a.game.currentTick<100){a.step();b.step();c.step();expect(b.view()).toEqual(a.view());expect(c.view()).toEqual(a.view());}
            for(const x of [a,b,c]){expect(x.entries).toEqual([39]);expect(x.captures).toEqual([{tick:39,previous:"@@NEUTRAL@@",now:"Lead"}]);}
            console.log("actual neutral capture",mode,tick,"consumed",consumed,"HP",captured.hp,"origin",captured.origin,"capture count",captured.captures);
        }finally{a.dispose();b?.dispose();c?.dispose();}
    },30000);
}
test("malformed neutral origin actor/target ownership membership health path or phase refuses before mutation",()=>{
    const a=scenario();try{
        a.begin();a.step(35);const good=captureWorldState(a.game),before=a.view(),ext=captureExtensionState(a.game);
        const changes:Array<(d:any)=>void>=[
            d=>d.s.tick--,d=>d.a.ownerIndex++,d=>d.h.ownerIndex=d.a.ownerIndex,d=>d.a.spawned=false,d=>d.h.spawned=false,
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
            d=>d.h.core.healthHitPoints=100,d=>d.health.hitPoints=100,d=>d.health.projectedHitPoints=100,
            d=>d.h.core.initialFactoryOwnerId="Ochre",d=>d.h.core.initialFactoryOwnerId=null,d=>delete d.h.core.initialFactoryOwnerId,
            d=>d.actorHouse.buildingsCaptured++,d=>delete d.actorHouse.buildingsCaptured,
            d=>d.am.disabled=true,d=>d.peer.traits.push({key:"TransportTrait",state:{heldUnitIds:[d.a.id]}}),
            d=>d.peer.traits.push({key:"GarrisonTrait",state:{occupantObjectIds:[d.a.id]}}),
            d=>d.peer.traits.push({key:"ares-carryall-hold",state:{cargoId:d.a.id}}),
            d=>d.peer.traits.find((t:any)=>Array.isArray(t.state?.orders)).state.orders.push({version:1,orderType:OrderType.Capture,queued:false,target:{objectId:d.h.id,rx:d.h.position.rx,ry:d.h.position.ry,bridgeMode:0}})
        ];
        for(const change of changes){
            const s=clone(good),obj=(id:number)=>s.objects.find((o:any)=>o.id===id),actor=obj(a.actor.id),host=obj(a.host.id);
            const o=actor.traits.find((t:any)=>Array.isArray(t.state?.orders)&&Array.isArray(t.state?.tasks)),p=o.state.tasks[0],c=p.children[0];
            change({s,a:actor,h:host,o,p,c,actorHouse:s.players.find((p:any)=>p.index===actor.ownerIndex),
                health:host.traits.find((t:any)=>t.state?.hitPoints!==undefined).state,
                am:actor.traits.find((t:any)=>t.state?.moveState!==undefined).state,peer:obj(a.peer.id)});
            s.players[0].credits+=73;
            expect(()=>a.restore(s),"corruption "+change.toString()).toThrow();
            expect(a.view()).toEqual(before);expect(captureWorldState(a.game)).toEqual(good);expect(captureExtensionState(a.game)).toEqual(ext);
        }
        console.log("rejected corruptions",changes.length);
    }finally{a.dispose();}
});
for(const unsupported of ["hostile","multi","plans","garrison","damaged","autonomous","two entrants"]){
    test("unsupported active capture approach "+unsupported+" stays unclassified",()=>{
        const mode=(["autonomous","two entrants"].includes(unsupported)?"west":unsupported) as CaptureCase;
        const a=scenario(undefined,mode);try{
            if(unsupported==="autonomous")a.actor.unitOrderTrait.addTask(new CaptureBuildingTask(a.game,a.host));
            else a.begin();
            if(unsupported==="two entrants")a.actions.orderUnits([a.peer.id],OrderType.Capture,a.host.id);
            a.step();expect(a.view().order).toBe("unclassified-task");
            if(unsupported==="multi"){expect(a.game.gameOpts.multiEngineer).toBe(true);expect(getEngineerBuildingAction(a.game,a.host)).toEqual({kind:"damage",amount:50});}
            if(unsupported==="plans")expect(a.host.rules.factoryOwnersPermanent).toBe(true);
            if(unsupported!=="autonomous"){
                const r=new Replay();r.unserialize(a.save());const b=scenario(r,mode);
                try{expect(()=>b.step(a.game.currentTick)).toThrow(/unclassified-task/);}finally{b.dispose();}
            }
            if(unsupported==="hostile"||unsupported==="multi"){
                a.advance(50);expect(a.view().present).toBe(false);
                expect(a.view().hp).toBe(unsupported==="multi"?150:200);
                expect(a.view().captures).toBe(unsupported==="multi"?0:1);
                expect(a.view().owner).toBe(unsupported==="multi"?"@@NEUTRAL@@":"Lead");
            }
        }finally{a.dispose();}
    });
}

import {neutralGrinderBoundary} from "../helpers/NeutralGrinderBoundary";
test("active neutral grinder capture strictly refuses before mutation even with both tasks and queue omitted; live capture and settled restore remain valid",()=>{
    const r=neutralGrinderBoundary();
    expect(r.grinding).toBe(true);expect(r.pending.order).toBe("unclassified-task");expect(r.ordinary).toBe("player-neutral-capture");expect(r.coldError).toMatch(/neutral grinder/);
    expect(r.results.map(v=>v.variant)).toEqual(["honest","wallet","forged","dual omission"]);
    for(const v of r.results){expect(v.msg).toMatch(/neutral grinder/);expect(v.unmodified).toBe(true);expect(v.credits).toBe(10);}
    expect(r.consumedAt).toBe(40);expect(r.captures).toEqual([{tick:39,previous:"@@NEUTRAL@@",now:"Lead"}]);
    expect(r.done).toMatchObject({owner:"Lead",origin:"Civilian",hp:200,credits:10,captures:1,owned:false,present:false});
    expect(r.settledDraws).toBe(0);expect(r.settledSame).toBe(true);
},30000);
