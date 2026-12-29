import assert from "node:assert/strict";
import type { scriptedDestroyCases } from "./ScriptedDestroySkirmish";
type Mode=typeof scriptedDestroyCases[number];
export function assertScriptedDestroy(mode:Mode,r:any) {
    for(const side of ["Blue","Amber"]){
        const initial=r.before.filter((o:any)=>o.owner===side);
        assert.deepEqual(initial.map((o:any)=>o.name).sort(),["ATTACKER","DEPOT","MECHANIC","PLANE","SKIFF","VAN"]);
        for(const o of initial)assert.equal(o.spawned&&o.owned&&!o.destroyed&&!o.disposed&&o.hp>0,true);
    }
    assert.equal(r.flagBefore,false);
    const expected=r.before.filter((o:any)=>{
        if(mode==="combat")return o.id===r.combatTarget;
        if(o.owner!=="Blue")return false;
        if(mode==="all")return true;
        if(mode==="buildings")return o.name==="DEPOT";
        if(mode==="land")return !["DEPOT","PLANE"].includes(o.name); // existing predicate, NOT native non-naval parity
        if(mode==="naval")return o.name==="SKIFF";
        return false;
    });
    const ids=expected.map((o:any)=>o.id).sort((a:number,b:number)=>a-b);
    assert.deepEqual(r.after.filter((o:any)=>o.destroyed).map((o:any)=>o.id).sort((a:number,b:number)=>a-b),ids);
    assert.deepEqual(r.observed.map((o:any)=>o.target).sort((a:number,b:number)=>a-b),ids);
    for(const o of r.after){
        if(ids.includes(o.id))assert.deepEqual([o.spawned,o.owned,o.destroyed,o.disposed,o.hp],[false,false,true,true,0]);
        else assert.deepEqual([o.spawned,o.owned,o.destroyed,o.disposed,o.hp],[true,true,false,false,r.before.find((p:any)=>p.id===o.id).hp]);
    }
    if(mode==="combat"){
        assert.equal(r.completed,false);
        assert.equal(ids.length,1);
        assert.deepEqual(r.observed[0].attacker,{playerName:"Blue",objId:r.combatSource,weaponName:"FixtureShot"});
        assert.deepEqual(r.afterStats.map((s:any,i:number)=>[s.kills-r.beforeStats[i].kills,s.lost-r.beforeStats[i].lost,s.score-r.beforeStats[i].score]),[[1,0,25],[0,1,0]]);
    }else{
        assert.equal(r.completed,true);
        assert.ok(r.tickAtCompletion>=15&&r.tickAtCompletion<=40);
        assert.equal(r.observed.every((o:any)=>o.attacker===null),true);
        assert.deepEqual(r.afterStats.map((s:any,i:number)=>[s.kills-r.beforeStats[i].kills,s.lost-r.beforeStats[i].lost,s.score-r.beforeStats[i].score]),[[0,ids.length,0],[0,0,0]]);
    }
    assert.deepEqual(r.afterStats.map((s:any)=>s.credits),r.beforeStats.map((s:any)=>s.credits));
    assert.ok(r.nextTick>r.tickAtCompletion);
}
