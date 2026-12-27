import assert from "node:assert/strict";
import type {PulledMoveCase,runPulledMoveSound} from "./NpatchPulledMoveSound";
export const pulledMoveCases:PulledMoveCase[]=[{},{switchLifter:true},{stock:true},{stock:true,switchLifter:true},
    {ordinary:true},{noMoveSound:true},{oneShot:true}];
type Result=ReturnType<typeof runPulledMoveSound>;

export function assertPulledMoveSound(cfg:PulledMoveCase,r:Result,detached:Result){
    assert(r.present&&!detached.present);
    assert.deepEqual(r.trace.map(t=>t.state),detached.trace.map(t=>t.state));
    assert.deepEqual(detached.soundEvents,[]);
    const cargo=r.ids.indexOf(r.target),source=r.ids.indexOf(r.source),other=r.ids.indexOf(r.other);
    const at=(tick:number)=>r.trace.find(t=>t.state.tick===tick);
    const first=at(r.moving),acquire=at(r.acquired),release=at(r.released);
    assert(first&&acquire&&release);
    assert.equal(first.state.units[cargo].idle,false);
    assert(first.state.units[cargo].velocity.some((v:number)=>v!==0));
    const targetEvents=r.soundEvents.filter(e=>e.object===r.target);
    const starts=(id:number)=>r.soundEvents.filter(e=>e.object===id&&e.kind==="start");
    const stops=(id:number)=>r.soundEvents.filter(e=>e.object===id&&e.kind==="stop");
    assert(r.soundEvents.every(e=>e.kind!=="start"||!e.held&&e.channel==="Effect"&&e.volume===0.35));
    assert.deepEqual(r.shots.map(s=>s.source),cfg.switchLifter?[r.source,r.second]:[r.source]);
    assert(r.shots.every(s=>s.weapon==="ProbeHold"));
    const held=r.trace.filter(t=>t.state.units[cargo].hold.active);
    if(cfg.ordinary){
        assert.deepEqual(held,[]);
        assert.equal(acquire.state.units[cargo].hp,199);
        assert.equal(acquire.state.units[cargo].disabled,false);
        assert.equal(starts(r.target).length,1);
        assert.equal(stops(r.target).length,1);
        assert.deepEqual(acquire.active[cargo],[starts(r.target)[0].id]);
        assert.deepEqual(release.active[cargo],[starts(r.target)[0].id]);
    }else{
        assert(held.length>=40);
        assert.equal(acquire.state.units[cargo].hold.holdTicks,40);
        assert.equal(acquire.state.units[cargo].hold.lifterId,r.source);
        assert.equal(acquire.state.units[cargo].hp,200);
        assert(held.every(t=>t.state.units[cargo].disabled&&t.state.units[cargo].hp===200&&t.active[cargo].length===0));
        // This is not merely an idle object: retained real movement state,
        // nonzero velocity and limited existing cell-completion displacement
        // remain during the logical hold. Neither causes a voluntary cue.
        assert(held.some(t=>!t.state.units[cargo].idle&&t.state.units[cargo].velocity.some((v:number)=>v!==0)));
        assert(new Set(held.map(t=>JSON.stringify(t.state.units[cargo].position))).size>1);
        assert(!r.soundEvents.some(e=>e.object===r.target&&e.kind==="start"&&e.tick>=r.acquired&&e.tick<r.released));
        assert.equal(release.state.units[cargo].hold.active,false);
        assert.equal(release.state.units[cargo].disabled,false);
        assert.equal(release.state.units[cargo].hp,170);
        assert.equal(r.released,(r.switched??r.acquired)+40);
        if(cfg.switchLifter){
            assert(r.switched!==undefined);
            const switched=at(r.switched);
            assert.equal(switched.state.units[cargo].hold.lifterId,r.second);
            assert.equal(switched.state.units[cargo].hold.holdTicks,40);
            assert.deepEqual([...new Set(held.map(t=>t.state.units[cargo].hold.lifterId))],[r.source,r.second]);
        }
        if(cfg.noMoveSound)assert.deepEqual(targetEvents,[]);
        else{
            assert.equal(starts(r.target).length,2);
            assert(starts(r.target)[0].tick<=r.moving);
            assert.equal(starts(r.target)[1].tick,r.released);
            assert(starts(r.target).every(e=>e.owner==="Amber"&&e.name==="ProbeCargoMove"&&e.loop===!cfg.oneShot));
            if(cfg.oneShot)assert.equal(stops(r.target).length,0);
            else{
                assert.equal(stops(r.target).length,2);
                assert.equal(stops(r.target)[0].tick,r.acquired);
                assert.equal(stops(r.target)[0].id,starts(r.target)[0].id);
                assert.equal(stops(r.target)[1].id,starts(r.target)[1].id);
            }
        }
        assert(held.some(t=>t.active[source].length===1&&!t.state.units[source].idle));
        assert(held.some(t=>t.active[other].length===1&&!t.state.units[other].idle));
    }
    for(const [id,name,owner] of [[r.source,"ProbeSourceMove","Blue"],[r.other,"ProbeOtherMove","Amber"]] as const){
        assert.equal(starts(id).length,1);assert.equal(stops(id).length,1);
        assert.equal(starts(id)[0].name,name);assert.equal(starts(id)[0].owner,owner);
        assert.equal(stops(id)[0].id,starts(id)[0].id);
    }
    const final=r.trace.at(-1);
    assert.deepEqual(final.state.units[cargo].cell,[29,23]);
    assert.deepEqual(final.state.units[other].cell,[30,24]);
    assert.deepEqual(final.state.units[source].cell,[21,22]);
    assert(final.state.units.every((u:any)=>u.idle));
    assert(final.active.every((a:number[])=>a.length===0));
}
