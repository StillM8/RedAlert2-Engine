import {test,expect} from "bun:test";
import {terrainTailCheckpointBattle as battle} from "@/test/helpers/TerrainTailCheckpointScenario";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {OrderType} from "@/game/order/OrderType";
import {QueueStatus} from "@/game/player/production/ProductionQueue";
import {BuildStatus} from "@/game/gameobject/Building";
const base=false, clone=(x:any)=>JSON.parse(JSON.stringify(x));
const state=(a:ReturnType<typeof battle>)=>clone({world:captureWorldState(a.game),ext:captureExtensionState(a.game),read:a.paidRead()});
const cfgFor=(profile:string)=>({passable:"yes",buildable:"no",stock:profile==="stock"||profile==="npatch",npatch:profile==="npatch"||profile==="both"});
function begin(profile:string){
    const cfg=cfgFor(profile),a=battle(cfg);
    const selected=!base&&!cfg.stock,removedBefore=captureWorldState(a.game).objects.find(o=>o.id===a.buildGrove.id)!;
    a.step(5);expect(a.cursor()).toBe(selected?"Move":"AttackRange");a.click();
    if(selected){a.wait(()=>a.actor.tile.rx===22&&a.actor.tile.ry===22);expect(a.grove.healthTrait.getHitPoints()).toBe(300);}
    else{a.wait(()=>a.grove.healthTrait.getHitPoints()<300);expect(a.grove.healthTrait.getHitPoints()).toBe(275);}
    a.actions.orderUnits([a.actor.id],OrderType.Stop);a.step(10);a.moveAway();a.wait(()=>a.actor.tile.rx===19&&a.actor.tile.ry===22);a.step(10);
    const paid=a.buy();expect(paid.wallet).toBe(800);expect(paid.queue).toBe("Ready");
    expect(a.preview(22,22).can).toBe(false);const rejected=a.place(22,22);expect(rejected.wallet).toBe(800);expect(rejected.queue).toBe("Ready");expect(rejected.building).toEqual([]);
    expect(a.game.world.hasObjectId(a.grove.id)).toBe(true);expect(a.game.world.hasObjectId(a.buildGrove.id)).toBe(true);
    expect(a.preview(24,24).can).toBe(selected);
    const site=selected?[24,24]:[21,24];
    if(!selected){const bad=a.place(24,24);expect(bad.wallet).toBe(800);expect(bad.queue).toBe("Ready");expect(bad.building).toEqual([]);}
    a.place(site[0],site[1]);a.wait(()=>a.station()?.buildStatus===BuildStatus.Ready);
    expect(a.station().purchaseValue).toBe(200);expect([a.station().tile.rx,a.station().tile.ry]).toEqual(site);
    expect(a.game.world.hasObjectId(a.buildGrove.id)).toBe(!selected);expect(a.game.world.hasObjectId(a.grove.id)).toBe(true);
    expect(a.read().events.filter(e=>e.kind==="destroy")).toEqual([]);expect(a.read().scores).toEqual([0,0]);expect(a.read().wallet).toBe(800);
    if(selected){a.moveOnto();a.wait(()=>a.actor.tile.rx===22&&a.actor.tile.ry===22);a.step(30);
        expect(a.game.map.tileOccupation.isTileOccupiedBy(a.grove.tile,a.actor)).toBe(true);expect(a.grove.healthTrait.getHitPoints()).toBe(300);}
    a.step(12);
    return {a,cfg,selected,site,removedBefore};
}
function deliver(a:ReturnType<typeof battle>,n:number){a.orderScout();a.wait(()=>a.scouts().length===n);return a.game.currentTick}
for(const profile of ["both"])for(const offset of [8,12,13])test("actual terrain paid placed factory to original paid foot checkpoint "+profile+" "+offset,()=>{
    const {a,cfg,selected,site,removedBefore}=begin(profile);let b:typeof a|undefined;
    try{
        const first=deliver(a,1);
        if(offset!==8){a.wait(()=>!a.scouts()[0].unitOrderTrait.hasTasks());
            a.orderScoutMove(a.scouts()[0].id,19,24);a.wait(()=>a.scouts()[0].tile.rx===19&&a.scouts()[0].tile.ry===24);a.step(15);}
        const n=offset===8?1:2,birth=n===1?first:deliver(a,2);
        a.step(offset);
        const tick=a.game.currentTick,good=state(a),unit=a.scouts().at(-1),h=a.station(),task=good.read.member.task,tail=offset>=12;
        expect(good.read.wallet).toBe(800-75*n);expect(good.read.history.limitedUnitsBuiltByFamily.scout).toBe(n);
        expect(task.type).toBe(tail?(base?"unclassified-move-subclass":"paid-infantry-default-postclear-exit"):"paid-infantry-default-factory-exit");
        if(tail&&!base){const receipt=task.releaseReceipt;
            expect(task.phase).toBe(offset===12?"held-outside":"released-idle");
            expect(receipt).toEqual(offset===12?null:{version:1,factory:h.id,member:unit.id,price:75,tick:birth+12,rally:{rx:h.rallyTrait.getRallyPoint().rx,ry:h.rallyTrait.getRallyPoint().ry}});
            expect(good.read.factory.member).toBe(offset===12?unit.id:null);}
        const r=new Replay();r.unserialize(a.snap());b=battle(cfg,r);
        if(tail&&base){expect(()=>b!.step(tick)).toThrow();b.dispose();b=undefined;}
        else{b.step(tick);expect(state(b)).toEqual(good);expect(b.repeat(r.worldState)).toBe(0);expect(state(b)).toEqual(good);}
        if(!base){
            const variants=["omitted entire task","dishonest phase","wrong receipt","omit motion row","ledger decrement","production omission","omit actor body","omit factory body","duplicate actor body","duplicate factory body",...(selected?["resurrect removed factory-cell terrain","resurrect removed rally-cell terrain","relocate actual other terrain onto factory","relocate actual other terrain onto rally"]:[])];
            const outcomes:any[]=[];
            for(const label of variants){
                const rr=new Replay();rr.unserialize(a.snap());const w=clone(good.world),e=clone(good.ext),rec=w.objects.find((o:any)=>o.id===unit.id),
                order=rec.traits.find((t:any)=>Array.isArray(t.state?.orders)&&Array.isArray(t.state?.tasks)),p=order.state.tasks[0],
                row=e.players.find((o:any)=>o.playerListIndex===a.local.playerListIndex);
                if(label==="omitted entire task")rec.traits=rec.traits.filter((t:any)=>t!==order);
                if(label==="dishonest phase")p.phase=p.phase==="held-outside"?"released-idle":"held-outside";
                if(label==="wrong receipt")p.releaseReceipt={version:1,factory:h.id,member:unit.id+1,price:75,tick:birth+11,rally:{rx:h.rallyTrait.getRallyPoint().rx,ry:h.rallyTrait.getRallyPoint().ry}};
                if(label==="omit motion row")e.moveStates=e.moveStates.filter((o:any)=>o.objectId!==unit.id);
                if(label==="ledger decrement")row.buildLimitState.limitedUnitsBuiltByFamily.scout--;
                if(label==="production omission")delete row.productionState;
                if(label==="omit actor body")w.objects=w.objects.filter((o:any)=>o.id!==unit.id);
                if(label==="omit factory body")w.objects=w.objects.filter((o:any)=>o.id!==h.id);
                if(label==="duplicate actor body")w.objects.push(clone(rec));
                if(label==="duplicate factory body")w.objects.push(clone(w.objects.find((o:any)=>o.id===h.id)));
                if(label.startsWith("relocate")){const live=w.objects.find((o:any)=>o.id===a.grove.id),tile=label.endsWith("rally")?h.rallyTrait.getRallyPoint():h.tile;
                    live.position.rx=tile.rx;live.position.ry=tile.ry;}
                if(label.startsWith("resurrect")){const retired=clone(removedBefore);
                    if(label.includes("rally")){retired.position.rx=h.rallyTrait.getRallyPoint().rx;retired.position.ry=h.rallyTrait.getRallyPoint().ry;}
                    w.objects.push(retired);}
                w.players.find((o:any)=>o.index!==a.local.playerListIndex).credits+=73;rr.worldState=w;rr.extensionState=e;
                const bad=battle(cfg,rr);try{
                    let err:string|undefined;try{bad.step(tick)}catch(ex){err=String(ex)}
                    const actual=state(bad),unchanged=JSON.stringify(actual)===JSON.stringify(good);
                    outcomes.push({label,err,unchanged,oldTerrainPresent:bad.game.world.hasObjectId(a.buildGrove.id),otherBank:actual.world.players.find((o:any)=>o.index!==a.local.playerListIndex).credits});
                }finally{bad.dispose();}
            }
            console.log("B40_TERRAIN_TAIL_ROLLBACK "+JSON.stringify({profile,offset,selected,outcomes}));
            expect(outcomes.every(o=>o.err&&o.unchanged)).toBe(true);
        }
        for(let k=0;k<25;k++){a.step();if(b){b.step();expect(state(b)).toEqual(state(a));}}
        expect(!unit.unitOrderTrait.hasTasks()).toBe(true);expect(a.station().factoryTrait.deliveringUnit).toBeUndefined();
        expect(a.footQueue.status).toBe(QueueStatus.Idle);expect(a.local.credits).toBe(800-75*n);
        if(n===2){for(const g of [a,b].filter(Boolean) as (typeof a)[])g.orderScout();for(let k=0;k<100;k++){a.step();if(b)b.step();}
            expect(a.scouts().length).toBe(2);expect(a.local.credits).toBe(650);if(b)expect(state(b)).toEqual(state(a));}
        console.log("B40_TERRAIN_TAIL "+JSON.stringify({profile,offset,selected,site,first,birth,tick,id:unit.id,host:h.id,task:task.type,phase:task.phase??null,receipt:task.releaseReceipt??null,wallet:a.local.credits,history:a.local.captureBuildLimitState(),scores:a.read().scores,originalTerrainPresent:a.game.world.hasObjectId(a.grove.id),oldTerrainPresent:a.game.world.hasObjectId(a.buildGrove.id)}));
    }finally{a.dispose();b?.dispose();}
},30000);
