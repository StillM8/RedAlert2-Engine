import {expect,test} from "bun:test";
import {runMixedDemand,startMixedDemand,type MixedDemandVariant} from "@/test/helpers/YrStockCampaignPaidMixedDemandScenario";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {QueueStatus} from "@/game/player/production/ProductionQueue";
import {TaskStatus} from "@/game/gameobject/task/system/TaskStatus";
type Row=ReturnType<ReturnType<typeof startMixedDemand>["read"]>;
const pending=(r:Row)=>{
    const s=r.team.pendingPaidAiDemand;
    return s?.mode==="mixed-two"?s:undefined;
};
const phases=(r:Row)=>pending(r)?.slots.map(s=>s.phase);
const birth=(tick:number,id:number,type:"RANGER"|"SCOUT",owner="Guard")=>({tick,owner,id,name:type,paid:true,price:type==="RANGER"?100:200,hp:type==="RANGER"?100:200});
const vehicleWire=[3,0,1,0,0,0,7,1,0],infantryWire=[2,0,1,0,0,0,3,1,0];
function sameBytes(a:unknown,b:unknown){
    const x=JSON.stringify(a),y=JSON.stringify(b);
    expect(x.length).toBe(y.length);
    expect(new Bun.CryptoHasher("sha256").update(x).digest("hex")).toBe(new Bun.CryptoHasher("sha256").update(y).digest("hex"));
    expect(x===y).toBe(true);
}
function noGoal(r:ReturnType<typeof runMixedDemand>){expect(r.rows.every(x=>!x.flags[0]&&!x.ended)).toBe(true);}
test("actual authored mixed demand buys one each on same-pass independent factories, reserves first, then true pair objective",()=>{
    const x=startMixedDemand();
    try{
        const rows=[x.read()];x.b.select("primary");let footTask:any,tankTask:any;
        while(x.g.currentTick<360&&!x.read().ended){
            x.b.step();const r=x.read();rows.push(r);
            if(r.tick===64)footTask=x.g.world.getObjectById(8).unitOrderTrait.getCurrentTask();
            if(r.tick===65)tankTask=x.g.world.getObjectById(9).unitOrderTrait.getCurrentTask();
            if(r.tick>=65&&r.tick<84)expect(x.g.world.getObjectById(8).unitOrderTrait.getCurrentTask()===footTask).toBe(true);
            if(r.tick>=66&&r.tick<122)expect(x.g.world.getObjectById(9).unitOrderTrait.getCurrentTask()===tankTask).toBe(true);
            if(r.tick===84)expect(footTask.status).toBe(TaskStatus.Finished);
            if(r.tick===122)expect(tankTask.status).toBe(TaskStatus.Finished);
        }
        expect(rows[1]).toMatchObject({bank:300,production:[false,true],quotes:[{available:true,price:100},{available:true,price:200}],factories:[{id:2,owner:"Guard",rally:[25,22]},{id:4,owner:"Guard",rally:[29,26]}]});
        expect(pending(rows[1])).toMatchObject({mode:"mixed-two",owner:1,house:"Guard",phase:"waiting",slots:[{type:"SCOUT"},{type:"RANGER"}]});
        expect(rows[9]).toMatchObject({bank:300,queue:{infantry:{status:QueueStatus.Active,items:[{quantity:1,creditsEach:100,creditsSpent:0}]},vehicles:{status:QueueStatus.Active,items:[{quantity:1,creditsEach:200,creditsSpent:0}]}}});
        expect(pending(rows[9])?.slots).toMatchObject([{phase:"paid",queueType:3,factory:4,price:200,internal:[28,26],node:[29,26],addWire:vehicleWire},{phase:"paid",queueType:2,factory:2,price:100,rally:[25,22],addWire:infantryWire}]);
        expect(x.births).toEqual([birth(63,8,"RANGER"),birth(64,9,"SCOUT")]);
        expect(rows[64]).toMatchObject({bank:0,factories:[{holder:8,status:1}, {holder:null,status:0}],queue:{vehicles:{status:QueueStatus.Ready,items:[{creditsSpent:200,progress:1}]}}});
        expect(rows[65]).toMatchObject({factories:[{holder:8,delivery:{point:[25,22],node:null}},{holder:9,delivery:{point:[28,26],node:[29,26]}}],members:[
            {id:8,hp:100,purchase:100,tasks:[{kind:"ExitFactoryTask",paidActor:true,paidPrice:100,paidVehicle:false,target:[25,22]}]},
            {id:9,hp:200,purchase:200,tasks:[{kind:"ExitFactoryTask",paidActor:false,paidVehicle:false,target:[28,26],node:[29,26]}]}]});
        expect(rows[78].factories[0]).toMatchObject({holder:null,status:0});
        expect(rows[84]).toMatchObject({recruited:[8],members:[{id:8,tile:[25,22],idle:true,assigned:"DEMANDTEAM",moveResult:0},{id:9,tile:[28,26],idle:false}]});
        expect(phases(rows[84])).toEqual(["exit","recruited"]);
        expect(pending(rows[86])?.slots[0].outerLegObserved).toBe(true);
        expect(rows[94].factories[1]).toMatchObject({holder:null,status:0});
        expect(rows.slice(84,122).every(r=>r.recruited.join(",")==="8"&&!r.team.scripts&&r.members[0].id===8&&r.members[0].tile?.join(",")==="25,22"&&r.members[0].idle&&r.members[0].assigned==="DEMANDTEAM")).toBe(true);
        expect(rows[122]).toMatchObject({recruited:[8,9],team:{scripts:[{team:"DEMANDTEAM",members:[8,9]}]},members:[{id:8,tile:[25,22],tasks:[{kind:"MoveTask"}]},{id:9,tile:[29,26],tasks:[{kind:"MoveTask"}]}]});
        expect(pending(rows[122])?.phase).toBe("script");
        expect(rows.slice(0,198).every(r=>!r.flags[0]&&!r.ended)).toBe(true);
        expect(rows.at(-1)).toMatchObject({tick:198,bank:0,human:10,ended:true,result:{victory:true,scripted:true},team:{version:1,teams:[]},members:[{id:8,tile:[24,24],hp:100,purchase:100,idle:true},{id:9,tile:[25,24],hp:200,purchase:200,idle:true}],bots:0});
        expect(pending(rows.at(-1)!)).toBeUndefined();
        expect(rows.every((r,i)=>r.queue.infantry.size<=1&&r.queue.vehicles.size<=1&&r.members.length<=2&&!r.production[0]&&!r.bots&&(i===0||r.bank<=rows[i-1].bank))).toBe(true);
        expect(x.b.replay.actionRecords.map(a=>[a.tick,a.playerId,a.actionType,[...a.data]])).toEqual([[0,0,16,[5,0,0,0]]]);
        console.log("MIXED_PAID_MAIN",JSON.stringify([rows[9],rows[65],rows[84],rows[122],rows.at(-1)]));
    }finally{x.b.dispose();}
},60000);
test("reverse mixed authored entry order and canonical default/wildcard preserve native category-order rows exactly",()=>{
    const one=runMixedDemand();const project=(r:ReturnType<typeof runMixedDemand>)=>[r.rows,r.births,r.records,r.final];
    for(const v of [{reverse:true},{teamGroup:null,taskForceGroup:null},{taskForceGroup:"-2"}] as MixedDemandVariant[]){
        sameBytes(project(one),project(runMixedDemand(v)));Bun.gc(true);
    }
},90000);
test("existing true human paid dual production then normal recorded CreateTeam remains unchanged",()=>{
    const r=runMixedDemand({mode:"human"});
    expect(r.births).toEqual([birth(55,8,"RANGER","Commander"),birth(56,9,"SCOUT","Commander")]);
    expect(r.rows[2]).toMatchObject({bank:296,queue:{infantry:{status:1},vehicles:{status:1}}});
    expect(r.rows[114]).toMatchObject({members:[{id:8,idle:true},{id:9,idle:true}]});
    expect(r.final).toMatchObject({tick:192,bank:0,result:{victory:true},ended:true,members:[{tile:[24,24],hp:100},{tile:[25,24],hp:200}]});
    expect(r.records).toEqual([[0,0,16,[5,0,0,0]],[1,0,10,vehicleWire],[1,0,10,infantryWire],[114,0,16,[6,0,0,0]]]);
    expect(r.rows.every(x=>!x.team.pendingPaidAiDemand)).toBe(true);
},60000);
for(const [mode,tick] of [["free",188],["preexisting",94]] as const)
test("existing authentic "+mode+" mixed formation remains free",()=>{
    const r=runMixedDemand({mode});expect(r.final).toMatchObject({bank:300,tick,ended:true,result:{victory:true}});expect(r.births).toEqual([]);
    expect(r.rows.every(x=>!x.team.pendingPaidAiDemand&&x.bank===300&&!x.queue.infantry.items.length&&!x.queue.vehicles.items.length)).toBe(true);
},60000);
for(const v of [{mode:"only-infantry"},{mode:"only-vehicle"},{badTask:"third"},{badTask:"two-foot"},{badTask:"two-vehicle"},{badTask:"sparse"},{teamGroup:"5"},{taskForceGroup:"5"},{teamGroup:""},{taskForceGroup:"-01"},{eco:"foreign"},{eco:"none"},{iq:"5"},{iqHarvester:"0"},{profile:"ra2"},{profile:"mod"},{profile:"mo"},{profile:"phobos"},{profile:"npatch"},{profile:"legacy"}] as MixedDemandVariant[])
test("unverified mixed member count, existing partial team, priority or profile held "+JSON.stringify(v),()=>{
    const x=startMixedDemand(v);try{
        if(v.iq!==undefined)expect(x.g.getPlayerByHouseName("Guard").mapHouse.iq).toBe(Number(v.iq));
    }finally{x.b.dispose();}
    const r=runMixedDemand(v,160);noGoal(r);expect(r.births).toEqual([]);
    expect(r.rows.every(x=>!x.team.pendingPaidAiDemand&&x.bank===r.rows[0].bank&&!x.queue.infantry.items.length&&!x.queue.vehicles.items.length)).toBe(true);
},60000);
for(const v of [{mode:"no-start"},{credits:"0"},{credits:"1"},{credits:"2"},{missing:"infantry"},{missing:"vehicle"},{wrongFactory:"infantry"},{wrongFactory:"vehicle"},{blocked:"infantry"},{blocked:"vehicle"},{scenario:"discounted"},{scenario:"country-discount"},{footDiscount:true},{footCountryDiscount:true}] as MixedDemandVariant[])
test("requires both genuine independent full quote/factory gates and affordable aggregate "+JSON.stringify(v),()=>{
    const r=runMixedDemand(v,160);noGoal(r);expect(r.births).toEqual([]);
    expect(r.rows.slice(1).every(x=>pending(x)?.phase==="waiting"&&phases(x)?.join(",")==="waiting,waiting"&&x.bank===r.rows[0].bank&&!x.queue.infantry.items.length&&!x.queue.vehicles.items.length)).toBe(true);
},60000);
test("actual higher aggregate budget and delayed owning production gate",()=>{
    const extra=runMixedDemand({credits:"4"});
    expect(extra.final).toMatchObject({bank:100,ended:true,result:{victory:true}});expect(extra.births).toEqual([birth(63,8,"RANGER"),birth(64,9,"SCOUT")]);
    const delayed=runMixedDemand({scenario:"delayed-start"});
    expect(delayed.rows.slice(1,41).every(x=>pending(x)?.phase==="waiting"&&!x.production[1]&&!x.queue.infantry.items.length&&!x.queue.vehicles.items.length)).toBe(true);
    expect(phases(delayed.rows[49])).toEqual(["paid","paid"]);expect(delayed.births).toEqual([birth(103,8,"RANGER"),birth(104,9,"SCOUT")]);expect(delayed.final).toMatchObject({tick:238,bank:0,ended:true});
},60000);
test("actual ordinary serial Add rejects zero-limit infantry sibling after vehicle latch; never rolls back prior true ticket",()=>{
    const r=runMixedDemand({failedAdd:"infantry"});noGoal(r);
    expect(r.rows[1].quotes.every(q=>q.available)).toBe(true);
    expect(r.rows[9]).toMatchObject({bank:300,queue:{infantry:{status:QueueStatus.Idle,items:[]},vehicles:{status:QueueStatus.Active,items:[{quantity:1,creditsEach:200,creditsSpent:0}]}}});
    expect(pending(r.rows[9])).toMatchObject({phase:"active",detached:true,slots:[{phase:"paid",addWire:vehicleWire},{phase:"drained",addWire:infantryWire}]});
    expect(r.births).toEqual([birth(64,8,"SCOUT")]);expect(r.rows.slice(9,122).every(x=>pending(x)?.detached&&!x.team.scripts)).toBe(true);
    expect(r.rows.slice(122).every(x=>!x.team.pendingPaidAiDemand&&x.bank===100&&x.members.length===1)).toBe(true);
    const first=runMixedDemand({failedAdd:"vehicle"});noGoal(first);expect(first.births).toEqual([]);expect(first.rows.slice(9).every(x=>!x.team.pendingPaidAiDemand&&x.bank===300&&!x.queue.infantry.items.length&&!x.queue.vehicles.items.length)).toBe(true);
},60000);
test("genuine other house start/CreateTeam does not steal mixed latches",()=>{
    const r=runMixedDemand({scenario:"other-house"});
    expect(r.rows[25].support).toMatchObject({bank:200,production:false,infantry:{items:[]}});
    expect(r.rows[26].support).toMatchObject({bank:200,production:true,infantry:{items:[]}});
    expect(r.rows.every(x=>x.support?.bank===200&&!x.support.infantry.items.length)).toBe(true);
    expect(r.births).toEqual([birth(63,9,"RANGER"),birth(64,10,"SCOUT")]);
    expect(r.final).toMatchObject({tick:198,bank:0,ended:true,result:{victory:true}});
},60000);
test("real spy theft drains shared money after both latches, ordinary partial tickets remain held",()=>{
    const r=runMixedDemand({spyTheft:true},500);noGoal(r);expect(r.births).toEqual([]);
    expect(r.infiltrations).toEqual([{tick:30,target:"VAULT",owner:"Guard",banks:[102,93]}]);
    expect(r.rows[30]).toMatchObject({bank:185,human:10});
    expect(r.rows[31]).toMatchObject({bank:87,human:102});
    expect(r.rows[52]).toMatchObject({bank:0,human:102,queue:{infantry:{items:[{creditsSpent:70,creditsEach:100}]},vehicles:{items:[{creditsSpent:138,creditsEach:200}]}}});
    expect(r.rows.slice(52).every(x=>x.bank===0&&x.human===102&&x.queue.infantry.items[0].creditsSpent===70&&x.queue.vehicles.items[0].creditsSpent===138&&
        pending(x)?.detached===false&&phases(x)?.join(",")==="paid,paid"&&!x.members.length)).toBe(true);
},60000);
test("actual DestroyTeam before mixed latch creates no payments",()=>{
    const r=runMixedDemand({scenario:"destroy-before"});noGoal(r);expect(r.births).toEqual([]);
    expect(pending(r.rows[1])?.phase).toBe("waiting");expect(r.rows.slice(2).every(x=>!x.team.pendingPaidAiDemand&&x.bank===300&&!x.queue.infantry.items.length&&!x.queue.vehicles.items.length)).toBe(true);
},60000);
for(const scenario of ["destroy-paid","competing"] as const)for(const at of [25,85])
test("actual mixed "+scenario+" at "+at+" detaches assignment, drains both true purchases/exits",()=>{
    const r=runMixedDemand({scenario,actionAt:at});noGoal(r);
    expect(r.births).toEqual([birth(63,8,"RANGER"),birth(64,9,"SCOUT")]);
    expect(r.rows[at+1].recruited).toEqual([]);expect(pending(r.rows[at+1])?.detached).toBe(true);
    expect(r.rows.slice(at+1,122).every(x=>pending(x)?.detached&&!x.team.scripts)).toBe(true);
    expect(r.rows.slice(122).every(x=>!x.team.pendingPaidAiDemand&&x.bank===0&&x.members.length===2&&!x.queue.infantry.items.length&&!x.queue.vehicles.items.length)).toBe(true);
},60000);
for(const [target,refund,otherSpent,bank,remaining] of [["infantry",38,4,100,"SCOUT"],["vehicle",77,2,200,"RANGER"]] as const)
test("actual mixed "+target+" factory capture only refunds its normal partial, sibling fully paid",()=>{
    const r=runMixedDemand({scenario:"factory-loss",target});noGoal(r);
    expect(r.rows[30].bank).toBe(185);expect(r.rows[30].queue[target==="infantry"?"infantry":"vehicles"].items[0].creditsSpent).toBe(refund);
    expect(r.rows[31].bank).toBe(185+refund-otherSpent);
    expect(r.rows[31].factories[target==="infantry"?0:1]).toMatchObject({owner:"Commander",live:true});
    expect(r.rows[31].queue[target==="infantry"?"infantry":"vehicles"].items).toEqual([]);
    expect(r.births).toEqual([birth(remaining==="SCOUT"?64:63,8,remaining)]);
    expect(r.final).toMatchObject({bank,ended:false,worldMembers:[{type:remaining,owner:"Guard"}]});expect(pending(r.final)).toBeUndefined();
},60000);
for(const target of ["infantry","vehicle"] as const)test("actual "+target+" factory destruction during payment preserves sibling ticket",()=>{
    const r=runMixedDemand({scenario:"factory-destroyed",target});noGoal(r);
    const i=target==="infantry"?0:1,key=target==="infantry"?"infantry":"vehicles",other=key==="infantry"?"vehicles":"infantry";
    const hit=r.rows.findIndex(x=>x.factories[i]?.live===false);expect(hit).toBe(21);
    const before=r.rows[hit-1],after=r.rows[hit];
    const refund=before.queue[key].items[0].creditsSpent,otherSpend=after.queue[other].items[0].creditsSpent-before.queue[other].items[0].creditsSpent;
    expect(refund).toBeGreaterThan(0);expect(after.bank).toBe(before.bank+refund-otherSpend);expect(after.queue[key].items).toEqual([]);
    expect(r.births).toHaveLength(1);expect(r.births[0].name).toBe(target==="infantry"?"SCOUT":"RANGER");
    expect(r.final.bank).toBe(target==="infantry"?100:200);expect(pending(r.final)).toBeUndefined();
},60000);
for(const [target,at] of [["infantry",70],["vehicle",80]] as const)
test("actual destroyed host during mixed exit drains its surviving real task and other actor",()=>{
    const r=runMixedDemand({scenario:"exit-factory-destroyed",target,actionAt:at});noGoal(r);
    const i=target==="infantry"?0:1;
    expect(r.births).toHaveLength(2);expect(r.rows[at+1].factories[i]?.live).toBe(false);
    expect(pending(r.rows[at+1])?.detached).toBe(true);
    expect(r.rows.slice(at+1,122).every(x=>pending(x)?.detached&&!x.team.scripts)).toBe(true);
    expect(r.final).toMatchObject({bank:0,members:[{idle:true},{idle:true}]});expect(pending(r.final)).toBeUndefined();
},60000);
for(const [target,at,scenario] of [
    ["infantry",65,"exit-actor-killed"],["vehicle",70,"exit-actor-killed"],["infantry",65,"exit-actor-transferred"],["vehicle",70,"exit-actor-transferred"],
    ["infantry",85,"actor-killed"],["infantry",85,"actor-transferred"],["vehicle",100,"actor-killed"],["vehicle",100,"actor-transferred"],
    ["infantry",130,"actor-killed"],["vehicle",130,"actor-transferred"]
] as const)test("actual mixed "+target+" "+scenario+" at "+at+" cannot signal incomplete objective",()=>{
    const r=runMixedDemand({scenario,target,actionAt:at});noGoal(r);
    expect(r.births).toEqual([birth(63,8,"RANGER"),birth(64,9,"SCOUT")]);const id=target==="infantry"?8:9;
    expect(r.rows[at+1].worldMembers.some(x=>x.id===id&&x.owner==="Guard")).toBe(false);
    expect(r.final.worldMembers.some(x=>x.id===id&&x.owner==="Commander")).toBe(scenario.endsWith("transferred"));
    if(at===100&&target==="vehicle"&&scenario==="actor-killed")expect(pending(r.rows[at+1])).toBeUndefined();
    else if(at<122)expect(pending(r.rows[at+1])?.detached).toBe(true);
    else {expect(pending(r.rows[at])?.phase).toBe("script");expect(pending(r.rows[at+1])).toBeUndefined();}
    expect(r.final.bank).toBe(0);expect(pending(r.final)).toBeUndefined();expect(r.final.team.scripts).toBeUndefined();
},60000);
test("genuine legal paid late infantry blocker causes real marked exit failure; independent vehicle drains, normal unmarked retry held",()=>{
    const r=runMixedDemand({lateBlock:"infantry"},500);noGoal(r);
    expect(r.births).toEqual([birth(63,9,"RANGER"),birth(64,11,"SCOUT")]);expect(r.records.map(x=>x[2])).toEqual([16,10,5]);
    expect(r.rows[65]).toMatchObject({bank:0,human:920,placed:[[10,25,22]],factories:[{holder:9,delivery:{point:[25,22]}},{holder:11}],members:[{id:9,moveResult:3,tasks:[]},{id:11}]});
    expect(pending(r.rows[65])?.detached).toBe(true);expect(phases(r.rows[122])).toEqual(["drained","exit"]);
    expect(r.rows[156]).toMatchObject({factories:[{holder:9,delivery:{point:[26,21],retry:90}},{holder:null}],members:[{id:9,tasks:[{kind:"ExitFactoryTask",paidActor:false}]},{id:11,idle:true}]});
    expect(r.rows[161].factories[0]?.holder).toBeNull();
    expect(r.rows.slice(65,213).every(x=>pending(x)?.detached&&!x.team.scripts)).toBe(true);
    expect(r.rows.slice(213).every(x=>!x.team.pendingPaidAiDemand&&x.bank===0&&x.human===920&&x.members.length===2&&x.members.every(m=>m.idle))).toBe(true);
},60000);
test("genuine paid late vehicle rally blocker detaches same live task at alternate target, no recruitment or replacement",()=>{
    const r=runMixedDemand({lateBlock:"vehicle"},500);noGoal(r);
    expect(r.births).toEqual([birth(63,9,"RANGER"),birth(64,10,"SCOUT")]);expect(r.records.map(x=>x[2])).toEqual([16,10,5]);
    expect(r.rows[66]).toMatchObject({human:920,placed:[[11,29,26]]});
    expect(r.rows[84]).toMatchObject({recruited:[9],members:[{id:9,idle:true,tile:[25,22]},{id:10,idle:false}]});
    expect(r.rows[149].members[1].tasks[0].target).toEqual([30,27]);expect(pending(r.rows[149])?.detached).toBe(true);
    expect(r.rows.slice(150).every(x=>!x.team.pendingPaidAiDemand&&x.bank===0&&x.human===920&&x.members.length===2)).toBe(true);
},60000);
function history(x:ReturnType<typeof startMixedDemand>){
    const r=new Replay();Object.assign(r,{gameOpts:x.b.replay.gameOpts,name:x.b.replay.name,actionRecords:[...x.b.replay.actionRecords],eventRecords:[...x.b.replay.eventRecords],hashCheckpoints:[...x.b.replay.hashCheckpoints]});r.finish(x.g.currentTick);
    const copy=new Replay();copy.unserialize(r.serialize());return copy;
}
for(const v of [{},{reverse:true},{failedAdd:"infantry"},{credits:"2"},{scenario:"competing",actionAt:85},{scenario:"factory-loss",target:"vehicle"},{scenario:"exit-actor-transferred",target:"vehicle",actionAt:70},{scenario:"actor-killed",target:"infantry",actionAt:85},{lateBlock:"infantry"},{lateBlock:"vehicle"},{spyTheft:true},{mode:"free"},{mode:"preexisting"}] as MixedDemandVariant[])
test("actual mixed replay independently reproduces full canonical world/RNG/queue/two-slot rows "+JSON.stringify(v),()=>{
    const live=startMixedDemand(v);let viewer:ReturnType<typeof startMixedDemand>|undefined,turns:ReplayTurnManager|undefined;
    try{
        const rows=[live.read()];live.b.select("primary");while(live.g.currentTick<260&&!live.read().ended){live.actionsAtTick();live.b.step();rows.push(live.read());}
        const rec=history(live);expect(rec.actionRecords.every(a=>a.playerId===0)).toBe(true);
        viewer=startMixedDemand(v,undefined,true);const f=new ActionFactory();new ActionFactoryReg().register(f,viewer.g,undefined);turns=new ReplayTurnManager(viewer.g,rec,f);turns.init();
        expect(JSON.stringify(viewer.read())===JSON.stringify(rows[0])).toBe(true);
        for(let i=1;i<rows.length;i++){turns.doGameTurn(0);expect(JSON.stringify(viewer.read())===JSON.stringify(rows[i])).toBe(true);}
        turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);expect(viewer.births).toEqual(live.births);expect(viewer.infiltrations).toEqual(live.infiltrations);
    }finally{turns?.dispose();viewer?.b.dispose();live.b.dispose();Bun.gc(true);}
},90000);
test("actual active/detached mixed latches/first recruited/script and forged slot snapshot refuse before mutation",()=>{
    for(const [v,t] of [...[1,20,64,65,85,100,130].map(t=>[{},t] as [MixedDemandVariant,number]),[{failedAdd:"infantry"},20],[{lateBlock:"infantry"},150],[{spyTheft:true},220]] as [MixedDemandVariant,number][]){
        const live=startMixedDemand(v);let cold:ReturnType<typeof startMixedDemand>|undefined;
        try{
            const prior=captureWorldState(live.g),forged=structuredClone(prior) as any;forged.teamState.pendingPaidAiDemand={version:1,mode:"mixed-two",slots:[{actor:8},{actor:9}]};
            const initial=live.g.getHash();expect(()=>restoreWorldState(live.g,forged,{strict:true})).toThrow(/active stock campaign paid AI team demand/i);expect(live.g.getHash()).toBe(initial);
            live.b.select("primary");while(live.g.currentTick<t){live.actionsAtTick();live.b.step();}expect(pending(live.read())).toBeDefined();
            const hash=live.g.getHash();expect(()=>captureWorldState(live.g)).toThrow(/active stock campaign paid AI team demand/i);expect(()=>restoreWorldState(live.g,prior,{strict:true})).toThrow(/active stock campaign paid AI team demand/i);expect(live.g.getHash()).toBe(hash);
            const stripped=history(live);expect(()=>{cold=startMixedDemand(v,stripped);cold.b.step(t);}).toThrow(/active stock campaign paid AI team demand/i);
        }finally{cold?.b.dispose();live.b.dispose();Bun.gc(true);}
    }
},90000);
test("settled actual mixed paid formation exact cold snapshot then genuine victory without duplicate fee/birth",()=>{
    const v:MixedDemandVariant={scenario:"settled",actionAt:230},live=startMixedDemand(v);let cold:ReturnType<typeof startMixedDemand>|undefined;
    try{
        live.b.select("primary");live.b.step(230);expect(live.read()).toMatchObject({tick:230,bank:0,flags:[true,true,true],ended:false,members:[{id:8,idle:true,hp:100,purchase:100},{id:9,idle:true,hp:200,purchase:200}]});
        expect(pending(live.read())).toBeUndefined();const rec=new Replay();rec.unserialize(live.b.checkpoint(true));cold=startMixedDemand(v,rec);cold.b.step(230);
        sameBytes(cold.read(),live.read());sameBytes(captureWorldState(cold.g),captureWorldState(live.g));sameBytes(captureExtensionState(cold.g),captureExtensionState(live.g));expect(cold.births).toEqual(live.births);
        live.b.select("alternate");cold.b.select("alternate");live.b.step();cold.b.step();sameBytes(cold.read(),live.read());expect(live.read()).toMatchObject({tick:231,bank:0,ended:true,result:{victory:true}});
    }finally{cold?.b.dispose();live.b.dispose();}
},60000);
