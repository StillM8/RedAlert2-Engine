import {expect,test} from "bun:test";
import { runPaidDemand,startPaidDemand,type PaidVariant } from "@/test/helpers/YrStockCampaignPaidDemandScenario";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { QueueStatus } from "@/game/player/production/ProductionQueue";
import { captureWorldState,restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState } from "@/game/state/ExtensionStateSnapshot";
const pending=(row:ReturnType<ReturnType<typeof startPaidDemand>["read"]>)=>row.team.pendingPaidAiDemand;
const defaultGroups:ReadonlyArray<[string,PaidVariant]>=[
 ["explicit default",{teamGroup:"-1",taskForceGroup:"-1"}],
 ["absent TaskForce Group",{teamGroup:"-1",taskForceGroup:null}],
 ["absent TeamType Group",{teamGroup:null,taskForceGroup:"-1"}],
 ["both defaults absent",{teamGroup:null,taskForceGroup:null}],
 ["absent TeamType with explicit wildcard",{teamGroup:null,taskForceGroup:"-2"}],
];
const defaultOmitted:PaidVariant={teamGroup:null,taskForceGroup:null};

test("actual authored native-like AI singleton demand is paid in the real owning house queue, exits, recruits, arrives and wins",()=>{
 const r=runPaidDemand();
 const wait=r.rows.find(x=>pending(x)?.phase==="waiting")!,paid=r.rows.find(x=>pending(x)?.phase==="paid")!,ready=r.rows.find(x=>pending(x)?.readyPaid)!,exit=r.rows.find(x=>pending(x)?.phase==="exit")!,script=r.rows.find(x=>pending(x)?.phase==="script")!;
 const goal=r.rows.find(x=>x.people[0]?.tile.join(",")==="24,24")!;
 expect(wait).toMatchObject({tick:1,bank:200,production:[false,true],queue:{status:QueueStatus.Idle,items:[]}});
 expect(pending(wait)).toMatchObject({owner:1,team:"DEMANDTEAM",house:"Guard",type:"RANGER",waypoint:2,flag:8,tick:0,phase:"waiting"});
 expect(paid).toMatchObject({tick:9,bank:200,queue:{status:QueueStatus.Active,items:[{technoTypeName:"RANGER",quantity:1,creditsEach:100,creditsSpent:0,progress:0}]}});
 expect(pending(paid)?.addWire).toHaveLength(9);
 expect(ready).toMatchObject({tick:63,bank:100,queue:{status:QueueStatus.Ready,items:[{creditsSpent:100,creditsEach:100,progress:1}]}});
 expect(r.births).toEqual([{tick:63,owner:"Guard",id:7,name:"RANGER",paid:true,price:100,hp:100}]);
 expect(exit).toMatchObject({tick:64,bank:100,queue:{status:QueueStatus.Idle,items:[]},factory:{id:2,member:7,status:1},people:[{id:7,health:100,purchase:100,tasks:["ExitFactoryTask"]}]});
 expect(script).toMatchObject({tick:84,bank:100,factory:{member:null,status:0},team:{scripts:[{team:"DEMANDTEAM",members:[7]}]},people:[{id:7,health:100,purchase:100}]});
 expect(goal.tick).toBeGreaterThan(script.tick);
 expect(r.rows.filter(x=>x.tick<goal.tick).every(x=>!x.flags[0]&&!x.ended)).toBe(true);
 expect(r.final).toMatchObject({tick:123,bank:100,human:10,flags:[true,true,true],production:[false,true],people:[{id:7,tile:[24,24],health:100,purchase:100}],queue:{status:QueueStatus.Idle,items:[]},team:{version:1,teams:[]},ended:true,result:{victory:true,scripted:true},bots:0});
 expect(pending(r.final)).toBeUndefined();expect(r.records.map(x=>x[2])).toEqual([16]);
 expect(r.rows.every((x,i)=>i===0||x.bank<=r.rows[i-1].bank)).toBe(true);
 expect(r.rows.every(x=>x.people.length<=1&&x.human===10&&!x.production[0]&&x.bots===0)).toBe(true);
 const firstBytes=JSON.stringify(r);Bun.gc(true);
 const repeat=runPaidDemand(),secondBytes=JSON.stringify(repeat);
 expect(repeat.rows.length).toBe(r.rows.length);
 expect(Object.keys(repeat)).toEqual(Object.keys(r));
 expect(repeat.rows.map(Object.keys)).toEqual(r.rows.map(Object.keys));
 expect(secondBytes.length).toBe(firstBytes.length);
 expect(new Bun.CryptoHasher("sha256").update(secondBytes).digest("hex")).toBe(new Bun.CryptoHasher("sha256").update(firstBytes).digest("hex"));
 expect(secondBytes===firstBytes).toBe(true);
 console.log("PAID_AI_MAIN",JSON.stringify({wait,paid,ready,exit,script,goal,final:r.final,records:r.records,births:r.births}));
},60000);
test("five real default-Group authored singleton demands follow the identical paid wildcard lifetime",()=>{
 const wildcard=runPaidDemand(),project=(r:ReturnType<typeof runPaidDemand>)=>({rows:r.rows,births:r.births,records:r.records,final:r.final});
 const expected=JSON.stringify(project(wildcard));
 expect(wildcard.final).toMatchObject({tick:123,bank:100,ended:true,result:{victory:true,scripted:true}});
 for(const [label,v] of defaultGroups){
  const mounted=startPaidDemand(v);
  try{
   for(const [id,group] of [["DEMANDTEAM",v.teamGroup],["DEMANDFORCE",v.taskForceGroup]] as const){
    const section=mounted.g.map.mapFile.getSection(id)!;
    expect([...section.entries.keys()].some(k=>k.toLowerCase()==="group")).toBe(group!==null);
    expect(section.get("Group")).toBe(group===null?undefined:group);
   }
  }finally{mounted.b.dispose();}
  const r=runPaidDemand(v);
  expect(r.final).toMatchObject({tick:123,bank:100,ended:true,flags:[true,true,true],people:[{id:7,tile:[24,24],health:100,purchase:100}],result:{victory:true}});
  expect(r.births).toEqual([{tick:63,owner:"Guard",id:7,name:"RANGER",paid:true,price:100,hp:100}]);
  expect(r.records).toEqual(wildcard.records);
  const bytes=JSON.stringify(project(r));expect(bytes.length).toBe(expected.length);
  expect(bytes===expected).toBe(true);
  console.log("PAID_DEFAULT_GROUP",label,r.final.hash,r.final.rng);Bun.gc(true);
 }
},60000);
for(const v of [
 {teamGroup:"-2",taskForceGroup:"-1"},{teamGroup:"5",taskForceGroup:"-1"},{teamGroup:"-1",taskForceGroup:"5"},
 {teamGroup:"",taskForceGroup:"-1"},{teamGroup:"-1",taskForceGroup:""},
 {teamGroup:"foo",taskForceGroup:"-1"},{teamGroup:"-1",taskForceGroup:"foo"},
 {teamGroup:"-01",taskForceGroup:null},{teamGroup:null,taskForceGroup:"-01"},
 {teamGroup:"-1.0",taskForceGroup:null},{teamGroup:null,taskForceGroup:"-1.0"},
 {teamGroup:"-1,-2",taskForceGroup:null},{teamGroup:null,taskForceGroup:"-1,-2"},
] as PaidVariant[])test("present malformed or held group never becomes an absent default: "+JSON.stringify(v),()=>{
 const r=runPaidDemand(v,150);expect(r.rows.every(x=>!pending(x)&&x.queue.items.length===0&&x.people.length===0&&x.bank===200&&!x.flags[0]&&!x.ended)).toBe(true);expect(r.births).toEqual([]);
},60000);
for(const profile of ["legacy","ra2","mo","mod","npatch","phobos"] as const)test("both omitted Groups remain held outside selected stock profile: "+profile,()=>{
 const r=runPaidDemand({...defaultOmitted,profile},150);expect(r.rows.every(x=>!pending(x)&&x.queue.items.length===0&&x.people.length===0&&!x.ended)).toBe(true);expect(r.births).toEqual([]);
},60000);
for(const [mode,tick] of [["free",135],["preexisting",86]] as const)test("both omitted Group keys do not alter existing "+mode+" formation",()=>{
 const r=runPaidDemand({...defaultOmitted,mode});expect(r.final).toMatchObject({tick,bank:200,ended:true,flags:[true,true,true],people:[{tile:[24,24],health:100}]});expect(r.rows.every(x=>!pending(x)&&x.queue.items.length===0)).toBe(true);expect(r.births).toEqual([]);
},60000);
for(const [v,bank] of [[{...defaultOmitted,mode:"no-start"},200],[{...defaultOmitted,credits:"0"},0]] as [PaidVariant,number][])
test("default group remains subject to native owner gate and full price: "+JSON.stringify(v),()=>{
 const r=runPaidDemand(v,150);expect(pending(r.final)).toMatchObject({phase:"waiting",detached:false});expect(r.final.bank).toBe(bank);expect(r.rows.every(x=>x.queue.items.length===0&&x.people.length===0&&!x.ended)).toBe(true);expect(r.births).toEqual([]);
},60000);
test("actual delayed owning-house production begins releases a previously unstarted pending team",()=>{
 const r=runPaidDemand({scenario:"delayed-start"},320),before=r.rows.filter(x=>x.tick<=40);
 expect(before.slice(1).every(x=>pending(x)?.phase==="waiting"&&x.production[1]===false&&x.bank===200&&x.queue.items.length===0)).toBe(true);
 expect(r.rows.some(x=>x.tick>40&&x.production[1]&&pending(x)?.phase==="paid")).toBe(true);
 expect(r.births).toHaveLength(1);expect(r.final.bank).toBe(100);expect(r.final.ended).toBe(true);
 expect(r.records.map(x=>x[2])).toEqual([16,16]);
},60000);
for(const [label,v,bank] of [["no-start",{mode:"no-start"},200],["unfunded",{credits:"0"},0],["no real factory",{scenario:"no-factory"},200],["multiple factories",{scenario:"multifactory"},200],["noncanonical quote",{scenario:"discounted"},200],["native country discount",{scenario:"country-discount"},200]] as [string,PaidVariant,number][])
test(label+" holds a real empty demand; neither free spawn nor partial unsupported queue",()=>{
 const r=runPaidDemand(v,150);expect(pending(r.final)).toMatchObject({phase:"waiting",detached:false});expect(r.final.bank).toBe(bank);
 expect(r.rows.every(x=>x.queue.status===QueueStatus.Idle&&x.queue.items.length===0&&x.people.length===0&&!x.flags[0]&&!x.ended)).toBe(true);expect(r.births).toEqual([]);
},60000);
for(const [label,v] of [["noncanonical group",{scenario:"bad-group"}],["human",{scenario:"human"}],["unsupported program",{scenario:"unsupported"}],["RA2",{profile:"ra2"}],["MO",{profile:"mo"}],["legacy",{profile:"legacy"}],["named mod",{profile:"mod"}],["NPatch",{profile:"npatch"}],["Phobos",{profile:"phobos"}],["missing roster",{roster:false}],["inferred map",{noCampaignOpts:true}],["non-solo",{solo:false}],["multiplayer-marked map",{mpMap:true}]] as [string,PaidVariant][])
test(label+" retains the existing unpaid path",()=>{
 const r=runPaidDemand(v,150);expect(r.rows.every(x=>!pending(x)&&x.queue.items.length===0&&x.people.length===0&&!x.ended)).toBe(true);expect(r.births).toEqual([]);
},60000);
for(const [mode,tick] of [["free",135],["preexisting",86]] as const)test("actual legacy "+mode+" formation travels and wins without paid production",()=>{
 const r=runPaidDemand({mode});expect(r.final).toMatchObject({tick,bank:200,ended:true,flags:[true,true,true],people:[{tile:[24,24],health:100}]});
 expect(r.rows.every(x=>!pending(x)&&x.queue.items.length===0)).toBe(true);expect(r.births).toEqual([]);
},60000);
test("real explicit DestroyTeam before any latch cancels only its unpaid pending demand",()=>{
 const r=runPaidDemand({scenario:"destroy-before"});expect(pending(r.rows[1])?.phase).toBe("waiting");
 expect(r.rows.slice(2).every(x=>!pending(x)&&x.bank===200&&x.queue.items.length===0&&!x.ended)).toBe(true);
 expect(r.births).toEqual([]);expect(r.records.map(x=>x[2])).toEqual([16,16]);
},60000);
for(const scenario of ["destroy-paid","competing"] as const)test("actual "+scenario+" detaches the assignment, not the already latched normal purchase",()=>{
 const r=runPaidDemand({scenario});const detached=r.rows.find(x=>pending(x)?.detached)!;
 expect(detached).toMatchObject({tick:26,bank:169,queue:{status:QueueStatus.Active,items:[{creditsEach:100,creditsSpent:31}]}});
 expect(pending(detached)).toMatchObject({phase:"paid",detached:true});
 expect(r.births).toEqual([{tick:63,owner:"Guard",id:7,name:"RANGER",paid:true,price:100,hp:100}]);
 expect(r.rows.filter(x=>x.tick>=26&&x.tick<84).every(x=>pending(x)?.detached)).toBe(true);
 expect(r.rows.slice(84).every(x=>!pending(x)&&x.bank===100&&x.team.scripts===undefined&&!x.flags[0]&&!x.ended)).toBe(true);
 expect(r.final.people).toHaveLength(1);expect(r.records.map(x=>x[2])).toEqual([16,16]);
},60000);
test("actual engineer capture of the sole partly-paid AI factory performs the normal exact refund and clears the pending assignment",()=>{
 const r=runPaidDemand({scenario:"factory-loss"});
 expect(r.rows[30]).toMatchObject({tick:30,bank:162,queue:{status:QueueStatus.Active,items:[{creditsSpent:38,creditsEach:100}]},factory:{owner:"Guard"}});
 expect(r.rows[31]).toMatchObject({tick:31,bank:200,queue:{status:QueueStatus.Idle,items:[]},factory:{owner:"Commander"}});
 expect(r.rows.slice(31).every(x=>!pending(x)&&x.bank===200&&!x.flags[0]&&!x.ended&&x.people.length===0)).toBe(true);
 expect(r.births).toEqual([]);
},60000);
test("actual hostile Attack destroys sole partly-paid factory and normal queue refunds exactly the paid20",()=>{
 const r=runPaidDemand({scenario:"factory-destroyed"});
 expect(r.rows[20]).toMatchObject({tick:20,bank:180,factory:{live:true},queue:{items:[{creditsSpent:20}]}});expect(pending(r.rows[20])?.phase).toBe("paid");
 expect(r.rows[21]).toMatchObject({tick:21,bank:200,factory:{live:false},queue:{items:[],status:QueueStatus.Idle}});expect(pending(r.rows[21])).toBeUndefined();
 expect(r.rows.slice(21).every(x=>!pending(x)&&x.bank===200&&!x.flags[0]&&!x.ended)).toBe(true);expect(r.births).toEqual([]);
 expect(r.records.map(x=>x[2])).toEqual([16,8,9]);
},60000);
for(const scenario of ["actor-killed","actor-transferred"] as const)test("actual hostile "+scenario+" interrupts the recruited member before objective without refund, replacement, or false victory",()=>{
 const r=runPaidDemand({scenario});
 expect(r.rows[85]).toMatchObject({bank:100,worldRangers:[{id:7,owner:"Guard",health:100}],team:{scripts:[{members:[7]}]}});expect(pending(r.rows[85])?.phase).toBe("script");
 expect(r.rows[86].worldRangers).toEqual(scenario==="actor-killed"?[]:[{id:7,owner:"Commander",health:100}]);
 expect(r.rows.slice(86).every(x=>!pending(x)&&x.bank===100&&x.queue.items.length===0&&x.team.scripts===undefined&&!x.flags[0]&&!x.ended)).toBe(true);
 expect(r.births).toHaveLength(1);expect(r.records.map(x=>x[2])).toEqual([16,8,9]);
},60000);
test("different actual authored house ProductionBegins+CreateTeam does not steal the first owner's ticket or globally unlock another queue",()=>{
 const r=runPaidDemand({scenario:"other-house"});
 expect(r.rows[25].support).toMatchObject({index:2,bank:200,production:false,queue:{items:[]}});
 expect(r.rows[26].support).toMatchObject({index:2,bank:200,production:true,queue:{items:[]}});
 expect(pending(r.rows[26])).toMatchObject({owner:1,house:"Guard",phase:"paid",detached:false});
 expect(r.rows.every(x=>x.support?.bank===200&&x.support.queue.items.length===0)).toBe(true);
 expect(r.births).toEqual([{tick:63,owner:"Guard",id:8,name:"RANGER",paid:true,price:100,hp:100}]);
 expect(r.final).toMatchObject({tick:123,bank:100,ended:true,worldRangers:[{id:8,owner:"Guard",health:100}],production:[false,true]});
},60000);
for(const [scenario,cleared] of [["exit-actor-killed",68],["exit-actor-transferred",84],["exit-factory-destroyed",84]] as const)
test("detached actual exiting member holds only through genuine live delivery/task: "+scenario,()=>{
 const r=runPaidDemand({scenario},140);
 expect(r.rows[65]).toMatchObject({bank:100,factory:{live:true,member:7},worldRangerTasks:[[7,"Guard",["ExitFactoryTask"]]]});
 expect(pending(r.rows[65])).toMatchObject({phase:"exit",actor:7,detached:false});
 expect(pending(r.rows[66])).toMatchObject({phase:"exit",actor:7,detached:true});
 expect(r.rows.slice(66,cleared).every(x=>pending(x)?.detached&&x.bank===100&&!x.flags[0]&&!x.ended)).toBe(true);
 if(scenario==="exit-actor-killed"){
  expect(r.rows[66]).toMatchObject({factory:{live:true,member:7,status:1},worldRangers:[],worldRangerTasks:[]});
  expect(r.rows[67].factory?.member).toBe(7);expect(r.rows[68].factory).toMatchObject({member:null,status:0,live:true});
 }else if(scenario==="exit-actor-transferred"){
  expect(r.rows[66]).toMatchObject({factory:{live:true,member:7},worldRangers:[{id:7,owner:"Commander",health:100}]});
  expect(r.rows[78]).toMatchObject({factory:{member:null,status:0,live:true},worldRangerTasks:[[7,"Commander",["ExitFactoryTask"]]]});
  expect(r.rows[84].worldRangerTasks).toEqual([[7,"Commander",[]]]);
 }else{
  expect(r.rows[66]).toMatchObject({factory:{live:false,member:7},worldRangerTasks:[[7,"Guard",["ExitFactoryTask"]]]});
  expect(r.rows[84]).toMatchObject({factory:{live:false,member:7},worldRangerTasks:[[7,"Guard",[]]]});
 }
 expect(r.rows.slice(cleared).every(x=>!pending(x)&&x.bank===100&&x.queue.items.length===0&&x.team.scripts===undefined&&!x.flags[0]&&!x.ended)).toBe(true);
 expect(r.births).toEqual([{tick:63,owner:"Guard",id:7,name:"RANGER",paid:true,price:100,hp:100}]);
 expect(r.records.map(x=>x[2])).toEqual([16,8,9]);
},60000);
function history(x:ReturnType<typeof startPaidDemand>,world?:unknown):Replay{
 const r=new Replay();
 Object.assign(r,{gameOpts:x.b.replay.gameOpts,name:x.b.replay.name,actionRecords:[...x.b.replay.actionRecords],eventRecords:[...x.b.replay.eventRecords],hashCheckpoints:[...x.b.replay.hashCheckpoints]});
 if(world!==undefined)r.worldState=world;
 r.finish(x.g.currentTick);
 const roundtrip=new Replay();roundtrip.unserialize(r.serialize());return roundtrip;
}
const replayCases:ReadonlyArray<[string,PaidVariant]>=[
 ...(["normal","destroy-paid","no-factory","factory-loss","factory-destroyed","actor-killed","actor-transferred","other-house","exit-actor-killed","exit-actor-transferred","exit-factory-destroyed"] as const).map(scenario=>[scenario,{scenario}] as [string,PaidVariant]),
 ...defaultGroups,
 ["default detached paid",{...defaultOmitted,scenario:"destroy-paid"}],
 ["default no start",{...defaultOmitted,mode:"no-start"}],
 ["default free",{...defaultOmitted,mode:"free"}],
 ["default preexisting",{...defaultOmitted,mode:"preexisting"}],
 ["default malformed",{teamGroup:"",taskForceGroup:null}],
];
for(const [label,v] of replayCases)test("actual replay viewer reproduces selected paid/held/detached rows: "+label,()=>{
 const live=startPaidDemand(v);let viewer:ReturnType<typeof startPaidDemand>|undefined,turns:ReplayTurnManager|undefined;
 try{
  const rows=[live.read()];live.b.select("primary");
  while(live.g.currentTick<150&&!live.read().ended){live.actionsAtTick();live.b.step();rows.push(live.read());}
  const record=history(live);
  expect(record.actionRecords.every(a=>a.playerId===0&&[8,9,16].includes(a.actionType))).toBe(true);
  viewer=startPaidDemand(v,undefined,true);
  const f=new ActionFactory();new ActionFactoryReg().register(f,viewer.g,undefined);
  turns=new ReplayTurnManager(viewer.g,record,f);turns.init();
  expect(JSON.stringify(viewer.read())===JSON.stringify(rows[0])).toBe(true);
  for(let i=1;i<rows.length;i++){turns.doGameTurn(0);expect(JSON.stringify(viewer.read())===JSON.stringify(rows[i])).toBe(true);}
  turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);
  expect(viewer.births).toEqual(live.births);
 }finally{turns?.dispose();viewer?.b.dispose();live.b.dispose();}
},60000);
test("strict snapshot capture/restore and cold solo refuse every actual active paid/exit/script or detached frontier; forged pending field cannot construct state",()=>{
 const activeCases:[PaidVariant,number][]=[
  ...([["normal",1],["normal",20],["normal",65],["normal",90],["destroy-paid",40],["no-factory",20],["exit-actor-killed",67],["exit-actor-transferred",80],["exit-factory-destroyed",80]] as const).map(([scenario,tick])=>[{scenario},tick] as [PaidVariant,number]),
  ...[1,20,65,90].map(tick=>[defaultOmitted,tick] as [PaidVariant,number]),
  [{...defaultOmitted,scenario:"destroy-paid"},40],
 ];
 for(const [v,tick] of activeCases){
  const live=startPaidDemand(v);let cold:ReturnType<typeof startPaidDemand>|undefined;
  try{
   const prior=captureWorldState(live.g);
   const forged=structuredClone(prior) as any;forged.teamState.pendingPaidAiDemand={version:1,team:"DEMANDTEAM"};
   const hash=live.g.getHash();expect(()=>restoreWorldState(live.g,forged,{strict:true})).toThrow(/active stock campaign paid AI team demand/i);expect(live.g.getHash()).toBe(hash);
   live.b.select("primary");while(live.g.currentTick<tick){live.actionsAtTick();live.b.step();}
   expect(pending(live.read())).toBeDefined();
   const liveHash=live.g.getHash();
   expect(()=>captureWorldState(live.g)).toThrow(/active stock campaign paid AI team demand/i);
   expect(()=>restoreWorldState(live.g,prior,{strict:true})).toThrow(/active stock campaign paid AI team demand/i);
   expect(live.g.getHash()).toBe(liveHash);
   const stripped=history(live);
   expect(()=>{cold=startPaidDemand(v,stripped);cold.b.step(tick);}).toThrow(/active stock campaign paid AI team demand/i);
  }finally{cold?.b.dispose();live.b.dispose();}
 }
},60000);
test("a snapshot-backed viewer cannot omit actual active demand state at the independently replayed frontier",()=>{
 const live=startPaidDemand();let viewer:ReturnType<typeof startPaidDemand>|undefined,turns:ReplayTurnManager|undefined;
 try{
  const prior=captureWorldState(live.g);live.b.select("primary");live.b.step(20);
  const active=live.read();expect(pending(active)?.phase).toBe("paid");
  const omitted=history(live,prior);
  viewer=startPaidDemand({},undefined,true);
  const f=new ActionFactory();new ActionFactoryReg().register(f,viewer.g,undefined);
  turns=new ReplayTurnManager(viewer.g,omitted,f);turns.init();
  for(let i=0;i<20;i++)turns.doGameTurn(0);
  expect(JSON.stringify(viewer.read())===JSON.stringify(active)).toBe(true);
  expect(()=>turns!.doGameTurn(0)).toThrow(/active stock campaign paid AI team demand/i);
  expect(viewer.g.getHash()).toBe(active.hash);
 }finally{turns?.dispose();viewer?.b.dispose();live.b.dispose();}
},60000);
for(const group of [{},defaultOmitted])test("actual settled paid team can save and strict cold resume with no duplicate factory charge or birth: "+JSON.stringify(group),()=>{
 const v:PaidVariant={...group,scenario:"settled"},live=startPaidDemand(v);let cold:ReturnType<typeof startPaidDemand>|undefined;
 try{
  live.b.select("primary");live.b.step(130);
  expect(live.read()).toMatchObject({tick:130,bank:100,flags:[true,true,true],ended:false,people:[{id:7,tile:[24,24],health:100,purchase:100}]});expect(pending(live.read())).toBeUndefined();
  const record=new Replay();record.unserialize(live.b.checkpoint(true));
  cold=startPaidDemand(v,record);cold.b.step(130);
  expect(JSON.stringify(cold.read())===JSON.stringify(live.read())).toBe(true);
  expect(JSON.stringify(captureWorldState(cold.g))===JSON.stringify(captureWorldState(live.g))).toBe(true);
  expect(JSON.stringify(captureExtensionState(cold.g))===JSON.stringify(captureExtensionState(live.g))).toBe(true);expect(cold.births).toEqual(live.births);
  live.b.select("alternate");cold.b.select("alternate");live.b.step();cold.b.step();
  expect(JSON.stringify(cold.read())===JSON.stringify(live.read())).toBe(true);expect(live.read().ended).toBe(true);expect(live.read().bank).toBe(100);
 }finally{cold?.b.dispose();live.b.dispose();}
},60000);
