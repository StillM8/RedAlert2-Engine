import {expect,test} from "bun:test";
import {runPaidDemand,startPaidDemand,type PaidVariant} from "@/test/helpers/YrStockCampaignPaidDemandScenario";
import {runVehicleDemand} from "@/test/helpers/YrStockCampaignPaidVehicleDemandScenario";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {QueueStatus} from "@/game/player/production/ProductionQueue";
import {TaskStatus} from "@/game/gameobject/task/system/TaskStatus";
type Row=ReturnType<ReturnType<typeof startPaidDemand>["read"]>;
const variant=(v:PaidVariant={}):PaidVariant=>({teamCount:2,teamGroup:"-1",taskForceGroup:"-1",...v});
const pending=(r:Row)=>r.team.pendingPaidAiDemand;
const obs=(r:Row)=>r.pairObservation!;
const birth=(tick:number,id:number)=>({tick,owner:"Guard",id,name:"RANGER",paid:true,price:100,hp:100});
const wire=[2,0,1,0,0,0,3,1,0];
function sameBytes(a:unknown,b:unknown){
 const x=JSON.stringify(a),y=JSON.stringify(b);
 expect(x.length).toBe(y.length);
 expect(new Bun.CryptoHasher("sha256").update(x).digest("hex")).toBe(new Bun.CryptoHasher("sha256").update(y).digest("hex"));
 expect(x===y).toBe(true);
}
function noGoal(r:ReturnType<typeof runPaidDemand>){
 expect(r.rows.every(x=>!x.flags[0]&&!x.ended)).toBe(true);
}
test("two native missing infantry, one real paid latch each, first remains recruited, both finish actual exit and objective",()=>{
 const live=startPaidDemand(variant());
 try{
  const rows=[live.read()];live.b.select("primary");
  let firstTask:any,secondTask:any;
  while(live.g.currentTick<320&&!live.read().ended){
   live.b.step();const row=live.read();rows.push(row);
   if(row.tick===64)firstTask=live.g.world.getObjectById(7).unitOrderTrait.getCurrentTask();
   if(row.tick===144)secondTask=live.g.world.getObjectById(8).unitOrderTrait.getCurrentTask();
   if(row.tick===84)expect(firstTask.status).toBe(TaskStatus.Finished);
   if(row.tick>=145&&row.tick<190)expect(live.g.world.getObjectById(8).unitOrderTrait.getCurrentTask()===secondTask).toBe(true);
   if(row.tick===190)expect(secondTask.status).toBe(TaskStatus.Finished);
  }
  expect(live.births).toEqual([birth(63,7),birth(143,8)]);
  expect(rows[9]).toMatchObject({bank:200,queue:{status:QueueStatus.Active,items:[{quantity:1,creditsEach:100,creditsSpent:0}]}});
  expect(pending(rows[9])?.addWire).toEqual(wire);
  expect(rows[63]).toMatchObject({bank:100,queue:{status:QueueStatus.Ready,items:[{quantity:1,creditsSpent:100,progress:1}]}});
  expect(rows[64]).toMatchObject({factory:{member:7,status:1},people:[{id:7,purchase:100,health:100,tile:[25,21]}]});
  expect(obs(rows[64]).delivery).toEqual({point:[25,22],node:null,retry:90});
  expect(rows[78].factory).toMatchObject({member:null,status:0});
  expect(rows[84]).toMatchObject({bank:100,queue:{status:QueueStatus.Idle,items:[]},people:[{id:7,tile:[25,22],idle:true}],pairObservation:{members:[7],actorDetails:[{id:7,association:"DEMANDTEAM",moveResult:0,task:[]}]}});
  expect(pending(rows[84])).toMatchObject({phase:"waiting",actor:null,readyPaid:false,addWire:null,pair:{required:2,first:7,factory:2,rally:[25,22],secondExit:null,secondNode:null}});
  expect(rows[89]).toMatchObject({bank:100,queue:{status:QueueStatus.Active,items:[{quantity:1,creditsEach:100,creditsSpent:0}]}});
  expect(pending(rows[89])?.addWire).toEqual(wire);
  expect(rows[143]).toMatchObject({bank:0,queue:{status:QueueStatus.Ready,items:[{quantity:1,creditsSpent:100,progress:1}]}});
  expect(rows[144]).toMatchObject({factory:{member:8,status:1},pairObservation:{members:[7],delivery:{point:[26,23],node:[26,23],retry:90},actorDetails:[{id:7,association:"DEMANDTEAM",moveResult:0,task:[]},{id:8,association:"DEMANDTEAM",task:[{kind:"ExitFactoryTask",status:0,point:[26,23],node:[26,23],marked:true,price:100,cancellable:false}]}]}});
  expect(pending(rows[144])?.pair).toEqual({required:2,first:7,factory:2,rally:[25,22],secondExit:[26,23],secondNode:[26,23]});
  expect(rows[152].factory).toMatchObject({member:null,status:0});
  expect(rows.slice(84,190).every(r=>r.people[0]?.id===7&&r.people[0].health===100&&r.people[0].purchase===100&&r.people[0].tile.join(",")==="25,22"&&r.people[0].idle&&obs(r).actorDetails[0].association==="DEMANDTEAM"&&obs(r).members.join(",")==="7"&&!r.team.scripts)).toBe(true);
  expect(rows[190]).toMatchObject({team:{scripts:[{team:"DEMANDTEAM",members:[7,8]}]},people:[{id:7,tile:[25,22]},{id:8,tile:[26,23]}],pairObservation:{members:[7,8]}});
  expect(rows.slice(0,232).every(r=>!r.ended&&!r.flags[0])).toBe(true);
  expect(rows.at(-1)).toMatchObject({tick:232,bank:0,human:10,ended:true,result:{victory:true,scripted:true},people:[{id:7,tile:[24,24],health:100,purchase:100},{id:8,tile:[24,24],health:100,purchase:100}],team:{version:1,teams:[]},bots:0});
  expect(pending(rows.at(-1)!)).toBeUndefined();
  expect(rows.every((r,i)=>r.queue.size<=1&&r.people.length<=2&&!r.production[0]&&!r.bots&&(i===0||r.bank<=rows[i-1].bank))).toBe(true);
  expect(live.b.replay.actionRecords.map(a=>[a.tick,a.playerId,a.actionType,[...a.data]])).toEqual([[0,0,16,[4,0,0,0]]]);
  console.log("PAID_PAIR",JSON.stringify([rows[84],rows[89],rows[144],rows[190],rows.at(-1)]));
 }finally{live.b.dispose();}
},60000);
test("ordinary pair wildcard and omitted defaults reproduce the exact explicit group runtime",()=>{
 const a=runPaidDemand(variant());const project=(r:ReturnType<typeof runPaidDemand>)=>[r.initial,r.rows,r.births,r.records,r.final];
 for(const v of [{teamGroup:null,taskForceGroup:null},{taskForceGroup:"-2"}]){const b=runPaidDemand(variant(v));sameBytes(project(a),project(b));Bun.gc(true);}
},90000);
for(const [v,tick] of [[{mode:"free"},131],[{mode:"preexisting",preplacedPair:true},107]] as [PaidVariant,number][])
test("existing actual free/preplaced two infantry formation stays free: "+JSON.stringify(v),()=>{
 const r=runPaidDemand(variant(v));
 expect(r.births).toEqual([]);expect(r.final).toMatchObject({tick,bank:200,ended:true,people:[{tile:[24,24],health:100},{tile:[24,24],health:100}]});
 expect(r.rows.every(x=>!pending(x)&&x.bank===200&&!x.queue.items.length)).toBe(true);
},60000);
for(const v of [{mode:"preexisting"},{teamCount:3},{extraTaskMember:true},{teamGroup:"5"},{taskForceGroup:"5"},{teamGroup:""},{taskForceGroup:"-01"},{profile:"ra2"},{profile:"mod"},{profile:"mo"},{profile:"phobos"},{profile:"npatch"},{profile:"legacy"},{scenario:"human"},{scenario:"unsupported"}] as PaidVariant[])
test("unverified count/shape/owner/preexisting or other profile held: "+JSON.stringify(v),()=>{
 const r=runPaidDemand(variant(v),160);noGoal(r);expect(r.births).toEqual([]);expect(r.rows.every(x=>!pending(x)&&x.bank===r.initial.bank&&!x.queue.items.length)).toBe(true);
},60000);
for(const [v,birthCount,bank,first] of [[{mode:"no-start"},0,200,null],[{credits:"0"},0,0,null],[{credits:"1"},1,0,7],[{scenario:"no-factory"},0,200,null],[{scenario:"discounted"},0,200,null],[{scenario:"country-discount"},0,200,null]] as [PaidVariant,number,number,number|null][])
test("normal pair waits on owning gate or genuine full next-unit price: "+JSON.stringify(v),()=>{
 const r=runPaidDemand(variant(v));noGoal(r);
 expect(r.births).toHaveLength(birthCount);expect(r.final.bank).toBe(bank);
 expect(pending(r.final)).toMatchObject({phase:"waiting",detached:false,pair:{first}});
 expect(r.final.queue.items).toEqual([]);
 if(first!==null)expect(obs(r.final)).toMatchObject({members:[first],actorDetails:[{id:first,association:"DEMANDTEAM",task:[]}]});
},60000);
test("two vehicle count remains excluded, no broad TaskForce quantity admission",()=>{
 const r=runVehicleDemand({foundation:"3x2",teamCount:2});
 expect(r.births).toEqual([]);expect(r.rows.every(x=>!pending(x as unknown as Row)&&!x.queue.items.length&&x.bank===200&&!x.ended&&!x.flags[0])).toBe(true);
},60000);
for(const scenario of ["destroy-paid","competing"] as const)test("second paid ticket survives actual "+scenario+" without team reassignment/refund",()=>{
 const r=runPaidDemand(variant({scenario,actionAt:100}));noGoal(r);
 expect(r.births).toEqual([birth(63,7),birth(143,8)]);expect(r.rows[101]).toMatchObject({bank:78,queue:{items:[{creditsSpent:22}]}});
 expect(pending(r.rows[101])).toMatchObject({phase:"paid",detached:true,pair:{first:7}});
 expect(r.rows.slice(101,190).every(x=>pending(x)?.detached&&!x.team.scripts)).toBe(true);
 expect(r.rows.slice(190).every(x=>!pending(x)&&x.bank===0&&x.people.length===2)).toBe(true);
},60000);
test("actual DestroyTeam after first recruitment but before second latch leaves only one paid member",()=>{
 const r=runPaidDemand(variant({scenario:"destroy-paid",actionAt:85}));noGoal(r);
 expect(r.births).toEqual([birth(63,7)]);expect(obs(r.rows[85]).members).toEqual([7]);
 expect(r.rows.slice(86).every(x=>!pending(x)&&x.bank===100&&x.people.length===1&&!x.queue.items.length)).toBe(true);
},60000);
for(const scenario of ["actor-killed","actor-transferred"] as const)for(const at of [85,100,200])
test("actual first member "+scenario+" at "+at+" cannot run incomplete pair goal",()=>{
 const r=runPaidDemand(variant({scenario,actionAt:at}));noGoal(r);
 expect(r.births).toHaveLength(at===85?1:2);expect(r.final.bank).toBe(at===85?100:0);
 expect(r.final.worldRangers.some(x=>x.id===7&&x.owner==="Commander")).toBe(scenario==="actor-transferred");
 expect(r.rows[at+1].worldRangers.some(x=>x.id===7&&x.owner==="Guard")).toBe(false);
 if(at===100){expect(pending(r.rows[101])).toMatchObject({phase:"paid",detached:true});expect(r.rows.slice(101,164).every(x=>pending(x)?.detached)).toBe(true);}
 else expect(pending(r.rows[at+1])).toBeUndefined();
 expect(pending(r.final)).toBeUndefined();expect(r.final.team.scripts).toBeUndefined();
},60000);
for(const [scenario,clear] of [["exit-actor-killed",153],["exit-actor-transferred",190]] as const)
test("actual second exit "+scenario+" retains hold until actual exit/factory release",()=>{
 const r=runPaidDemand(variant({scenario,actionAt:150,actorOrdinal:1}));noGoal(r);
 expect(r.births).toEqual([birth(63,7),birth(143,8)]);
 expect(pending(r.rows[151])).toMatchObject({phase:"exit",detached:true});expect(r.rows[151].factory?.member).toBe(8);
 expect(r.rows.slice(151,clear).every(x=>pending(x)?.detached&&!x.team.scripts)).toBe(true);
 expect(r.rows.slice(clear).every(x=>!pending(x)&&x.bank===0&&!x.queue.items.length)).toBe(true);
 expect(r.final.worldRangers.some(x=>x.id===8&&x.owner==="Commander")).toBe(scenario==="exit-actor-transferred");
},60000);
test("actual second scripted actor transfer cancels whole pair objective",()=>{
 const r=runPaidDemand(variant({scenario:"actor-transferred",actionAt:200,actorOrdinal:1}));noGoal(r);
 expect(r.births).toHaveLength(2);expect(pending(r.rows[200])?.phase).toBe("script");
 expect(r.rows[201].team.scripts).toBeUndefined();expect(pending(r.rows[201])).toBeUndefined();
 expect(r.final.worldRangers).toEqual([{id:7,owner:"Guard",health:100},{id:8,owner:"Commander",health:100}]);
},60000);
for(const [scenario,at,spent,owner,alive] of [["factory-loss",121,57,"Commander",true],["factory-destroyed",101,20,"Guard",false]] as const)
test("actual factory loss during second ticket preserves original charge and exact ordinary partial refund "+scenario,()=>{
 const r=runPaidDemand(variant({scenario,actionAt:100}));noGoal(r);
 expect(r.births).toEqual([birth(63,7)]);
 expect(r.rows[at-1]).toMatchObject({bank:100-spent,queue:{items:[{creditsSpent:spent}]}});
 expect(r.rows[at]).toMatchObject({bank:100,queue:{status:QueueStatus.Idle,items:[]},factory:{owner,live:alive}});
 expect(r.rows.slice(at).every(x=>!pending(x)&&x.bank===100&&x.people.length===1)).toBe(true);
},60000);
test("destroyed host stale pointer cannot keep detached actual paid second exit forever",()=>{
 const r=runPaidDemand(variant({scenario:"exit-factory-destroyed",actionAt:150}));noGoal(r);
 expect(r.births).toHaveLength(2);expect(r.rows[151].factory).toMatchObject({live:false,member:8});
 expect(r.rows.slice(151,190).every(x=>pending(x)?.detached)).toBe(true);
 expect(r.rows[190]).toMatchObject({bank:0,people:[{idle:true},{idle:true}]});expect(pending(r.rows[190])).toBeUndefined();
},60000);
test("actual distant second factory placement is held; ordinary actor settles without invented team",()=>{
 const r=runPaidDemand(variant({pairBlocker:"distant"}),320);noGoal(r);
 expect(r.births).toEqual([birth(63,13),birth(143,14)]);expect(obs(r.rows[144]).delivery).toEqual({point:[27,24],node:[27,24],retry:90});
 expect(pending(r.rows[144])).toMatchObject({phase:"exit",detached:true,pair:{first:13,secondExit:null,secondNode:null}});
 expect(r.rows.slice(144,254).every(x=>pending(x)?.detached)).toBe(true);
 expect(r.final).toMatchObject({bank:0,people:[{id:13,tile:[25,22],idle:true},{id:14,tile:[27,24],idle:true}]});expect(pending(r.final)).toBeUndefined();
},60000);
test("genuine legal paid late building blocks second marked exit; only normal unmarked retry works and no fake victory",()=>{
 const r=runPaidDemand(variant({pairBlocker:"late"}),500);noGoal(r);
 expect(r.births).toEqual([birth(63,8),birth(143,9)]);expect(r.records.map(x=>x[2])).toEqual([16,10,5]);
 expect(obs(r.rows[144]).delivery).toEqual({point:[26,23],node:[26,23],retry:90});
 expect(r.rows[145]).toMatchObject({human:920,bank:0,factory:{member:9,status:1},pairObservation:{placed:[[10,26,22]],actorDetails:[{id:8},{id:9,moveResult:3,task:[]}]}});
 expect(pending(r.rows[145])).toMatchObject({phase:"exit",detached:true});
 expect(obs(r.rows[235]).delivery?.retry).toBe(0);
 expect(obs(r.rows[236])).toMatchObject({delivery:{point:[26,21],node:[25,23],retry:90},actorDetails:[{id:8},{id:9,task:[{kind:"ExitFactoryTask",marked:false,price:null}]}]});
 expect(r.rows[241].factory).toMatchObject({member:null,status:0});
 expect(r.rows.slice(145,306).every(x=>pending(x)?.detached&&!x.team.scripts)).toBe(true);
 expect(r.rows.slice(306).every(x=>!pending(x)&&x.bank===0&&x.human===920&&x.people.length===2)).toBe(true);
},60000);
function history(x:ReturnType<typeof startPaidDemand>){
 const r=new Replay();Object.assign(r,{gameOpts:x.b.replay.gameOpts,name:x.b.replay.name,actionRecords:[...x.b.replay.actionRecords],eventRecords:[...x.b.replay.eventRecords],hashCheckpoints:[...x.b.replay.hashCheckpoints]});r.finish(x.g.currentTick);const copy=new Replay();copy.unserialize(r.serialize());return copy;
}
for(const v of [{},{credits:"1"},{scenario:"competing",actionAt:100},{scenario:"actor-killed",actionAt:100},{scenario:"exit-actor-transferred",actionAt:150,actorOrdinal:1},{pairBlocker:"distant"},{pairBlocker:"late"},{mode:"free"},{mode:"preexisting",preplacedPair:true}] as PaidVariant[])
test("actual pair replay viewer independently reproduces every complete row "+JSON.stringify(v),()=>{
 const live=startPaidDemand(variant(v));let viewer:ReturnType<typeof startPaidDemand>|undefined,turns:ReplayTurnManager|undefined;
 try{
  const rows=[live.read()];live.b.select("primary");const limit=v.pairBlocker==="late"?320:260;
  while(live.g.currentTick<limit&&!live.read().ended){live.actionsAtTick();live.b.step();rows.push(live.read());}
  const rec=history(live);expect(rec.actionRecords.every(a=>a.playerId===0)).toBe(true);
  viewer=startPaidDemand(variant(v),undefined,true);const factory=new ActionFactory();new ActionFactoryReg().register(factory,viewer.g,undefined);turns=new ReplayTurnManager(viewer.g,rec,factory);turns.init();
  expect(JSON.stringify(viewer.read())===JSON.stringify(rows[0])).toBe(true);
  for(let i=1;i<rows.length;i++){turns.doGameTurn(0);expect(JSON.stringify(viewer.read())===JSON.stringify(rows[i])).toBe(true);}
  turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);expect(viewer.births).toEqual(live.births);
 }finally{turns?.dispose();viewer?.b.dispose();live.b.dispose();Bun.gc(true);}
},90000);
test("strict active/detached true two-member states and forged offer refuse before mutation",()=>{
 for(const [v,t] of [...[1,20,65,85,100,145,160,195].map(t=>[{},t] as [PaidVariant,number]),[{scenario:"competing",actionAt:100},120],[{pairBlocker:"late"},150]] as [PaidVariant,number][]){
  const live=startPaidDemand(variant(v));let cold:ReturnType<typeof startPaidDemand>|undefined;
  try{
   const prior=captureWorldState(live.g),forged=structuredClone(prior) as any;forged.teamState.pendingPaidAiDemand={version:1,pair:{required:2,first:7}};
   const initial=live.g.getHash();expect(()=>restoreWorldState(live.g,forged,{strict:true})).toThrow(/active stock campaign paid AI team demand/i);expect(live.g.getHash()).toBe(initial);
   live.b.select("primary");while(live.g.currentTick<t){live.actionsAtTick();live.b.step();}expect(pending(live.read())).toBeDefined();
   const hash=live.g.getHash();expect(()=>captureWorldState(live.g)).toThrow(/active stock campaign paid AI team demand/i);expect(()=>restoreWorldState(live.g,prior,{strict:true})).toThrow(/active stock campaign paid AI team demand/i);expect(live.g.getHash()).toBe(hash);
   const stripped=history(live);expect(()=>{cold=startPaidDemand(variant(v),stripped);cold.b.step(t);}).toThrow(/active stock campaign paid AI team demand/i);
  }finally{cold?.b.dispose();live.b.dispose();Bun.gc(true);}
 }
},90000);
test("settled true two-paid campaign formation exact cold checkpoint and normal objective, no duplicate charge",()=>{
 const v=variant({scenario:"settled",actionAt:260}),live=startPaidDemand(v);let cold:ReturnType<typeof startPaidDemand>|undefined;
 try{
  live.b.select("primary");live.b.step(260);expect(live.read()).toMatchObject({tick:260,bank:0,flags:[true,true,true],ended:false,people:[{id:7,tile:[24,24],health:100,purchase:100,idle:true},{id:8,tile:[24,24],health:100,purchase:100,idle:true}]});expect(pending(live.read())).toBeUndefined();
  const rec=new Replay();rec.unserialize(live.b.checkpoint(true));cold=startPaidDemand(v,rec);cold.b.step(260);
  sameBytes(cold.read(),live.read());sameBytes(captureWorldState(cold.g),captureWorldState(live.g));sameBytes(captureExtensionState(cold.g),captureExtensionState(live.g));expect(cold.births).toEqual(live.births);
  live.b.select("alternate");cold.b.select("alternate");live.b.step();cold.b.step();sameBytes(cold.read(),live.read());expect(live.read()).toMatchObject({tick:261,ended:true,bank:0,result:{victory:true}});
 }finally{cold?.b.dispose();live.b.dispose();}
},60000);
