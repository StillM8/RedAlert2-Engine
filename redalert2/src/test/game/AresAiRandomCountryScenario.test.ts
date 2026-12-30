import {expect,test} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {GameOptRandomGen} from "@/game/gameopts/GameOptRandomGen";
import {RANDOM_COUNTRY_ID,OBS_COUNTRY_ID,RANDOM_START_POS,OBS_COLOR_ID,OBS_TEAM_ID} from "@/game/gameopts/constants";
import {AiDifficulty} from "@/game/gameopts/GameOpts";
import {Prng} from "@/game/Prng";
import {Rules} from "@/game/rules/Rules";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {BoxedVar} from "@/util/BoxedVar";
import {rules,art,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";

const SEED=71,STAMP=1;
const random=RANDOM_COUNTRY_ID;
type Scenario={name:string;indigo:string;ochre:string;human?:number;ai?:number;expectedHuman:string;expectedAi:string;observer?:boolean};
const commonHuman="RandomSelectionWeight=7",otherHuman="RandomSelectionWeight=0";
const authoredSplit=[
    commonHuman+"\nAIRandomSelectionWeight=0",
    otherHuman+"\nairandomselectionweight=3",
] as const;
const scenarios:Scenario[]=[
    {name:"independent-positive-and-zero",indigo:authoredSplit[0],ochre:authoredSplit[1],expectedHuman:"Indigo",expectedAi:"Ochre"},
    {name:"explicit-human-and-ai-unchanged",indigo:authoredSplit[0],ochre:authoredSplit[1],human:1,ai:0,expectedHuman:"Ochre",expectedAi:"Indigo",observer:true},
    {name:"omitted-inherits-human",indigo:commonHuman,ochre:otherHuman,expectedHuman:"Indigo",expectedAi:"Indigo"},
    {name:"zero-only-on-other-side",indigo:commonHuman,ochre:otherHuman+"\nAIRandomSelectionWeight=0",expectedHuman:"Indigo",expectedAi:"Indigo"},
    {name:"absent-ai-default-still-contributes",indigo:commonHuman+"\nAIRandomSelectionWeight=0",ochre:"RandomSelectionWeight=8",expectedHuman:"Ochre",expectedAi:"Ochre",human:1},
    ...["", "bad", "-1", "1.5", "1e2", "2147483648", "50%", "yes"].map(v=>({
        name:"unsupported-"+(v||"empty"),indigo:commonHuman+"\nAIRandomSelectionWeight="+v,ochre:otherHuman,
        expectedHuman:"Indigo",expectedAi:"Indigo",
    })),
    {name:"repeated-array-held",indigo:commonHuman+"\nAIRandomSelectionWeight[]=0\nAIRandomSelectionWeight[]=2",ochre:otherHuman,expectedHuman:"Indigo",expectedAi:"Indigo"},
];
function config(indigo:string,ochre:string){
    return rules.clone().mergeWith(new IniFile(`[General]
Degrade.Enabled=no
[Indigo]
ListIndex=100
${indigo}
[Ochre]
ListIndex=200
${ochre}
[Civilian]
Multiplay=yes
RandomSelectionWeight=999
AIRandomSelectionWeight=2147483647
[Countries]
3=Hidden
[Hidden]
Side=GDI
Multiplay=yes
ListIndex=-1
RandomSelectionWeight=999
AIRandomSelectionWeight=2147483647
[Sides]
GDI=Indigo,Hidden`));
}
function run(s:Pick<Scenario,"indigo"|"ochre"|"human"|"ai"|"observer">){
    const cfg=config(s.indigo,s.ochre);
    const map=new MapFile().fromString(`[Basic]
Name=Authored independent AI country selection
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=26026
[Structures]
0=Blue,DEPOT,256,20,22,0,None,0,0,1,Guard,0,0,0,0,0
1=Spawn2,DEPOT,256,28,24,0,None,0,0,1,Guard,0,0,0,0,0`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Capture,local.ini,standard,yes"),()=>cfg);
    const humanPlayers=[{name:"Blue",countryId:s.human??random,colorId:0,startPos:0,teamId:0}];
    if(s.observer)humanPlayers.push({name:"Watcher",countryId:OBS_COUNTRY_ID,colorId:OBS_COLOR_ID,startPos:RANDOM_START_POS,teamId:OBS_TEAM_ID});
    const aiSlot={countryId:s.ai??random,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Easy};
    const opts={gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:s.observer?3:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[aiSlot]};
    const game=GameFactory.create(map as any,terrain,cfg,art.clone(),new IniFile(),new IniFile(),[],SEED,STAMP,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy","none","none");
    try {
        const human=game.getPlayerByName("Blue"),bot=game.getPlayerByName(game.getAiPlayerName(aiSlot));
        // Read the identities that the real GameFactory actually resolved.
        // These are neither fixture-replaced RNGs nor manually assigned countries.
        game.init(human);game.start();
        const turns=new SoloPlayTurnManager(game,human,new ActionQueue(),undefined,{recordActions(){}});turns.init();
        try {
            const read=()=>({human:human.country.id,ai:bot.country.id,roles:[human.isAi,bot.isAi],ownerDepots:[human,bot].map(p=>p.getOwnedObjects().filter(o=>o.name==="DEPOT"&&o.isSpawned).length),count:game.getCombatants().length,tick:game.currentTick});
            const before=read();
            if(!turns.doGameTurn(game.currentTick*turns.getTurnMillis()))throw Error("Actual authored ordinary country-selection turn refused");
            const after=read();
            const observer=s.observer?game.getPlayerByName("Watcher"):undefined;
            return {before,after,observer:observer?{isObserver:observer.isObserver,hasCountry:!!observer.country}:null,
                catalog:game.rules.getMultiplayerCountries().map(c=>c.id),inputSlots:[humanPlayers[0].countryId,aiSlot.countryId]};
        }finally{turns.dispose();}
    }finally{game.dispose();}
}
for(const s of scenarios)test("Ares ordinary actual random-country "+s.name,()=>{
    const row=run(s);
    expect(row.catalog).toEqual(["Indigo","Ochre"]);
    expect([row.before.human,row.before.ai]).toEqual([s.expectedHuman,s.expectedAi]);
    expect(row.before.roles).toEqual([false,true]);
    expect(row.before.ownerDepots).toEqual([1,1]);
    expect(row.before.count).toBe(2);
    expect(row.after.tick).toBeGreaterThan(row.before.tick);
    expect([row.after.human,row.after.ai]).toEqual([s.expectedHuman,s.expectedAi]);
    expect(row.after.roles).toEqual([false,true]);
    expect(row.inputSlots).toEqual([s.human??random,s.ai??random]);
    expect(row.observer).toEqual(s.observer?{isObserver:true,hasCountry:false}:null);
    console.log("ARES_AI_RANDOM_COUNTRY "+JSON.stringify({scenario:s.name,row}));
},30000);

test("Ares ordinary actual all-zero AI pool retains existing selectable-uniform fallback",()=>{
    const zeroHuman=run({indigo:"RandomSelectionWeight=0",ochre:"RandomSelectionWeight=0"});
    const aiZero=run({indigo:commonHuman+"\nAIRandomSelectionWeight=0",ochre:otherHuman+"\nAIRandomSelectionWeight=0"});
    // Both reference draws are uniform when untagged legacy human weights
    // are all zero. Same second raw draw in candidate, not a new draw.
    const ref=Prng.factory(SEED,STAMP);
    const first=ref.generateRandomInt(1,2),second=ref.generateRandomInt(1,2);
    expect([zeroHuman.before.human,zeroHuman.before.ai]).toEqual([["Indigo","Ochre"][first-1],["Indigo","Ochre"][second-1]]);
    expect(aiZero.before.human).toBe("Indigo");
    expect(aiZero.before.ai).toBe(zeroHuman.before.ai);
    expect(aiZero.before.ownerDepots).toEqual([1,1]);
    expect(aiZero.catalog).toEqual(["Indigo","Ochre"]);
    console.log("ARES_AI_RANDOM_COUNTRY "+JSON.stringify({scenario:"all-zero-ai",zeroHuman,aiZero}));
},30000);

test("Ares authored country generator keeps exact raw PRNG draw state/order and skips fixed and observing slots",()=>{
    const cfg=config(...authoredSplit),runtimeRules=new Rules(cfg);
    const human1={countryId:random},human2={countryId:random},bot1={countryId:random},bot2={countryId:random};
    const fixed={countryId:1},observer={countryId:OBS_COUNTRY_ID},fixedAi={countryId:0};
    const roles={humanPlayers:[human1,observer,undefined,fixed,human2],aiPlayers:[bot1,null,fixedAi,bot2]};
    const actual=Prng.factory(SEED,STAMP),oracle=Prng.factory(SEED,STAMP);
    const mapped=new GameOptRandomGen(actual).generateCountries(roles,runtimeRules);
    for(const total of [7,7,3,3])oracle.generateRandomInt(1,total);
    expect([...mapped.keys()]).toEqual([human1,human2,bot1,bot2]);
    expect([...mapped.values()]).toEqual([0,0,1,1]);
    expect(mapped.has(fixed)).toBe(false);expect(mapped.has(observer)).toBe(false);expect(mapped.has(fixedAi)).toBe(false);
    expect(actual.captureState()).toEqual(oracle.captureState());
});

test("Ares actual Rules distinguish explicit valid AI weight from malformed and held inheritance",()=>{
    const valid=new Rules(config(commonHuman+"\naiRANDOMSelectionWEIGHT=0",otherHuman+"\nAIRandomSelectionWeight=2147483647"));
    expect(valid.getCountry("Indigo").aiRandomSelectionWeight).toBe(0);
    expect(valid.getCountry("Ochre").aiRandomSelectionWeight).toBe(2147483647);
    expect(valid.getCountry("Indigo").randomSelectionWeight).toBe(7);
    for(const tag of ["", "AIRandomSelectionWeight=", "AIRandomSelectionWeight=bad","AIRandomSelectionWeight=-1",
        "AIRandomSelectionWeight=1.5","AIRandomSelectionWeight=1e2","AIRandomSelectionWeight=2147483648",
        "AIRandomSelectionWeight=50%","AIRandomSelectionWeight=yes","AIRandomSelectionWeight[]=0\nAIRandomSelectionWeight[]=2",
        "$Inherits=Ochre\nAIRandomSelectionWeight=0"]){
        const candidate=new Rules(config(commonHuman+"\n"+tag,otherHuman+"\nAIRandomSelectionWeight=3"));
        expect(candidate.getCountry("Indigo").aiRandomSelectionWeight).toBeUndefined();
        expect(candidate.getCountry("Indigo").randomSelectionWeight).toBe(7);
    }
});
