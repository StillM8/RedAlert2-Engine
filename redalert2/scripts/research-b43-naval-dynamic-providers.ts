import assert from 'node:assert/strict';
import {observeB43NavalDynamicProvider as observe,type DynamicNavalOptions} from '../src/test/helpers/B43NavalDynamicProviderResearch';
import {BuildStatus} from '../src/game/gameobject/Building';
import {QueueStatus} from '../src/game/player/production/ProductionQueue';

// Prepared, not executed. This runner reports actual route observations;
// it does not assume the predicted generic placement gap exists.
const cases:[string,DynamicNavalOptions][]=[
 ['open-above7',{mode:'open-above7',edition:'extended-169',limit:99}],
 ['normal-switch',{mode:'normal-switch',edition:'extended-169',limit:-7}],
 ...(['none','extended-169'] as const).flatMap(edition=>[
    [`gain-custom-${edition}`,{mode:'gain-custom',edition,limit:-7}],
    [`gain-explicit-${edition}`,{mode:'gain-explicit',edition,limit:-7}],
    [`loss-primary-${edition}`,{mode:'loss-primary',edition,limit:-7}],
    [`loss-only-${edition}`,{mode:'loss-only',edition,limit:-7}],
    [`construct-unready-${edition}`,{mode:'construct-unready',edition,limit:-7}],
 ] as [string,DynamicNavalOptions][]),
 ['gain-custom-human-stock',{mode:'gain-custom',edition:'none',human:true,limit:-7}],
 ['gain-custom-mixed',{mode:'gain-custom',edition:'extended-169',phobos:true,limit:-7}],
 ['gain-explicit-human-stock',{mode:'gain-explicit',edition:'none',human:true,limit:-7}],
 ['gain-explicit-mixed',{mode:'gain-explicit',edition:'extended-169',phobos:true,limit:-7}],
 ['gain-explicit-phobos',{mode:'gain-explicit',edition:'none',phobos:true,limit:-7}],
 ['initial-custom-positive',{mode:'initial-custom',edition:'extended-169',limit:1,limitSwitch:false}],
 ['initial-custom-negative',{mode:'initial-custom',edition:'extended-169',limit:-1,limitSwitch:false}],
 ['initial-explicit-negative',{mode:'initial-explicit',edition:'extended-169',limit:-1,limitSwitch:false}],
 ['named-explicit-negative',{mode:'named-explicit',edition:'extended-169',limit:-1,limitSwitch:false}],
];
const requested=process.argv.slice(2);
assert(requested.length>0,`Select explicit named cases only: ${cases.map(([name])=>name).join(', ')}`);
const selected=cases.filter(([name])=>requested.includes(name));
assert.equal(selected.length,new Set(requested).size,'Unknown requested research case');
let witnessed=0,incomplete=0;
for(const [name,opts] of selected){
 try{
    const r=observe(opts);console.log(JSON.stringify({name,opts,r}));
    const final=r.capture.final;
    assert.equal(r.ai,!opts.human);assert.deepEqual(r.autonomousOrders,[]);
    const initial=r.capture.initial;
    assert.equal(initial.providerA?.owner,r.actor);assert.equal(initial.providerA?.status,BuildStatus.Ready);
    assert.equal(initial.providerA?.naval,true);assert.equal(initial.providerA?.waterBound,true);
    if(opts.mode==='gain-custom'||opts.mode==='initial-custom')assert.equal(initial.providerB?.custom,true,'Actual custom foundation was not parsed');
    if(opts.mode==='gain-explicit'||opts.mode==='initial-explicit'||opts.mode==='named-explicit')assert.equal(initial.providerB?.explicit,true,'Actual explicit-only provider was not parsed');
    if(opts.mode.startsWith('gain-')||opts.mode==='loss-only')assert.equal(initial.providerB?.owner,r.enemy);
    else if(opts.mode==='construct-unready')assert.equal(initial.providerB,null);
    else assert.equal(initial.providerB?.owner,r.actor);
    if(opts.mode!=='construct-unready')assert.equal(initial.providerB?.status,BuildStatus.Ready,'Preplaced special/normal provider was not Ready at admission');
    assert(r.wire.every(w=>w.max===7&&w.size<=7));assert.equal(final.selectedBudget,null);
    assert.equal(final.built,r.births.length);assert.equal(final.history,(opts.limit??-7)<0?final.built:0);
    assert(r.births.every(b=>b.actualFactory&&b.paid===300&&b.value===300));
    assert.equal(new Set(r.births.map(b=>b.id)).size,r.births.length);
    assert.deepEqual(r.errors,[],`unestablished scenario witness: ${r.errors.join('; ')}`);
    if(opts.mode==='open-above7'){
        assert.equal(r.capture.firstBatch.built,7);assert.equal(final.built,10);assert.equal(final.owned.length,10);assert.equal(r.currentDistinct,10);
        assert.equal(final.bank,0);assert.equal(final.queue.size,0);assert.deepEqual(r.physicalGaps,[]);
    }else if(opts.mode.startsWith('initial-')||opts.mode==='named-explicit'){
        assert.deepEqual(r.wire.map(w=>w.size),[1,1]);assert.equal(final.built,1);assert.equal(final.bank,2700);
        if(opts.mode==='named-explicit')assert.equal(r.births[0].actualFactory.name,'FIELD_B');
    }else{
        const held=r.capture.held,before=r.capture.beforeHold;
        assert.equal(held.queue.status,QueueStatus.Ready);assert.equal(held.queue.items[0].creditsSpent,300);assert.equal(held.sameHeldTicket,true);
        assert.equal(held.nextId,before.nextId);assert.equal(held.bank,before.bank);assert.deepEqual(held.queue,before.queue);assert.equal(held.history,before.history);
        if(r.expectedTransfer){assert(r.expectedTransfer.id!==undefined);assert(r.ownerEvents.some(e=>e.id===r.expectedTransfer!.id&&e.owner===r.expectedTransfer!.to&&e.previous!==e.owner));assert.equal(r.capture.afterTransfer.flag,true);}
        if(opts.mode==='construct-unready'){
            assert.equal(r.capture.afterConstructionPlacement.providerB?.status,BuildStatus.BuildUp);
            assert.equal(r.capture.afterPrimaryCommand.providerB?.status,BuildStatus.BuildUp);
        }
        if(opts.mode==='normal-switch'){
            assert.equal(r.capture.afterPrimaryCommand.primary,r.capture.initial.providerB?.id);
            assert(r.births.some(b=>b.fromHeldTicket&&b.actualFactory.name==='FIELD_B'&&b.at[0]===34&&b.at[1]===26));
            assert.deepEqual(r.physicalGaps,[]);
        }
        // Dynamic cases deliberately do not assert speculative result of
        // source switching, refund, or placement. Their exact trace is the
        // baseline evidence to review before any root-approved correction.
    }
    witnessed++;
    console.log(`OBSERVED ${name}: ${r.physicalGaps.length} invalid birth-cell witnesses, ${r.nonReadySources.length} non-Ready source witnesses, ${r.currentDistinct}/${final.owned.length} distinct live cells, paid ${final.built}, pending ${final.queue.size}`);
 }catch(e){incomplete++;console.log(`INCOMPLETE ${name}: ${String(e)}`);}
}
console.log(`${witnessed} established actual observations, ${incomplete} incomplete scenario witnesses (no runtime changes)`);
if(incomplete)process.exitCode=1;
