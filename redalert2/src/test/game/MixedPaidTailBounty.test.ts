import {test,expect} from "bun:test";
import {mixedPaidTailBounty} from "../helpers/MixedPaidTailBounty";
for(const eligible of [true,false])for(const offset of [12,15])test("actual paid infantry tail then later ordinary game bounty: "+eligible+"/"+offset,()=>{
    const r=mixedPaidTailBounty(eligible,offset);
    expect(r.born).toBe(66);
    expect(r.start).toEqual({tick:66+offset,id:7,price:75,wallet:925,phase:offset===12?"held-outside":"released-idle",kind:"paid-infantry-default-postclear-exit"});
    expect([r.paired,r.release,r.settle,r.removed,r.credit,r.draws]).toEqual([138-offset,offset===12?79:81,84,101,eligible?101:0,0]);
    expect(r.after).toEqual({wallet:eligible?1000:925,built:1,id:7,price:75,births:1,kills:1,targetGone:true});
    expect(r.initial&&r.all&&r.world&&r.ext).toBe(true);
},30000);
