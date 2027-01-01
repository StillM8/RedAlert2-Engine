import {expect,test} from "bun:test";
import {runVehicleDemand,startVehicleDemand,type VehicleDemandVariant} from "@/test/helpers/YrStockCampaignPaidVehicleDemandScenario";
import {QueueStatus} from "@/game/player/production/ProductionQueue";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
const pending=(row:ReturnType<ReturnType<typeof startVehicleDemand>["read"]>)=>row.team.pendingPaidAiDemand;
const birth=(tick=63)=>({tick,owner:"Guard",id:7,name:"SCOUT",paid:true,price:100,hp:200});
const shapes=[{foundation:"1x1",spawn:[25,21],internal:[26,21],rally:[26,21],script:85,end:158},
 {foundation:"3x2",spawn:[26,22],internal:[27,22],rally:[28,22],script:121,end:196},
 {foundation:"3x3",spawn:[26,22],internal:[27,22],rally:[28,22],script:121,end:194},
 {foundation:"3x4",spawn:[26,23],internal:[27,23],rally:[28,23],script:121,end:201}];
for(const shape of shapes)test("actual AI ordinary vehicle singleton uses real fully-paid factory/exit legs and wins: "+shape.foundation,()=>{
    const r=runVehicleDemand({foundation:shape.foundation}),afterCreate=r.rows[1],paid=r.rows[9],ready=r.rows[63],exit=r.rows[64],script=r.rows[shape.script];
    expect(afterCreate).toMatchObject({bank:200,production:[false,true],available:true,queue:{status:QueueStatus.Idle,items:[]}});
    expect(pending(afterCreate)).toMatchObject({team:"DEMANDTEAM",house:"Guard",type:"SCOUT",owner:1,phase:"waiting",vehicle:{objectType:7,internal:null,node:null,outerLegObserved:false}});
    expect(paid).toMatchObject({tick:9,bank:200,queue:{status:QueueStatus.Active,items:[{technoTypeName:"SCOUT",creditsEach:100,creditsSpent:0,quantity:1,progress:0}]}});
    expect(pending(paid)).toMatchObject({vehicle:{internal:shape.internal,node:shape.foundation==="1x1"?null:shape.rally,outerLegObserved:false},addWire:[3,0,1,0,0,0,7,1,0]});
    expect(ready).toMatchObject({tick:63,bank:100,queue:{status:QueueStatus.Ready,items:[{creditsEach:100,creditsSpent:100,progress:1}]}});
    expect(r.births).toEqual([birth()]);
    expect(exit).toMatchObject({tick:64,bank:100,factory:{holder:7,status:1,delivery:{point:shape.internal,node:shape.foundation==="1x1"?null:shape.rally}},members:[{id:7,tile:shape.spawn,hp:200,price:100,tasks:[{kind:"ExitFactoryTask",host:2,target:shape.internal,paidVehicle:false}]}]});
    expect(pending(exit)?.phase).toBe("exit");
    const outside=r.rows.find(row=>pending(row)?.vehicle?.outerLegObserved)!;
    expect(outside.members[0].tasks[0]).toMatchObject({kind:"ExitFactoryTask",host:2,target:shape.rally,paidVehicle:false});
    if(shape.foundation!=="1x1"){expect(outside.tick).toBeGreaterThan(64);expect(outside.tick).toBeLessThan(shape.script);}
    expect(script).toMatchObject({bank:100,factory:{holder:null,status:0},team:{scripts:[{team:"DEMANDTEAM",members:[7]}]},members:[{id:7,tile:shape.rally,hp:200,price:100}]});
    expect(pending(script)).toMatchObject({phase:"script",vehicle:{outerLegObserved:true}});
    expect(r.final).toMatchObject({tick:shape.end,bank:100,flags:[true,true,true],ended:true,result:{victory:true,scripted:true},members:[{id:7,tile:[24,24],hp:200,price:100}],built:1});
    expect(pending(r.final)).toBeUndefined();expect(r.records.map(x=>x[2])).toEqual([16]);
    expect(r.rows.every(x=>!x.production[0]&&x.human===10&&x.bots===0&&x.infantry.items.length===0&&x.members.length<=1)).toBe(true);
    const a=JSON.stringify(r);Bun.gc(true);const b=JSON.stringify(runVehicleDemand({foundation:shape.foundation}));expect(b.length).toBe(a.length);expect(b===a).toBe(true);
},60000);
test("actual canonical ownable harvester + convertible refinery does not block low-IQ ordinary demand",()=>{
    const r=runVehicleDemand({eco:"ownable",iq:"0"});expect(r.final).toMatchObject({tick:196,bank:100,ended:true,result:{victory:true},members:[{id:7,tile:[24,24],hp:200}]});expect(r.births).toEqual([birth()]);
    const parent=runVehicleDemand({eco:"foreign",iq:"0",parentCountry:"Indigo"});expect(parent.final).toMatchObject({tick:196,bank:100,ended:true});expect(parent.births).toEqual([birth()]);
    const exact=runVehicleDemand({credits:"1"});expect(exact.final).toMatchObject({bank:0,ended:true,built:1});expect(exact.births).toEqual([birth()]);
},60000);
for(const v of [{eco:"ownable",iq:"3"},{eco:"foreign",iq:"0"},{eco:"none",iq:"0"},{eco:"ownable",iq:"0",iqHarvester:"0"},{eco:"ownable",iq:"00"},{eco:"ownable",iq:"0",iqHarvester:"03"},{eco:"ownable",iq:""},{eco:"foreign",iq:"0",parentCountry:"Missing"},{explicitEmptyRefineries:true},
    {profile:"legacy"},{profile:"ra2"},{profile:"mo"},{profile:"npatch"},{profile:"phobos"},{profile:"mod"},{solo:false},{roster:false},{noCampaignOpts:true},
    {teamGroup:"-2"},{taskForceGroup:"5"},{teamGroup:""},{scenario:"unsupported"},{scenario:"human"},{special:"harvester"},{special:"transport"},{special:"naval"}] as VehicleDemandVariant[])
