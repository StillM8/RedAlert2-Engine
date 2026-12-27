import assert from "node:assert/strict";
import {BuildStatus} from "@/game/gameobject/BuildStatus";
import type {EmpTemporalCase,runEmpTemporalPresentation} from "./AresEmpTemporalPresentation";

export const empTemporalCases:EmpTemporalCase[]=["temporal","stock-temporal","legacy-global","ares-type","ares-global",
    "ares-none","global-none","no-art","legacy-hardened","stock-legacy","ordinary","ares-queued","ares-queued-expire"];
type Result=ReturnType<typeof runEmpTemporalPresentation>;

export function assertEmpTemporalPresentation(mode:EmpTemporalCase,r:Result,detached:Result){
    assert(r.present&&!detached.present);
    assert.deepEqual(r.rows.map(s=>s.state),detached.rows.map(s=>s.state));
    assert.deepEqual(detached.animations,[]);
    const temporal=mode.endsWith("temporal"),emp=["legacy-global","ares-type","ares-global","ares-none","global-none","no-art"].includes(mode);
    assert.deepEqual(r.shots.map(s=>[s.source,s.weapon]),Array.from({length:temporal?2:1},()=>[r.source,"ProbeShot"]));
    const first=r.rows.find(s=>s.state.tick===r.first),last=r.rows.at(-1);
    assert(first&&last);
    assert(first.buildingVisible);
    assert.deepEqual(last.visible,[]);
    const position=[6272,0,5760];
    for(const a of r.animations)assert.deepEqual(a.position,position);
    if(temporal){
        assert.equal(first.state.hp,200);assert.equal(first.state.warped,true);
        assert.equal(first.state.emp,0);assert.equal(first.state.deactivated,false);
        assert.equal(first.state.temporal.eraseTicks,2000);
        assert.deepEqual(first.state.temporal.attackerIds,[r.source]);
        assert.equal(first.state.powered,true);assert.equal(first.buildingPowered,false);
        assert.deepEqual(r.empEvents,[]);
        assert(r.release!==undefined&&r.reacquire!==undefined);
        const released=r.rows.find(s=>s.state.tick===r.release),reacquired=r.rows.find(s=>s.state.tick===r.reacquire);
        assert.equal(released.state.warped,false);assert.equal(released.state.hp,200);assert.equal(released.buildingPowered,true);
        assert.equal(reacquired.state.temporal.eraseTicks,2000);
        assert.deepEqual(r.deaths,[{tick:r.reacquire+19,target:r.target,source:r.source,player:"Blue",weapon:"ProbeShot",hp:0,temporal:true}]);
        assert.deepEqual(r.unspawns,[{tick:r.deaths[0].tick,target:r.target}]);
        assert.equal(last.state.destroyed,true);assert.equal(last.buildingVisible,false);
        assert.deepEqual(r.animations.map(a=>a.name),["ProbeChrono","ProbeChrono","ProbeAway"]);
        const [a,b,c]=r.animations;
        assert.deepEqual([a.created,b.created,c.created],[r.first,r.reacquire,r.deaths[0].tick]);
        assert.deepEqual([a.loop,b.loop,c.loop],[-1,-1,1]);
        assert.equal(a.ended[0],r.release);assert.equal(b.ended[0],r.deaths[0].tick);
        assert(a.finished!==undefined&&a.finished>=r.release&&a.finished<r.reacquire);
        assert(b.finished!==undefined&&b.finished>=r.deaths[0].tick);
        assert(c.finished!==undefined&&c.finished>=r.deaths[0].tick);
        for(const row of r.rows.filter(s=>s.state.warped)) {
            assert(row.visible.some((v:any)=>v.name==="ProbeChrono"&&v.meshes>0&&v.loop===-1));
            assert.equal(row.state.hp,200);
        }
        assert(r.rows.some(s=>s.visible.some((v:any)=>v.name==="ProbeAway"&&v.meshes>0)));
        assert(r.rows.every(s=>s.state.emp===0&&!s.state.deactivated));
        return;
    }
    assert.deepEqual(r.deaths,[]);assert.deepEqual(r.unspawns,[]);
    assert.equal(last.buildingVisible,true);assert.equal(last.state.destroyed,false);
    assert(r.rows.every(s=>!s.state.warped));
    if(mode.startsWith("ares-queued")){
        assert(r.placement&&r.release!==undefined);
        assert.deepEqual(r.placement,{tick:r.first-2,id:r.target,status:BuildStatus.BuildUp,owner:"Amber",paid:100,credits:900});
        assert.equal(first.state.status,BuildStatus.BuildUp);
        assert.equal(first.state.hp,199);
        assert.equal(first.state.deactivated,false);
        assert.equal(first.state.emp,mode==="ares-queued"?250:5);
        assert.equal(r.release,r.first+first.state.emp);
        assert.equal(last.state.status,BuildStatus.Ready);
        assert.equal(last.state.credits,900);
        assert.equal(last.state.powered,true);
        const waiting=r.rows.filter(s=>s.state.emp>0&&!s.state.deactivated),active=r.rows.filter(s=>s.state.deactivated);
        assert(waiting.length>0);
        assert(waiting.every(s=>s.visible.length===0));
        if(mode==="ares-queued-expire"){
            assert.equal(waiting.length,5);
            assert.deepEqual(active,[]);assert.deepEqual(r.empEvents,[]);assert.deepEqual(r.animations,[]);
        }else{
            assert(waiting.length>100);
            assert(active.length>100);
            assert.equal(active[0].state.status,BuildStatus.Ready);
            assert.deepEqual(r.empEvents,[{tick:active[0].state.tick-1,active:true,frames:active[0].state.emp+1,owner:"Blue"},
                {tick:r.release-1,active:false,frames:0,owner:null}]);
            assert.deepEqual(r.animations.map(a=>a.name),["ProbeType"]);
            const a=r.animations[0];assert.equal(a.created,active[0].state.tick);assert.equal(a.loop,-1);
            assert.deepEqual(a.ended,[r.release]);assert(a.finished!==undefined&&a.finished>=r.release&&a.finished<last.state.tick);
            assert(active.every(s=>s.visible.length===1&&s.visible[0].name==="ProbeType"&&s.visible[0].meshes>0));
            assert(new Set(active.map(s=>s.visible[0].frame)).size>1);
        }
        return;
    }
    if(emp){
        assert(r.release!==undefined);
        assert.deepEqual(r.empEvents,[{tick:r.first-1,active:true,frames:28,owner:"Blue"},
            {tick:r.release-1,active:false,frames:0,owner:null}]);
        assert.equal(first.state.emp,28);assert.equal(first.state.deactivated,true);
        assert.equal(r.release,r.first+28);
        assert.equal(first.state.hp,mode==="legacy-global"?200:199);
        assert.equal(last.state.hp,first.state.hp);assert.equal(last.state.emp,0);assert.equal(last.state.deactivated,false);
        if(mode!=="legacy-global"){
            assert.equal(first.state.powered,false);assert.equal(first.buildingPowered,false);
            assert.equal(last.state.powered,true);assert.equal(last.buildingPowered,true);
        }
        const expected=mode==="ares-type"?"ProbeType":mode==="ares-global"||mode==="legacy-global"?"ProbeGlobal":undefined;
        assert.deepEqual(r.animations.map(a=>a.name),expected?[expected]:[]);
        if(expected){
            const a=r.animations[0];assert.equal(a.created,r.first);assert.equal(a.loop,-1);
            assert.deepEqual(a.ended,[r.release]);assert(a.finished!==undefined&&a.finished>=r.release&&a.finished<last.state.tick);
            const active=r.rows.filter(s=>s.state.deactivated);
            assert.equal(active.length,28);
            assert(active.every(s=>s.visible.length===1&&s.visible[0].name===expected&&s.visible[0].meshes>0&&s.visible[0].loop===-1));
            assert(new Set(active.map(s=>s.visible[0].frame)).size>1);
        }else assert(r.rows.every(s=>s.visible.length===0));
    }else{
        assert.deepEqual(r.empEvents,[]);assert.deepEqual(r.animations,[]);
        assert(r.rows.every(s=>s.state.emp===0&&!s.state.deactivated&&s.visible.length===0));
        assert.equal(first.state.hp,mode==="legacy-hardened"?200:mode==="stock-legacy"?172:193);
        assert.equal(last.state.hp,first.state.hp);
    }
}
