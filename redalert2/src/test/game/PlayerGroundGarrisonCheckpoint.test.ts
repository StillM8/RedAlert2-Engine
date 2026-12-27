import {test,expect} from "bun:test";
import {playerGroundGarrison as scenario} from "../helpers/PlayerGroundGarrisonScenario";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {OrderType} from "@/game/order/OrderType";
import {GarrisonBuildingTask} from "@/game/gameobject/task/GarrisonBuildingTask";
const clone=(v:any)=>JSON.parse(JSON.stringify(v));
for(const elite of [false,true])for(const tick of [1,2,8,30,35]){
    test("ordinary garrison exact cold replay "+(elite?"elite ":"regular ")+tick,()=>{
        const a=scenario(elite);let b:typeof a|undefined,c:typeof a|undefined;
        try{
            a.begin();a.step(tick);const view=a.view(),world=captureWorldState(a.game),ext=captureExtensionState(a.game);
            expect(view.order).toBe("player-ground-enter-garrison");expect(view.parent).toBe(true);expect(view.child).toBe(true);
            expect(view.battle.roster.occupantObjectIds).toEqual([]);expect(view.battle.owner).toBe("Lead");
            expect(view.last).toEqual(tick===35?{rx:24,ry:22}:null);
            const inner=a.actor.unitOrderTrait.getCurrentTask().getDeterministicState().children[0];
            expect(inner.type).toBe("player-ground-garrison-inside");expect(inner.blocking).toBe(false);expect(inner.status).toBe(tick===1?0:1);
            if(tick!==1){expect(view.waypoint).toBeGreaterThanOrEqual(0);expect(view.reservations.every((i:number)=>i>=0)).toBe(true);}
            const r=new Replay();r.unserialize(a.save());b=scenario(elite,r);b.step(tick);
            expect(b.view()).toEqual(view);expect(captureWorldState(b.game)).toEqual(world);expect(captureExtensionState(b.game)).toEqual(ext);
            expect(b.repeat(r.worldState)).toBe(0);expect(b.view()).toEqual(view);expect(b.entered).toEqual([]);
            let join=0;
            while(a.game.currentTick<45){a.step();b.step();expect(b.view()).toEqual(a.view());if(!a.actor.isSpawned&&!join)join=a.game.currentTick;}
            const held=a.view();expect(held.battle.roster.occupantObjectIds).toEqual([a.actor.id]);expect(held.battle.roster.temporaryOccupation).toBe(false);
            expect(held.battle.owner).toBe("Lead");expect(held.battle.people[0].hp).toBe(100);expect(held.battle.people[0].own).toBe(true);
            expect(held.battle.people[0].spawned).toBe(false);expect(held.battle.people[1].spawned).toBe(true);expect(held.actor.occupied).toBe(false);
            expect(a.entered).toHaveLength(1);expect(b.entered).toEqual(a.entered);expect(join).toBe(a.entered[0]+1);
            const saved=new Replay();saved.unserialize(a.save());c=scenario(elite,saved);c.step(45);
            expect(c.view()).toEqual(held);expect(c.repeat(saved.worldState)).toBe(0);
            a.release();b.release();c.release();
            while(a.game.currentTick<110){a.step();b.step();c.step();expect(a.view()).toEqual(b.view());expect(c.view()).toEqual(a.view());}
            const end=a.view();expect(end.battle.roster.occupantObjectIds).toEqual([]);expect(end.battle.people[0].spawned).toBe(true);
            expect(end.battle.people[0].hp).toBe(100);expect(end.actor.occupied).toBe(true);
            console.log("actual garrison",elite,tick,"ownership",held.battle.owner,"entry",join,"release",end.actor.tile);
        }finally{a.dispose();b?.dispose();c?.dispose();}
    },30000);
}
test("world preflight aborts malformed garrison phase, membership, owner, body, path before any mutation",()=>{
    const a=scenario(false);try{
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
            d=>d.roster.occupantObjectIds=[d.a.id],d=>d.roster.temporaryOccupation=true,d=>d.roster.trueOwnerPlayerIndex=99,
            d=>d.am.disabled=true,d=>d.rival.traits.push({key:"TransportTrait",state:{heldUnitIds:[d.a.id]}}),
            d=>d.rival.traits.push({key:"GarrisonTrait",state:{occupantObjectIds:[d.a.id]}}),
            d=>d.rival.traits.push({key:"ares-carryall-hold",state:{cargoId:d.a.id}}),
            d=>d.rival.traits.find((t:any)=>Array.isArray(t.state?.orders)).state.orders.push({version:1,orderType:OrderType.Occupy,queued:false,target:{objectId:d.h.id,rx:d.h.position.rx,ry:d.h.position.ry,bridgeMode:0}})
        ];
        for(const change of changes){
            const s=clone(good),obj=(id:number)=>s.objects.find((o:any)=>o.id===id),actor=obj(a.actor.id),host=obj(a.host.id);
            const o=actor.traits.find((t:any)=>Array.isArray(t.state?.orders)&&Array.isArray(t.state?.tasks)),p=o.state.tasks[0],c=p.children[0];
            change({s,a:actor,h:host,o,p,c,roster:host.traits.find((t:any)=>Array.isArray(t.state?.occupantObjectIds)).state,
                am:actor.traits.find((t:any)=>t.state?.moveState!==undefined).state,rival:obj(a.rival.id)});
            s.players[0].credits+=73;
            expect(()=>a.restore(s),"corruption "+change.toString()).toThrow();
            expect(a.view()).toEqual(before);expect(captureWorldState(a.game)).toEqual(good);expect(captureExtensionState(a.game)).toEqual(ext);
        }
        console.log("rejected corruptions",changes.length);
    }finally{a.dispose();}
});
for(const unsupported of ["neutral","autonomous","two entrants","already occupied"]){
    test("unsupported approach "+unsupported+" stays unclassified",()=>{
        const a=scenario(false,undefined,unsupported==="neutral");try{
            if(unsupported==="already occupied")a.enter([1]);
            if(unsupported==="autonomous")a.actor.unitOrderTrait.addTask(new GarrisonBuildingTask(a.game,a.host));
            else a.begin();
            if(unsupported==="two entrants")a.actions.orderUnits([a.rival.id],OrderType.Occupy,a.host.id);
            a.step();expect(a.view().order).toBe("unclassified-task");
            if(unsupported!=="autonomous"){
                const r=new Replay();r.unserialize(a.save());const b=scenario(false,r,unsupported==="neutral");
                try{expect(()=>b.step(a.game.currentTick)).toThrow(/unclassified-task/);}finally{b.dispose();}
            }
        }finally{a.dispose();}
    });
}