test("native priority/profile/special guard keeps vehicle demand unadmitted: "+JSON.stringify(v),()=>{
    const r=runVehicleDemand(v,160);expect(r.rows.every(x=>!pending(x)&&!x.ended&&x.queue.items.length===0&&x.members.length===0)).toBe(true);expect(r.births).toEqual([]);
},60000);
for(const v of [{mode:"no-start"},{credits:"0"},{credits:"1",cost:150},{wrongFactoryOwner:true},{wrongFactoryRole:true},{unflaggedFactory:true},{scenario:"no-factory"},{scenario:"multifactory"},{scenario:"discounted"},{scenario:"country-discount"},{occupiedRamp:true},{foundation:"2x2"}] as VehicleDemandVariant[])
test("valid empty vehicle team waits for ordinary exact full-price owned clean factory: "+JSON.stringify(v),()=>{
    const r=runVehicleDemand(v,160);expect(pending(r.final)).toMatchObject({phase:"waiting",detached:false,vehicle:{outerLegObserved:false}});expect(r.rows.every(x=>x.bank===r.rows[0].bank&&x.queue.items.length===0&&!x.members.length&&!x.flags[0]&&!x.ended)).toBe(true);expect(r.births).toEqual([]);
},60000);
for(const [mode,end] of [["free",123],["preexisting",85]] as const)test("actual existing "+mode+" ordinary vehicle formation stays free",()=>{
    const r=runVehicleDemand({mode});expect(r.final).toMatchObject({tick:end,bank:200,ended:true,flags:[true,true,true],members:[{tile:[24,24],hp:200}]});expect(r.rows.every(x=>!pending(x)&&x.queue.items.length===0)).toBe(true);expect(r.births).toEqual([]);
},60000);
test("actual delayed owner start, never global human unlock, releases pending vehicle only after its own gate",()=>{
    const r=runVehicleDemand({scenario:"delayed-start"});expect(r.rows.slice(1,41).every(x=>pending(x)?.phase==="waiting"&&!x.production[1]&&!x.queue.items.length)).toBe(true);expect(pending(r.rows[49])?.phase).toBe("paid");expect(r.births).toEqual([birth(103)]);expect(r.final).toMatchObject({tick:236,bank:100,ended:true,result:{victory:true}});
},60000);
test("distinct real map house owner gate does not steal the globally bounded actual vehicle ticket",()=>{
    const r=runVehicleDemand({scenario:"other-house"});expect(r.rows[25].support).toMatchObject({bank:200,production:false,queue:{items:[]}});expect(r.rows[26].support).toMatchObject({bank:200,production:true,queue:{items:[]}});
    expect(pending(r.rows[26])).toMatchObject({owner:1,house:"Guard",phase:"paid",detached:false});expect(r.rows.every(x=>x.support?.bank===200&&!x.support.queue.items.length)).toBe(true);
    expect(r.births).toEqual([{...birth(),id:8}]);expect(r.final).toMatchObject({tick:196,bank:100,ended:true,result:{victory:true},worldScouts:[{id:8,owner:"Guard",hp:200}]});
},60000);
test("actual DestroyTeam before ticket cancels empty demand",()=>{
    const r=runVehicleDemand({scenario:"destroy-before"});expect(pending(r.rows[1])?.phase).toBe("waiting");expect(r.rows.slice(2).every(x=>!pending(x)&&x.bank===200&&!x.queue.items.length&&!x.ended)).toBe(true);expect(r.births).toEqual([]);
},60000);
for(const scenario of ["destroy-paid","competing"] as const)test("actual "+scenario+" detaches only assignment, not genuine existing vehicle payment",()=>{
    const r=runVehicleDemand({scenario});expect(r.rows[26]).toMatchObject({bank:169,queue:{items:[{creditsSpent:31,creditsEach:100}]}});expect(pending(r.rows[26])).toMatchObject({phase:"paid",detached:true});expect(r.births).toEqual([birth()]);expect(r.rows.slice(26,121).every(x=>pending(x)?.detached)).toBe(true);expect(r.rows.slice(121).every(x=>!pending(x)&&x.bank===100&&!x.flags[0]&&!x.ended&&x.members.length===1)).toBe(true);expect(r.final.members[0]).toMatchObject({tile:[28,22],idle:true});
},60000);
for(const [scenario,at,spent,alive,owner] of [["factory-loss",31,38,true,"Commander"],["factory-destroyed",21,20,false,"Guard"]] as const)test("genuine sole vehicle factory loss exact partial refund: "+scenario,()=>{
    const r=runVehicleDemand({scenario});expect(r.rows[at-1]).toMatchObject({bank:200-spent,queue:{items:[{creditsSpent:spent}]}});expect(r.rows[at]).toMatchObject({bank:200,queue:{status:QueueStatus.Idle,items:[]},factory:{live:alive,owner}});expect(r.rows.slice(at).every(x=>!pending(x)&&x.bank===200&&!x.flags[0]&&!x.ended)).toBe(true);expect(r.births).toEqual([]);
},60000);
for(const scenario of ["actor-killed","actor-transferred"] as const)test("actual hostile "+scenario+" aborts recruited vehicle objective without replacement or refund",()=>{
    const r=runVehicleDemand({scenario});expect(pending(r.rows[125])?.phase).toBe("script");expect(r.rows[126].worldScouts).toEqual(scenario==="actor-killed"?[]:[{id:7,owner:"Commander",hp:200,tasks:["MoveTask"]}]);expect(r.rows.slice(126).every(x=>!pending(x)&&x.bank===100&&!x.flags[0]&&!x.ended&&!x.queue.items.length)).toBe(true);expect(r.births).toEqual([birth()]);
},60000);
for(const [scenario,detach,clear] of [["exit-actor-killed",66,68],["exit-actor-transferred",66,121],["exit-factory-destroyed",93,121]] as const)
test("actual vehicle exit interruption keeps detached hold until real delivery/task settles: "+scenario,()=>{
    const r=runVehicleDemand({scenario});expect(pending(r.rows[detach])?.detached).toBe(true);expect(r.rows.slice(detach,clear).every(x=>pending(x)?.detached&&x.bank===100&&!x.flags[0]&&!x.ended)).toBe(true);
    if(scenario==="exit-actor-killed")expect(r.rows[66]).toMatchObject({factory:{holder:7,live:true},worldScouts:[]});
    else if(scenario==="exit-actor-transferred"){expect(r.rows[66]).toMatchObject({factory:{holder:7,live:true},worldScouts:[{owner:"Commander",tasks:["ExitFactoryTask"]}]});expect(r.rows[93]).toMatchObject({factory:{holder:null,live:true},worldScouts:[{owner:"Commander",tasks:["ExitFactoryTask"]}]});}
    else expect(r.rows[93]).toMatchObject({factory:{live:false},worldScouts:[{owner:"Guard",tasks:["ExitFactoryTask"]}]});
    expect(r.rows.slice(clear).every(x=>!pending(x)&&x.bank===100&&!x.ended&&!x.flags[0]&&!x.queue.items.length)).toBe(true);expect(r.births).toEqual([birth()]);
},60000);
function history(x:ReturnType<typeof startVehicleDemand>,world?:unknown){
    const r=new Replay();Object.assign(r,{gameOpts:x.b.replay.gameOpts,name:x.b.replay.name,actionRecords:[...x.b.replay.actionRecords],eventRecords:[...x.b.replay.eventRecords],hashCheckpoints:[...x.b.replay.hashCheckpoints]});if(world!==undefined)r.worldState=world;r.finish(x.g.currentTick);const roundtrip=new Replay();roundtrip.unserialize(r.serialize());return roundtrip;
}
for(const v of [...shapes.map(s=>({foundation:s.foundation})),{eco:"ownable",iq:"0"},{eco:"foreign",iq:"0"},{mode:"no-start"},{scenario:"destroy-paid"},{scenario:"factory-loss"},{scenario:"other-house"},{scenario:"actor-transferred"},{scenario:"exit-actor-killed"},{scenario:"exit-actor-transferred"},{scenario:"exit-factory-destroyed"},{mode:"free"},{mode:"preexisting"}] as VehicleDemandVariant[])
test("real vehicle demand replay viewer reproduces every row: "+JSON.stringify(v),()=>{
    const live=startVehicleDemand(v);let viewer:ReturnType<typeof startVehicleDemand>|undefined,turns:ReplayTurnManager|undefined;
    try{const rows=[live.read()];live.b.select("primary");while(live.g.currentTick<245&&!live.read().ended){live.actionsAtTick();live.b.step();rows.push(live.read());}
        const record=history(live);expect(record.actionRecords.every(a=>a.playerId===0&&[8,9,16].includes(a.actionType))).toBe(true);viewer=startVehicleDemand(v,undefined,true);
        const f=new ActionFactory();new ActionFactoryReg().register(f,viewer.g,undefined);turns=new ReplayTurnManager(viewer.g,record,f);turns.init();expect(JSON.stringify(viewer.read())===JSON.stringify(rows[0])).toBe(true);
        for(let i=1;i<rows.length;i++){turns.doGameTurn(0);expect(JSON.stringify(viewer.read())===JSON.stringify(rows[i])).toBe(true);}turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);expect(viewer.births).toEqual(live.births);
    }finally{turns?.dispose();viewer?.b.dispose();live.b.dispose();}
},60000);
test("strict actual pending vehicle demand refuses manual snapshot/restore and stripped cold state; forged offer rejects",()=>{
    const cases:[VehicleDemandVariant,number][]=[...[1,20,65,88,100,130].map(t=>[{},t] as [VehicleDemandVariant,number]),[{scenario:"destroy-paid"},40],[{scenario:"exit-actor-transferred"},90]];
    for(const [v,t] of cases){const live=startVehicleDemand(v);let cold:ReturnType<typeof startVehicleDemand>|undefined;try{
        const prior=captureWorldState(live.g),forged=structuredClone(prior) as any;forged.teamState.pendingPaidAiDemand={version:1,vehicle:{objectType:7}};const initial=live.g.getHash();expect(()=>restoreWorldState(live.g,forged,{strict:true})).toThrow(/active stock campaign paid AI team demand/i);expect(live.g.getHash()).toBe(initial);
        live.b.select("primary");while(live.g.currentTick<t){live.actionsAtTick();live.b.step();}expect(pending(live.read())).toBeDefined();const hash=live.g.getHash();expect(()=>captureWorldState(live.g)).toThrow(/active stock campaign paid AI team demand/i);expect(()=>restoreWorldState(live.g,prior,{strict:true})).toThrow(/active stock campaign paid AI team demand/i);expect(live.g.getHash()).toBe(hash);
        const stripped=history(live);expect(()=>{cold=startVehicleDemand(v,stripped);cold.b.step(t);}).toThrow(/active stock campaign paid AI team demand/i);
    }finally{cold?.b.dispose();live.b.dispose();}}
},90000);
test("settled genuine vehicle demand supports exact normal cold checkpoint, no duplicate birth or fee",()=>{
    const v:VehicleDemandVariant={scenario:"settled"},live=startVehicleDemand(v);let cold:ReturnType<typeof startVehicleDemand>|undefined;
    try{live.b.select("primary");live.b.step(240);expect(live.read()).toMatchObject({tick:240,bank:100,flags:[true,true,true],ended:false,members:[{id:7,tile:[24,24],hp:200,price:100}]});expect(pending(live.read())).toBeUndefined();const record=new Replay();record.unserialize(live.b.checkpoint(true));cold=startVehicleDemand(v,record);cold.b.step(240);expect(JSON.stringify(cold.read())).toBe(JSON.stringify(live.read()));expect(JSON.stringify(captureWorldState(cold.g))).toBe(JSON.stringify(captureWorldState(live.g)));expect(JSON.stringify(captureExtensionState(cold.g))).toBe(JSON.stringify(captureExtensionState(live.g)));expect(cold.births).toEqual(live.births);live.b.select("alternate");cold.b.select("alternate");live.b.step();cold.b.step();expect(JSON.stringify(cold.read())).toBe(JSON.stringify(live.read()));expect(live.read()).toMatchObject({ended:true,bank:100,result:{victory:true}});}
    finally{cold?.b.dispose();live.b.dispose();}
},60000);
