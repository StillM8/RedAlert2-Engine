import { expect, test } from "bun:test";
import { EngineType } from "@/engine/EngineType";
import { GAME_PROFILES } from "@/engine/GameProfile";
import { resolveYrStockCampaignAiCreditsPolicy,YR_STOCK_CAMPAIGN_AI_CREDITS_POLICY } from "@/game/rules/YrStockCampaignAiCredits";
import { runCreditDemand,type Variant } from "../helpers/YrStockCampaignAiCreditScenario";
const stock={id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge} as const;
test("only mounted stock YR legacy selects the AI campaign house initial-credit units policy",()=>{
    expect(resolveYrStockCampaignAiCreditsPolicy(stock,"legacy","none","none")).toBe(YR_STOCK_CAMPAIGN_AI_CREDITS_POLICY);
    for(const p of [undefined,{...stock,activeMod:"named"},{...stock,activeMod:""},{...stock,activeEngine:EngineType.RedAlert2},
        {...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},{...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge},{...stock,extensionRuntime:"ares" as const}])
        expect(resolveYrStockCampaignAiCreditsPolicy(p,"legacy","none","none")).toBe("legacy");
    expect(resolveYrStockCampaignAiCreditsPolicy(stock,"legacy","extended-169","none")).toBe("legacy");
    expect(resolveYrStockCampaignAiCreditsPolicy(stock,"legacy","none","0.4.0.2")).toBe("legacy");
    expect(resolveYrStockCampaignAiCreditsPolicy(stock,"ares-skirmish-choice","none","none")).toBe("legacy");
});
test("actual ordinary AI house raw Credits=2 initializes at 200, real native-unit cash trigger and spy contact transfer 100 without changing human start/production",()=>{
    const r=runCreditDemand({mode:"credit",credits:"2"},120);
    expect(r.initial).toMatchObject({human:10,ai:200,raw:2,mapSection:"2",isAi:true,aiEnabled:false,humanEnabled:false,available:false,canPay:true,factory:"BARRACK",price:100,cash:false});
    expect(r.rows.find(s=>s.started)).toMatchObject({ai:200,aiEnabled:true,humanEnabled:false,available:true,canPay:true});
    expect(r.rows.some(s=>s.cash&&s.ai===200)).toBe(true);
    expect(r.infiltrations).toEqual([{tick:75,target:"VAULT",owner:"Guard",credits:[110,100]}]);
    expect(r.final).toMatchObject({human:110,ai:100,raw:2,mapSection:"2",cash:true,aiEnabled:true,humanEnabled:false});
    expect(r.records.map(a=>a[2])).toEqual([16,8,9]);expect(r.births).toEqual([]);
    expect(runCreditDemand({mode:"credit",credits:"2"},120)).toEqual(r);
},60000);
test("AI credit prerequisite now funds the independently qualified default-group demand without globally enabling production",()=>{
    const demand=runCreditDemand({mode:"demand",credits:"2"},320);
    expect(demand.final).toMatchObject({tick:123,ai:100,human:10,aiEnabled:true,humanEnabled:false,available:true,canPay:true,bots:0,arrived:true,ended:true,ranges:[[7,24,24,100]],members:[],queue:{status:0,items:[]}});
    expect(demand.births).toEqual([{tick:63,owner:"Guard",id:7,name:"RANGER",paid:true,price:100,hp:100}]);expect(demand.final.team).toEqual({version:1,teams:[]});
    const noStart=runCreditDemand({mode:"no-start",credits:"2"},120);
    expect(noStart.final).toMatchObject({ai:200,aiEnabled:false,humanEnabled:false,available:false,bots:0,arrived:false,queue:{status:0,items:[]}});expect(noStart.final.team.pendingPaidAiDemand?.phase).toBe("waiting");expect(noStart.births).toEqual([]);
    const noDemand=runCreditDemand({mode:"no-demand",credits:"2"},120);
    expect(noDemand.final).toMatchObject({ai:200,aiEnabled:true,humanEnabled:false,queue:{status:0,items:[]}});expect(noDemand.births).toEqual([]);
},60000);
for(const [mode,tick] of [["free",135],["preexisting",86]] as const)test(`ordinary already-supported ${mode} team path remains free, arrives and completes real mission`,()=>{
    const r=runCreditDemand({mode,credits:"1000"},320);
    expect(r.final).toMatchObject({tick,ai:100000,human:10,ended:true,arrived:true,members:[]});expect(r.final.ranges).toEqual([[7,24,24,100]]);expect(r.births).toEqual([]);
},60000);
for(const profile of ["legacy","mod","ra2","npatch","phobos","mo"] as const)test(`held profile ${profile} preserves raw AI bank and ordinary theft`,()=>{
    const r=runCreditDemand({mode:"credit",credits:"2",profile},100);
    expect(r.initial.ai).toBe(2);expect(r.initial.raw).toBe(2);expect(r.final).toMatchObject({ai:1,human:11,cash:false});expect(r.infiltrations).toHaveLength(1);
},60000);
const cases:[string,Partial<Variant>,number][]=[
    ["zero",{credits:"0"},0],["max signed bound",{credits:"21474836"},2147483600],["over signed bound",{credits:"21474837"},21474837],
    ["leading zero",{credits:"02"},2],["explicit plus",{credits:"+2"},2],["exponent",{credits:"2e0"},2],["percentage",{credits:"2%"},.02],
    ["fraction",{credits:"2.5"},2.5],["invalid",{credits:"2junk"},0],["absent",{},0],
    ["player-controlled map house",{credits:"2",playerControl:true},2],["multiplayer-marked map",{credits:"2",mpMap:true},2],
    ["noncanonical country index",{credits:"2",aliasCountry:true},2],["inferred map-only campaign",{credits:"2",noCampaignOpts:true},2],
    ["missing explicit roster",{credits:"2",roster:false},2],["non-solo",{credits:"2",solo:false},2],
];
for(const [label,v,expected] of cases)test(`initial AI house credits ${label} is bounded and does not touch the human or later ledger`,()=>{
    const r=runCreditDemand({mode:"no-demand",...v},12);expect(r.initial.ai).toBe(expected);expect(r.final.ai).toBe(expected);expect(r.initial.human).toBe(10);expect(r.final.human).toBe(10);
},60000);
test("negative authored credits retain existing refusal instead of coercion",()=>{
    expect(()=>runCreditDemand({mode:"no-demand",credits:"-1"},1)).toThrow("Can't set credits to a negative value");
});
