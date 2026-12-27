import assert from "node:assert/strict";
import {AttackState} from "@/game/gameobject/trait/AttackTrait";
import {ActionType} from "@/game/action/ActionType";
import {OrderType} from "@/game/order/OrderType";
import type {PersistenceKind,runAiTargetPersistence} from "./NpatchAiTargetPersistence";
export const persistenceCases=[false,true].flatMap(stock=>(["tower","prism","mobile","mobile-retaliate"] as const).map(kind=>({stock,kind})));
export type PersistenceCase={stock:boolean;kind:PersistenceKind};
export type PersistenceResult=ReturnType<typeof runAiTargetPersistence>;
const series=(start:number,end:number,step:number)=>Array.from({length:Math.floor((end-start)/step)+1},(_,i)=>start+i*step);
export function checkPersistence(c:PersistenceCase,r:PersistenceResult){
    const mobile=c.kind.startsWith("mobile"),retaliateOnly=c.kind==="mobile-retaliate",{a,b,defender,riders}=r.ids;
    const m=r.meta;
    assert.equal(r.stock,c.stock);assert.equal(r.kind,c.kind);
    assert.deepEqual(m,{adapter:true,ai:true,human:true,aOwner:"Blue",bOwner:"Blue",defenderOwner:"@@AI1@@",
        building:!mobile,unit:mobile,passive:!retaliateOnly,retaliate:true,fireUp:mobile?0:20,
        prism:c.kind==="prism",open:!mobile,ordinary:true});
    assert.equal(r.original,a);assert.equal(r.other,b);
    assert(r.records.every(rec=>rec.who==="Blue"));
    const orders=r.records.filter(rec=>rec.type===ActionType.OrderUnits);
    assert.deepEqual(r.records.map(rec=>rec.type),mobile?[ActionType.SelectUnits,ActionType.OrderUnits]:
        Array.from({length:4},()=>[ActionType.SelectUnits,ActionType.OrderUnits]).flat());
    const shot=(source:number)=>r.fires.filter(f=>f.source===source),damage=(source:number,target:number)=>r.hits.filter(h=>h.source===source&&h.target===target);
    const guard=shot(defender);
    assert(guard.every(f=>f.owner==="@@AI1@@"&&f.weapon==="GUARDPING"&&!f.proxy));
    assert.deepEqual(guard.map(f=>[f.tick,f.target]),damage(defender,a).concat(damage(defender,b)).map(h=>[h.tick,h.target]));
    assert(damage(defender,a).concat(damage(defender,b)).every(h=>h.weapon==="GUARDPING"&&h.damage===20));
    if(mobile){
        const first=retaliateOnly?14:2,death=retaliateOnly?134:122,end=retaliateOnly?183:171,
            firstRetarget=death+8,dualTicks=series(11,death-1,5);
        assert.equal(r.boarded,null);assert.deepEqual(riders,[]);
        assert.equal(r.attackAt,10);assert.equal(r.phaseAt,retaliateOnly?31:27);
        assert.equal(r.withdrawn.tick,death+1);assert.equal(r.after.tick,end);
        assert.deepEqual(r.records[0].bytes,[a,0,0,0,b,0,0,0]);
        assert.deepEqual(orders.map(o=>[o.tick,o.bytes[0],o.print]),[[10,OrderType.Attack,"Attack order [obj: RESPONDER, tile: 28,24]"]]);
        assert.deepEqual(r.deaths,[{tick:death,id:a,killer:defender}]);
        assert.deepEqual(guard.map(f=>[f.tick,f.target]),[
            ...series(first,death,8).map(t=>[t,a]),...series(firstRetarget,end-1,8).map(t=>[t,b])]);
        assert.deepEqual(shot(a).map(f=>f.tick),dualTicks);
        assert.deepEqual(shot(b).map(f=>f.tick),series(11,end-1,5));
        // Both independent player vehicles actually land hits in each same
        // game tick while the first target remains alive, not merely
        // receive simultaneous order records.
        assert.deepEqual(damage(a,defender).map(h=>h.tick),dualTicks);
        assert.deepEqual(damage(b,defender).filter(h=>h.tick<death).map(h=>h.tick),dualTicks);
        assert(damage(a,defender).concat(damage(b,defender)).every(h=>h.damage===5&&h.weapon==="CHALLENGEPING"));
        // Restrict persistence to the actual pressure interval. The ordinary
        // passive AI has a pre-input callback retasking at samples 4–5,
        // well before the first simultaneous incoming volley (tick 11).
        const stableFrom=retaliateOnly?first+1:12;
        assert(r.trace.filter(t=>t.tick<stableFrom).every(t=>t.target===null||t.target===a));
        const stable=r.trace.filter(t=>t.tick>=stableFrom&&t.tick<=death);
        assert.equal(stable.length,death-stableFrom+1);assert(stable.every(t=>t.target===a&&t.units[0].spawned&&t.units[1].spawned));
        if(retaliateOnly){
            assert(r.trace.filter(t=>t.tick<=11).every(t=>t.target===null));
            assert.equal(guard[0].tick,14);
        }
        assert(r.trace.filter(t=>t.tick>=firstRetarget+1).every(t=>t.target===b&&!t.units[0].spawned&&t.units[1].spawned));
        assert.deepEqual(r.sustained.units.map(u=>u.hp),[retaliateOnly?260:240,320,2960]);
        assert.deepEqual(r.after.units.map(u=>[u.hp,u.spawned]),[[0,false],[200,true],[retaliateOnly?2700:2725,true]]);
        return;
    }
    assert.equal(r.attackAt,109);assert.equal(r.sustained.tick,230);assert.equal(r.phaseAt,230);
    assert.equal(r.withdrawn.tick,286);assert.equal(r.after.tick,341);
    assert.equal(r.boarded?.tick,109);assert.deepEqual(r.boarded?.held,riders);assert.equal(r.boarded?.armed,2);
    assert.deepEqual(r.boarded?.riders,riders.map(id=>({id,spawned:false,limbo:true})));
    assert.equal(riders.length,2);assert.deepEqual(r.records[0].bytes,riders.flatMap(id=>[id,0,0,0]));
    assert.deepEqual(orders.map(o=>[o.tick,o.bytes[0],o.print]),[
        [35,OrderType.EnterTransport,"EnterTransport order [obj: VAN, tile: 20,24]"],
        [109,OrderType.Attack,"Attack order [obj: WATCH, tile: 28,24]"],
        [230,OrderType.Move,"Move order [obj: <none>, tile: 17,24]"],
        [230,OrderType.Attack,"Attack order [obj: WATCH, tile: 28,24]"]]);
    const proxy=shot(a);
    assert.deepEqual(proxy.map(f=>f.tick),series(148,229,3));
    assert(proxy.every(f=>f.weapon==="RIDERPING"&&f.proxy&&f.target===defender&&f.owner==="Blue"&&
        f.passenger===riders[0]&&JSON.stringify(f.roster)===JSON.stringify(riders)));
    assert.deepEqual(damage(a,defender).map(h=>h.tick),proxy.map(f=>f.tick));
    assert(damage(a,defender).every(h=>h.damage===4&&h.weapon==="RIDERPING"));
    assert.deepEqual(guard.map(f=>[f.tick,f.target]),[[171,a],[200,a],[229,a],[300,b],[329,b]]);
    for(const fire of guard){
        const charge=r.trace.filter(t=>t.tick>=fire.tick-20&&t.tick<=fire.tick);
        assert.equal(charge.length,21);
        assert.deepEqual(charge.map(t=>t.wait),series(0,20,1).reverse());
        assert(charge.every(t=>t.target===fire.target&&t.state===AttackState.FireUp&&t.task==="AttackTask"&&
            t.cancellable===false&&t.taskState?.type==="attack"));
        const incoming=fire.target===a?damage(a,defender):damage(b,defender);
        assert(incoming.filter(h=>h.tick>=fire.tick-20&&h.tick<fire.tick).length>=4);
    }
    assert.deepEqual(r.sustained.units.map(u=>u.hp),[940,1000,2888]);
    assert(r.withdrawn.units[0].spawned&&r.withdrawn.units[0].at![0]<=19);
    assert.deepEqual(r.deaths,[]);
    assert.deepEqual(r.after.units.map(u=>[u.hp,u.spawned]),[[940,true],[960,true],[2823,true]]);
}
export function checkPersistencePair(c:PersistenceCase,a:PersistenceResult,b:PersistenceResult){
    checkPersistence(c,a);checkPersistence(c,b);assert.deepEqual(b,a);
    return a.trace.length;
}
