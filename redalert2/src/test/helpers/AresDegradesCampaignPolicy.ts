import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {EventType} from "@/game/event/EventType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {BoxedVar} from "@/util/BoxedVar";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

/** Distinct map-backed solo campaign houses. Lead and District share actual
 * Indigo country identity but can author different House Degrades values.
 * No stock/mod files, no injected power, health, credits, simulated time or
 * fabricated campaign flag. The MapFile and normal GameFactory launch own it. */
export type DegradesCampaignProbe={
    enabled?:"yes"|"no";
    indigo?:"yes"|"no";
    ochre?:"yes"|"no";
    lead?:"yes"|"no";
    district?:"yes"|"no";
    guard?:"yes"|"no";
};
export function runAresDegradesCampaign(o:DegradesCampaignProbe={}){
    const {enabled="yes",indigo,ochre,lead,district,guard}=o;
    const cfg=rules.clone(),ar=art.clone();
    cfg.mergeWith(new IniFile(`[General]
Degrade.Enabled=${enabled}
Degrade.AmountNormal=7
Degrade.AmountConsumer=17
Degrade.Percentage=50%
[AudioVisual]
ConditionYellow=50%
ConditionRed=25%
[DEPOT]
Owner=Indigo,Ochre
Power=-100
Degrade.Amount=0
[BuildingTypes]
1=WATCH
[WATCH]
Strength=100
Power=0
TechLevel=-1
Owner=Indigo,Ochre
[Indigo]
${indigo===undefined?"":"Degrades="+indigo}
[Ochre]
${ochre===undefined?"":"Degrades="+ochre}`));
    ar.mergeWith(new IniFile("[WATCH]\nFoundation=1x1"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored solo degradation policy
NewINIFormat=4
Player=Lead
HomeCell=99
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
1=23023
2=26026
99=19019
[Houses]
0=Lead
1=District
2=Guard
[Lead]
Country=Indigo
PlayerControl=yes
Credits=10
Color=Blue
IQ=0
${lead===undefined?"":"Degrades="+lead}
[District]
Country=Indigo
Color=Green
IQ=0
${district===undefined?"":"Degrades="+district}
[Guard]
Country=Ochre
Color=Red
IQ=0
${guard===undefined?"":"Degrades="+guard}
[Structures]
0=Lead,DEPOT,256,20,22,0,None,0,0,1,Guard,0,0,0,0,0
1=Lead,WATCH,256,19,21,0,None,0,0,1,Guard,0,0,0,0,0
2=District,DEPOT,256,23,22,0,None,0,0,1,Guard,0,0,0,0,0
3=District,WATCH,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0
4=Guard,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
5=Guard,WATCH,256,28,21,0,None,0,0,1,Guard,0,0,0,0,0`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Degrades campaign,fixture.ini,standard,yes"),()=>cfg);
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:3,shortGame:false,multiEngineer:false,cratesAppear:false,
         superWeapons:false,humanPlayers:[{name:"Local",countryId:0,colorId:0,startPos:0,teamId:0}],aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const local=game.getPlayerByHouseName("Lead");
    game.init(local);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(){}});turns.init();
    const subjects=["Lead","District","Guard"].map(name=>{
        const p=game.getPlayerByHouseName(name),watch=Array.from(p.buildings).find((b:any)=>b.name==="WATCH") as any;
        if(!watch)throw Error("Missing map-backed WATCH of "+name);
        return {name,p,watch};
    });
    const read=()=>Object.fromEntries(subjects.map(s=>[s.name,{
        name:s.p.name,house:s.p.houseName,country:s.p.country.name,houseIndex:s.p.houseIndex,
        mapHouse:s.p.mapHouse?.name??null,mapCountry:s.p.mapHouse?.country??null,
        authoredHouseDegrades:s.p.mapHouse?.section?.getString("Degrades")??"",
        authoredCountryDegrades:cfg.getSection(s.p.country.name)?.getString("Degrades")??"",
        power:s.p.powerTrait.power,drain:s.p.powerTrait.drain,low:s.p.powerTrait.isLowPower(),
        hp:s.watch.healthTrait.getHitPoints(),alive:s.watch.isSpawned&&!s.watch.isDestroyed,
        owned:s.p.getOwnedObjects(true).map((o:any)=>o.name).sort(),credits:s.p.credits,defeated:s.p.defeated,
    }]));
    const damage:{house:string,tick:number,hp:number,amount:number,source:number|null}[]=[];
    const deaths:{house:string,tick:number}[]=[];
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{
        const subject=subjects.find(s=>s.watch===e.target);
        if(subject)damage.push({house:subject.name,tick:game.currentTick,hp:subject.watch.healthTrait.getHitPoints(),
            amount:e.damageHitPoints,source:e.attacker?.obj?.id??e.attacker?.id??null});
    });
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{
        const subject=subjects.find(s=>s.watch===e.target);
        if(subject)deaths.push({house:subject.name,tick:game.currentTick});
    });
    try{
        const before=read();
        for(let i=0;i<60;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        return {actualCampaign:game.campaignMode,actualSoloCampaign:game.soloCampaignSelection,
            mapCampaign:map.isCampaign,localHouse:local.houseName,tick:game.currentTick,before,after:read(),damage,deaths};
    }finally{turns.dispose();game.dispose();}
}
