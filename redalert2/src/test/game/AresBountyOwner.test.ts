import {expect,test} from "bun:test";
import {runBountyOwner,bountyOwnerCases,type BountyOwnerCase} from "@/test/helpers/AresBountyOwner";
const expected:Record<BountyOwnerCase,[number,number,string|null,number]>={
    ordinary:[175,30,"Lead",75],"new-owner":[100,105,"Broker",75],
    "new-owner-enabler":[100,105,"Broker",75],"old-owner-enabler":[100,30,null,75],
    "new-owner-friendly":[100,30,null,75],"new-owner-negative":[100,0,"Broker",-50],
    "no-bounty":[100,30,null,75],"victim-country":[100,30,null,75],
    "affordable-negative":[100,10,"Broker",-20],"broker-ally":[100,30,null,75],
    "broker-break":[100,105,"Broker",75],"lead-ally":[100,105,"Broker",75],
    "victim-pay":[175,30,"Lead",75],"victim-nopay":[100,30,null,75],"victim-same":[100,30,null,75],
    "rank-rookie-zero":[100,30,null,0],"rank-veteran":[100,155,"Broker",125],"rank-elite":[100,280,"Broker",250],
    "display-off":[100,105,null,75],"source-destroyed":[175,30,"Lead",75],"source-destroyed-friendly":[175,30,"Lead",75],
};
for(const mode of bountyOwnerCases)test("actual authored bounty owner: "+mode,()=>{
    const r=runBountyOwner(mode),[lead,broker,recipient,amount]=expected[mode];
    const transfer=!["ordinary","victim-pay","victim-nopay"].includes(mode);
    const targetTransfer=mode==="victim-pay"||mode==="victim-nopay"||mode==="victim-same";
    const deadSource=mode.startsWith("source-destroyed");
    const sourceOwner=transfer?(mode==="new-owner-friendly"||mode==="source-destroyed-friendly"?"Guard":"Broker"):"Lead";
    expect(r.before).toMatchObject({tick:0,source:"Lead",sourceDead:false,sourceInWorld:true,victimOwner:"Guard",victimHP:100,shots:0,brokerguard:mode==="broker-break",leadguard:false});
    for(const state of [r.before,r.flight,r.afterTransfer,r.beforeImpact]){
        expect([state.lead,state.broker,state.guard]).toEqual([100,30,0]);
        expect(state.kills).toEqual([0,0,0]);
        expect(state.victimDead).toBe(false);
    }
    expect(r.flight).toMatchObject({tick:1,source:"Lead",shots:1,victimHP:100});
    expect(r.afterTransfer).toMatchObject({tick:transfer?2:1,source:sourceOwner,sourceDead:deadSource,sourceInWorld:!deadSource,shots:1,victimHP:100});
    expect(r.beforeImpact).toMatchObject({tick:16,source:sourceOwner,victimOwner:targetTransfer?"Broker":"Guard",sourceDead:deadSource,sourceInWorld:!deadSource,shots:1,victimHP:100,brokerguard:mode==="broker-ally",leadguard:mode==="lead-ally"});
    if(transfer)expect(r.changes).toContainEqual({tick:1,id:r.sourceId,from:"Lead",to:sourceOwner});
    if(targetTransfer)expect(r.changes).toContainEqual({tick:15,id:r.victimId,from:"Guard",to:"Broker"});
    if(mode==="broker-ally")expect(r.changes).toContainEqual({tick:15,alliance:["Broker","Guard"],changeType:1});
    if(mode==="broker-break")expect(r.changes).toContainEqual({tick:15,alliance:["Guard","Broker"],changeType:2});
    if(mode==="lead-ally")expect(r.changes).toContainEqual({tick:15,alliance:["Lead","Guard"],changeType:1});
    if(r.rank!==undefined)expect([r.before.victimRank,r.beforeImpact.victimRank]).toEqual([r.rank,r.rank]);
    if(mode==="new-owner-enabler"||mode==="old-owner-enabler")expect(r.enablerOwners).toEqual([mode==="old-owner-enabler",mode==="new-owner-enabler"]);
    expect(r.end).toMatchObject({lead,broker,guard:0,victimHP:0,victimDead:true,shots:0});
    expect(r.end.kills).toEqual([1,0,0]);
    expect(r.end.scores).toEqual([mode==="lead-ally"?0:50,0,0]);
    expect(r.destroyed.filter(e=>e.id===r.victimId)).toEqual([{tick:17,id:r.victimId,source:r.sourceId,creditPlayer:"Lead"}]);
    if(deadSource)expect(r.destroyed).toContainEqual({tick:1,id:r.sourceId,source:null,creditPlayer:null});
    expect(r.amount).toBe(amount);
    expect(r.events).toEqual(recipient?[{tick:17,player:recipient,source:r.sourceId,target:r.victimId,amount}]:[]);
    console.log(JSON.stringify({mode,end:[r.end.lead,r.end.broker,r.end.guard],events:r.events,changes:r.changes,destroyed:r.destroyed,kills:r.end.kills,scores:r.end.scores}));
});
