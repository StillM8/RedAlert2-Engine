import {expect,test} from "bun:test";
import {EngineType} from "@/engine/EngineType";
import {GAME_PROFILES} from "@/engine/GameProfile";
import {startBranchingCampaign as start,routes} from "@/test/helpers/BranchingCampaign";
import {outcomeIdentityMap} from "@/test/helpers/CampaignOutcomeIdentity";
import type {Replay} from "@/network/gamestate/Replay";
const stock={id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge} as const;
type Target="Lead"|"Support"|"Guard";
type Scope="stock"|"unmounted"|"ra2"|"mo"|"mod"|"phobos"|"npatch";
function mission(kind:1|2,target:Target,hold=false,scope:Scope="stock",resume?:Replay,viewer=false){
 const p=scope==="unmounted"?undefined:scope==="ra2"?{edition:"none" as const,yrAreaArmorProfile:{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2}}:scope==="mo"?{edition:"none" as const,yrAreaArmorProfile:{...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge}}:scope==="mod"?{edition:"none" as const,yrAreaArmorProfile:{...stock,activeMod:"authored-mod"}}:{edition:scope==="phobos"?"0.4.0.2" as const:"none" as const,npatchEdition:scope==="npatch"?"extended-169" as const:"none" as const,yrAreaArmorProfile:stock};
 return start(resume,undefined,kind,s=>outcomeIdentityMap(s,target,hold),p,true,viewer,"Guard");
}
function row(m:ReturnType<typeof mission>){const g=m.game,r=g.campaignResult,p=g.pendingCampaignOutcome;return {tick:g.currentTick,hash:g.getHash(),rng:g.prng.getHash(),status:m.status(),house:r?.houseName??null,slot:r?.house?.playerListIndex??null,outcome:r?.outcome??null,hold:g.triggers.getAllowWinHoldCount(g.getSoloCampaignHuman()),pending:p?[p.kind,p.house?.playerListIndex,p.nativeHumanTypeMatch??null]:null};}
for(const kind of [1,2] as const)test(`selected stock YR authored Action ${kind} on different allied Support house uses exact native human identity`,()=>{
 const m=mission(kind,"Support");try{const g=m.game,lead=g.getSoloCampaignHuman(),support=g.getPlayerByHouseName("Support");expect(lead.houseName).toBe("Lead");expect(lead.name).toBe("Guard");expect(g.alliances.areAllied(lead,support)).toBe(true);expect(lead!==support).toBe(true);
 m.select("primary");for(let i=0;i<200&&!m.status().ended;i++)m.step();const final=row(m);console.log("YR_STOCK_TRIGGER_OUTCOME_ACTUAL",JSON.stringify({kind,target:"Support",final,local:lead.houseName,allied:true,actions:m.replay.actionRecords.map(r=>[r.tick,r.actionType])}));
 expect(final.status).toMatchObject({ended:true,victory:kind===2,next:routes.primary});expect(final.house).toBe("Support");expect(final.slot).toBe(2);expect(final.outcome).toBe(kind===1?"win":"lose");
 }finally{m.dispose();}
});

