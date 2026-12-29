import assert from "node:assert/strict";
import { successfulAssaults, type hostileAssaultCases } from "./AresHostileAssaultSkirmish";
type Mode=typeof hostileAssaultCases[number];
export function assertHostileAssault(mode:Mode,r:any) {
    const success=successfulAssaults.has(mode),race=mode==="race-evacuate";
    assert.deepEqual(r.before.roster,[]);
    assert.equal(r.flag,mode!=="unflagged");
    assert.deepEqual(r.occupied.roster,mode==="empty"?[]:r.before.victims.map((u:any)=>u.id));
    assert.equal(r.occupied.hostOwner,"Blue");
    const actor=r.after.actor;
    assert.deepEqual([actor.spawned,actor.owned,actor.limbo,actor.destroyed,actor.disposed,actor.hp],[true,true,false,false,false,100]);
    assert.equal(r.after.hostHP,300);
    if(success||race){
        assert.equal(r.active,"ares-assault-garrison");
        assert.equal(r.activeTarget,r.target);
        assert.equal(r.activeError,"Error: Cannot restore unit order task unclassified-task");assert.equal(r.activeUnchanged,true);
        assert.equal(r.after.outside,true);
    }else assert.equal(r.active,null);
    if(success){
        assert.deepEqual(r.after.roster,[]);
        for(const u of r.after.victims)assert.deepEqual([u.spawned,u.owned,u.destroyed,u.disposed,u.hp],[false,false,true,true,0]);
        assert.deepEqual(r.observed.map((e:any)=>e.target).sort((a:number,b:number)=>a-b),r.before.victims.map((u:any)=>u.id));
        assert.ok(r.observed.every((e:any)=>e.attacker?.player==="Amber"&&e.attacker.obj===actor.id&&e.attacker.weapon===null));
        assert.deepEqual(r.after.stats,[{kills:0,lost:2,score:0,credits:1000},{kills:2,lost:0,score:24,credits:1000}]);
        assert.equal(r.after.hostOwner,mode==="neutral"||mode==="raidable"?r.before.hostOwner:"Blue");
        assert.equal(r.after.temporary,false);
    }else{
        assert.deepEqual(r.observed,[]);
        assert.deepEqual(r.after.stats,r.occupied.stats);
        assert.equal(r.after.hostOwner,"Blue");
        if(race||mode==="empty"){
            assert.deepEqual(r.after.roster,[]);
            for(const u of r.after.victims)assert.deepEqual([u.spawned,u.owned,u.destroyed,u.disposed,u.hp],[true,true,false,false,100]);
        }else{
            assert.deepEqual(r.after.roster,r.occupied.roster);
            for(const u of r.after.victims)assert.deepEqual([u.spawned,u.owned,u.destroyed,u.disposed,u.hp],[false,true,false,false,100]);
        }
    }
    assert.deepEqual(r.savedRoster,r.after.roster);
    assert.deepEqual([...r.savedLimbo].sort((a:number,b:number)=>a-b),[...r.after.roster].sort((a:number,b:number)=>a-b));
    if(r.after.roster.length){
        assert.deepEqual(r.cleanup.roster,[]);
        assert.equal(r.cleanup.hostOwner,"Blue");
        assert.deepEqual(r.cleanup.stats,r.after.stats);
        for(const u of r.cleanup.victims)assert.deepEqual([u.spawned,u.owned,u.destroyed,u.disposed,u.hp],[true,true,false,false,100]);
    }else assert.equal(r.cleanup,null);
    assert.equal(r.settled,true);
    assert.equal(r.restoreError,null);
    assert.equal(r.restored,true);
}
