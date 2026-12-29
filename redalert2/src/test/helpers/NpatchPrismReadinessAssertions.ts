import {BuildStatus} from "@/game/gameobject/BuildStatus";
import type {prismReadinessBattle} from "./NpatchPrismReadiness";
import type {PrismReadinessCase} from "./NpatchPrismReadinessCases";
type Result=ReturnType<typeof prismReadinessBattle>;

export function comparePrismReadinessGameplay(a:Result,b:Result,eq:(a:unknown,b:unknown)=>void){
    for(const k of ["ticket","placements","statuses","sales","beams","fires","hits","phases","trace","final"] as const)eq(a[k],b[k]);
}

export function verifyPrismReadiness(mode:PrismReadinessCase,r:Result,eq:(a:unknown,b:unknown)=>void){
    const paid=["paid-lifecycle","stock-lifecycle","place-attack","sale-first","attack-first","assigned-sale"].includes(mode);
    const lifecycle=mode.endsWith("lifecycle")||mode==="place-attack",stock=mode==="stock-lifecycle";
    const expectedBeam=lifecycle||mode==="ready"||mode==="assigned-sale";
    const saleTick=lifecycle?298:mode==="assigned-sale"?277:276;
    eq(r.master,2);eq(r.target,3);eq(r.provider,paid?6:mode==="none"?null:4);
    eq(r.trace.length,r.final.tick);
    eq(r.final.credits,paid?940:1000);
    eq(r.final.q,{status:0,size:0,spent:null});
    if(paid){
        eq(r.ticket,{tick:167,credits:880,spent:120,progress:1,size:1});
        eq(r.placements,[{tick:167,id:6,owner:"Blue",status:BuildStatus.BuildUp,value:120,credits:880,at:[21,22]}]);
        eq(r.statuses,[{tick:274,id:6,status:BuildStatus.Ready},{tick:saleTick,id:6,status:BuildStatus.BuildDown}]);
        eq(r.sales,[{tick:saleTick+107,id:6,credits:940,spawned:false}]);
        eq(r.final.provider.spawned,false);
        eq(r.trace.filter(s=>s.tick>r.placements[0].tick&&s.tick<=r.sales[0].tick)
            .every(s=>s.credits===880&&s.provider.spawned),true);
        eq(r.trace.filter(s=>s.tick>r.sales[0].tick).every(s=>s.credits===940&&!s.provider.spawned),true);
    }else{
        eq(r.ticket,undefined);eq(r.placements,[]);eq(r.sales,[]);
        eq(r.statuses,mode==="none"?[]:[{tick:107,id:4,status:BuildStatus.Ready}]);
    }
    const labels=lifecycle?[mode==="place-attack"?"placing-and-attacking":"building","ready","selling"]:[mode];
    eq(r.phases.map(p=>p.label),labels);
    eq(r.beams.length,expectedBeam?1:0);eq(r.visuals.length,r.beams.length);
    eq(r.fires.length,labels.length);eq(r.hits.length,labels.length);
    for(const p of r.phases){
        const selectedReady=p.label==="ready",assigned=p.label==="assigned-sale",placing=p.label==="placing-and-attacking",
            selling=["selling","sale-first","attack-first","assigned-sale"].includes(p.label),
            building=p.label==="building"||placing;
        const loss=selectedReady&&!stock?100:40;
        eq(p.before.hp-p.after.hp,loss);eq(p.beams.length,selectedReady||assigned?1:0);
        const fire=p.fires[0];
        eq(p.fires.length,1);eq(fire.weapon,"SampleRay");eq(p.hits,[{tick:fire.tick,amount:loss,owner:"Blue"}]);
        eq(fire.providerStatus,building?BuildStatus.BuildUp:selling?BuildStatus.BuildDown:mode==="none"?null:BuildStatus.Ready);
        eq(fire.providerSpawned,mode==="none"?null:true);
        eq(fire.providerDisabled,mode==="none"?null:p.label==="building"||p.label==="selling");
        eq(fire.owner,mode==="none"?null:mode==="foreign"?"Amber":"Blue");
        if(placing)eq(fire.tick,r.placements[0].tick);
        if(p.label==="sale-first"||p.label==="attack-first"||assigned)eq(fire.tick,saleTick);
        if(p.label==="building")eq(p.before.provider.status,BuildStatus.BuildUp);
        if(p.label==="selling")eq(p.before.provider.status,BuildStatus.BuildDown);
        if(selectedReady||assigned){
            eq(p.before.provider.status,BuildStatus.Ready);eq(p.before.provider.disabled,false);
            eq(p.before.provider.support.supportCooldownTicks,0);
            eq(p.beams[0].tick,fire.tick-1);
        }
        if(assigned){
            eq(p.assigned.hp,p.before.hp);eq(p.assigned.provider.status,BuildStatus.Ready);
            eq(p.assigned.provider.support.supportMasterId,r.master);
            eq(p.assigned.provider.support.supportTargetId,r.master);
            eq(p.assigned.provider.support.supportSequenceId,p.beams[0].sequence);
            eq(p.assigned.masterSupport.sequence.nodes.map(n=>n.towerId),[r.master,r.provider]);
            eq(p.assigned.masterSupport.sequence.nodes.find(n=>n.towerId===r.provider).activated,true);
            eq(p.after.provider.support.supportMasterId,null);
        }
        eq(p.after.masterSupport.sequence,null);
        if(p.after.provider)eq(p.after.provider.support.supportMasterId,null);
    }
    for(const beam of r.beams){
        eq({source:beam.source,receiver:beam.receiver,status:beam.status,receiverStatus:beam.receiverStatus,
            owner:beam.owner,spawned:beam.spawned,rof:beam.rof,sequence:beam.sequence,src:beam.src,dst:beam.dst,flh:beam.flh},{
            source:r.provider,receiver:r.master,status:BuildStatus.Ready,receiverStatus:BuildStatus.Ready,owner:"Blue",spawned:true,
            rof:20,sequence:1,src:[5504,0,5760],dst:[5760,0,5760],flh:[0,0,32]});
    }
    eq(r.visuals.map(v=>({event:v.event,name:v.name,start:v.start,end:v.end,points:v.points})),
        r.beams.map(beam=>({event:beam,name:"fx_laser",start:[5504,32,5760],end:[5760,0,5760],points:4})));
}