import {resolveYrStockTriggerOutcomePolicy,YR_STOCK_TRIGGER_OUTCOME_POLICY} from "@/game/rules/YrStockTriggerOutcomePolicy";
import {Replay as ReplayRecord} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
function advanceToEnd(m:ReturnType<typeof mission>){for(let i=0;i<220&&!m.status().ended;i++)m.step();const r=row(m);expect(r.status.ended).toBe(true);return r;}
for(const kind of [1,2] as const)for(const target of ["Lead","Guard"] as const)test(`stock ordinary Action ${kind} own/hostile ${target} remains unchanged`,()=>{
 const m=mission(kind,target);try{m.select("primary");const r=advanceToEnd(m);expect(r.status.victory).toBe(target==="Lead"?kind===1:kind===2);expect(r.slot).toBe(target==="Lead"?0:1);expect(r.house).toBe(target);}finally{m.dispose();}
});
for(const scope of ["unmounted","ra2","mo","mod","phobos","npatch"] as const)for(const kind of [1,2] as const)test(`${scope} Action ${kind} retains historical allied semantics`,()=>{
 const m=mission(kind,"Support",false,scope);try{expect(m.game.rules.yrStockTriggerOutcomePolicy).toBe("legacy");m.select("primary");if(scope==="phobos"){m.step(220);const r=row(m);expect(r.status.ended).toBe(false);expect(r.house).toBeNull();}else{const r=advanceToEnd(m);expect(r.status.victory).toBe(kind===1);expect(r.house).toBe("Support");}}finally{m.dispose();}
});
for(const [kind,target,hold,result,expectedPending] of [[1,"Support",true,false,false],[2,"Support",true,true,true],[1,"Lead",true,true,true],[2,"Guard",true,true,true],[2,"Lead",true,false,false]] as const)test(`actual authored ${kind}/${target}/hold preserves human-only AllowWin and strict cold/viewer outcomes`,()=>{
 const m=mission(kind,target,hold);let cold:ReturnType<typeof mission>|undefined,viewer:ReturnType<typeof mission>|undefined,pendingCold:ReturnType<typeof mission>|undefined,play:ReplayTurnManager|undefined;
 try{
 expect(m.game.rules.yrStockTriggerOutcomePolicy).toBe(YR_STOCK_TRIGGER_OUTCOME_POLICY);expect(row(m).hold).toBe(1);m.step(3);m.select("alternate");m.step(20);
 const save=new ReplayRecord();save.unserialize(m.checkpoint(true));cold=mission(kind,target,hold,"stock",save);cold.step(save.finishedTick!);expect(row(cold)).toEqual(row(m));expect(captureWorldState(cold.game)).toEqual(captureWorldState(m.game));expect(captureExtensionState(cold.game)).toEqual(captureExtensionState(m.game));
 const trajectory=[row(m)];for(let i=0;i<200&&!m.status().ended;i++){
  m.step();cold.step();expect(row(cold)).toEqual(row(m));trajectory.push(row(m));
  if(pendingCold){pendingCold.step();expect(row(pendingCold)).toEqual(row(m));}
  else if(m.game.pendingCampaignOutcome){const pendingSave=new ReplayRecord();pendingSave.unserialize(m.checkpoint(true));pendingCold=mission(kind,target,hold,"stock",pendingSave);pendingCold.step(pendingSave.finishedTick!);expect(row(pendingCold)).toEqual(row(m));expect(captureWorldState(pendingCold.game)).toEqual(captureWorldState(m.game));}
 }
 const final=row(m);expect(final.status).toMatchObject({ended:true,victory:result,next:routes.alternate});expect(final.house).toBe(target);
 const pending=trajectory.find(r=>r.pending);expect(!!pending).toBe(expectedPending);if(expectedPending){expect(pending?.pending).toEqual([kind===1?"win":"lose",final.slot,target==="Lead"]);expect(pending?.hold).toBe(1);expect(final.hold).toBe(0);}else expect(final.hold).toBe(1);
 viewer=mission(kind,target,hold,"stock",undefined,true);const complete=new ReplayRecord();complete.unserialize(m.checkpoint(true));expect(complete.actionRecords.map(r=>[r.tick,r.actionType])).toEqual([[3,16]]);const factory=new ActionFactory();new ActionFactoryReg().register(factory,viewer.game,undefined);play=new ReplayTurnManager(viewer.game,complete,factory);play.init();
 const observed=[];for(let i=0;i<=complete.finishedTick!+1&&!play.isFinished();i++){play.doGameTurn(0);if(viewer.game.currentTick>=save.finishedTick!&&!play.isFinished())observed.push(row(viewer));if(play.getErrorState())break;}
 expect(play.isFinished()).toBe(true);expect(viewer.game.localPlayer).toBeUndefined();expect(observed).toEqual(trajectory);expect(row(viewer)).toEqual(final);
 console.log("YR_STOCK_TRIGGER_HOLD_ACTUAL",JSON.stringify({kind,target,pending,final,rows:trajectory.length}));
 }finally{play?.dispose();viewer?.dispose();pendingCold?.dispose();cold?.dispose();m.dispose();}
});
for(const kind of [1,2] as const)test(`native raw country type 1 on distinct allied Support (not map slot 2) ${kind}`,()=>{
 const m=start(undefined,undefined,kind,s=>outcomeIdentityMap(s,"Support",false).replace("[Guard]\nCountry=Ochre","[Guard]\nCountry=Indigo").replace(/^(VICTORY=1,[12],0,)Support,/m,(_,lead)=>lead+"1,"),{edition:"none",yrAreaArmorProfile:stock},true,false,"Guard");
 try{expect(m.game.getSoloCampaignHuman().country.id).toBe("Indigo");expect(m.game.getPlayerByHouseName("Support").country.id).toBe("Ochre");m.select("primary");const r=advanceToEnd(m);console.log("YR_NATIVE_RAW_COUNTRY_ACTUAL",JSON.stringify({kind,r}));expect(r.status.victory).toBe(kind===2);expect(r.slot).toBe(2);expect(r.house).toBe("Support");}finally{m.dispose();}
});
for(const kind of [1,2] as const)test(`native named adapter same-country distinct hostile map house ${kind} follows human type`,()=>{
 const m=start(undefined,undefined,kind,s=>outcomeIdentityMap(s,"Support",false).replace("[Support]\nCountry=Ochre","[Support]\nCountry=Indigo").replace("\nAllies=Support","").replace("\nAllies=Lead",""),{edition:"none",yrAreaArmorProfile:stock},true,false,"Guard");
 try{const human=m.game.getSoloCampaignHuman(),support=m.game.getPlayerByHouseName("Support");expect(human!==support).toBe(true);expect(human.country.id).toBe(support.country.id);expect(m.game.alliances.areAllied(human,support)).toBe(false);m.select("primary");const r=advanceToEnd(m);expect(r.status.victory).toBe(kind===1);expect(r.house).toBe("Support");}finally{m.dispose();}
});
for(const kind of [1,2] as const)test(`raw nonhuman HouseType shared by two map houses ${kind} is not a fabricated target slot`,()=>{
 const m=start(undefined,undefined,kind,s=>outcomeIdentityMap(s,"Support",false).replace(/^(VICTORY=1,[12],0,)Support,/m,(_,lead)=>lead+"1,"),{edition:"none",yrAreaArmorProfile:stock},true,false,"Guard");
 try{m.select("primary");const r=advanceToEnd(m);expect(r.status.victory).toBe(kind===2);expect(r.slot).toBeNull();expect(r.house).toBeNull();}finally{m.dispose();}
});
for(const kind of [1,2] as const)test(`native action country not trigger owning house ${kind}`,()=>{
 const m=start(undefined,undefined,kind,s=>outcomeIdentityMap(s,"Lead",false).replace("VICTORY=Lead,<none>","VICTORY=Guard,<none>"),{edition:"none",yrAreaArmorProfile:stock},true,false,"Guard");
 try{m.select("primary");const r=advanceToEnd(m);expect(r.status.victory).toBe(kind===1);expect(r.house).toBe("Lead");}finally{m.dispose();}
});
test("ordinary stock exact house option never reinterprets a generic game.win target as a trigger",()=>{
 const m=mission(1,"Support");try{const ally=m.game.getPlayerByHouseName("Support");m.game.win(ally);expect(row(m).status.victory).toBe(true);expect(row(m).house).toBe("Support");}finally{m.dispose();}
});
test("policy selection exists only for explicitly mounted stock YR legacy",()=>{
 expect(resolveYrStockTriggerOutcomePolicy(stock,"legacy","none","none")).toBe(YR_STOCK_TRIGGER_OUTCOME_POLICY);
 for(const p of [undefined,{...stock,activeMod:"named"},{...stock,activeMod:""},{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},{...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge},{...stock,extensionRuntime:"ares" as const}])expect(resolveYrStockTriggerOutcomePolicy(p,"legacy","none","none")).toBe("legacy");
 expect(resolveYrStockTriggerOutcomePolicy(stock,"legacy","extended-169","none")).toBe("legacy");expect(resolveYrStockTriggerOutcomePolicy(stock,"legacy","none","0.4.0.2")).toBe("legacy");expect(resolveYrStockTriggerOutcomePolicy(stock,"ares-skirmish-choice","none","none")).toBe("legacy");
});

import {rawStockCountryOutcomeMap} from "@/test/helpers/YrStockTriggerOutcomeMap";
import {stockYrTriggerOutcomeWitness,stockYrTriggerCountryTypes} from "@/game/rules/YrStockTriggerOutcomePolicy";
import {IniFile} from "@/data/IniFile";
for(const kind of [1,2] as const)test(`raw native country 1 not allied wrong numeric alias ${kind}`,()=>{
 const m=start(undefined,undefined,kind,s=>rawStockCountryOutcomeMap(s),{edition:"none",yrAreaArmorProfile:stock},true,false,"Guard");
 try{const g=m.game,h=g.getSoloCampaignHuman(),support=g.getPlayerByHouseName("Support"),guard=g.getPlayerByHouseName("Guard");expect(g.alliances.areAllied(h,guard)).toBe(true);expect(g.alliances.areAllied(h,support)).toBe(false);expect(stockYrTriggerOutcomeWitness(g,1)).toMatchObject({humanTypeMatch:false,target:support});m.select("primary");const r=advanceToEnd(m);console.log("YR_RAW_DECOY_ACTUAL",JSON.stringify({kind,r}));expect(r.status.victory).toBe(kind===2);expect(r.slot).toBe(2);expect(r.house).toBe("Support");}finally{m.dispose();}
});
for(const kind of [1,2] as const)test(`raw neutral type remains on unchanged historical path ${kind}`,()=>{
 const m=start(undefined,undefined,kind,s=>outcomeIdentityMap(s,"Support",false).replace(/^(VICTORY=1,[12],0,)Support,/m,(_,prefix)=>prefix+"2,"),{edition:"none",yrAreaArmorProfile:stock},true,false,"Guard");
 try{expect(stockYrTriggerOutcomeWitness(m.game,2)).toBeUndefined();m.select("primary");const r=advanceToEnd(m);expect(r.status.victory).toBe(kind===2);expect(r.house).toBe("@@NEUTRAL@@");expect(r.slot).toBe(3);}finally{m.dispose();}
});
test("type order witness rejects later replacement, append, sparse or ambiguous registry",()=>{
 const b=new IniFile("[Countries]\n0=Alpha\n1=Beta\n");expect(stockYrTriggerCountryTypes(b,b.clone())).toEqual(["alpha","beta"]);
 for(const text of ["[Countries]\n0=Beta\n1=Alpha\n","[Countries]\n0=Alpha\n1=Beta\n2=Extra\n","[Countries]\n0=Alpha\n2=Beta\n","[Countries]\n0=Alpha\n1=alpha\n"])expect(stockYrTriggerCountryTypes(b,new IniFile(text))).toBeUndefined();
 const m=start(undefined,undefined,1,s=>outcomeIdentityMap(s,"Support",false)+"\n[Countries]\n3=Extra\n[Extra]\nSide=Nod\n",{edition:"none",yrAreaArmorProfile:stock},true,false,"Guard");
 try{expect(m.game.rules.stockYrTriggerCountryTypes).toBeUndefined();expect(stockYrTriggerOutcomeWitness(m.game,"Support")).toBeUndefined();m.select("primary");expect(advanceToEnd(m).status.victory).toBe(true);}finally{m.dispose();}
});
test("raw shared nonhuman Country keeps actual human AllowWin, no false map target across strict pending replay",()=>{
 const launch=(resume?:Replay,viewer=false)=>start(resume,undefined,2,s=>outcomeIdentityMap(s,"Support",true).replace(/^(VICTORY=1,2,0,)Support,/m,(_,prefix)=>prefix+"1,"),{edition:"none",yrAreaArmorProfile:stock},true,viewer,"Guard");
 const m=launch();let cold:ReturnType<typeof launch>|undefined;try{m.select("primary");for(let i=0;i<150&&!m.game.pendingCampaignOutcome&&!m.status().ended;i++)m.step();const at=row(m);expect(at.pending).toEqual(["lose",undefined,false]);expect(at.hold).toBe(1);expect(at.status.ended).toBe(false);
 const r=new ReplayRecord();r.unserialize(m.checkpoint(true));cold=launch(r);cold.step(r.finishedTick!);expect(row(cold)).toEqual(at);while(!m.status().ended&&m.game.currentTick<220){m.step();cold.step();expect(row(cold)).toEqual(row(m));}expect(row(m).status.victory).toBe(true);expect(row(m).house).toBeNull();expect(row(m).slot).toBeNull();
 }finally{cold?.dispose();m.dispose();}
});
