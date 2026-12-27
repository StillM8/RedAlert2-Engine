import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { GameApi } from "@/game/api/GameApi";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { BoxedVar } from "@/util/BoxedVar";
import { EventType } from "@/game/event/EventType";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { SuperweaponOfficer } from "@/game/ai/thirdpartbot/builtIn/bot/logic/superweapons";
import { art,rules,solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

export type Difficulty="brutal"|"normal"|"easy";
export type SpecialTable=readonly [string?,string?,string?];
export const authoredSpecialTable:SpecialTable=["400,10,10","10,400,10","10,10,400"];

/** The real production officer runs its normal readiness/difficulty poll
 * on an actual authored game through GameApi, not a mock target scorer.
 * Its actual activation action goes through the ordinary queued action
 * path with a real provider, charge, storm/cloud impact and building HP. */
export function startNpatchAiSpecialTargetScenario(
    edition:NpatchEdition,difficulty:Difficulty="normal",
    powerSelector?:number,guardSelector?:number,table:SpecialTable=authoredSpecialTable,
    sameBucket=false,
) {
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
FlightLevel=400
LightningDeferment=0
LightningDamage=31
LightningStormDuration=1
LightningWarhead=STORMWH
LightningHitDelay=1
LightningScatterDelay=0
LightningCellSpread=0
${table.map((v,i)=>v===undefined?"":"AIIonCannonSpecial"+["One","Two","Three"][i]+"Value="+v).join("\n")}
[AudioVisual]
WeatherConClouds=TESTCLOUD
[Animations]
0=TESTCLOUD
[Warheads]
1=STORMWH
[STORMWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0
AffectsAllies=no
AffectsOwner=no
[BuildingTypes]
1=STORMCTRL
2=POWERHOUSE
3=GUARDHOUSE
[STORMCTRL]
Strength=1000
Cost=500
Owner=Indigo,Ochre
Power=100
Powered=no
Sight=28
SuperWeapon=TESTSTORM
[POWERHOUSE]
Strength=1000
Cost=1000
Armor=steel
Owner=Indigo,Ochre
Power=200
${powerSelector===undefined?"":"AISWTargetingSpecialValue="+powerSelector}
[GUARDHOUSE]
Strength=1000
Cost=1000
Armor=steel
Owner=Indigo,Ochre
IsBaseDefense=yes
${guardSelector===undefined?"":"AISWTargetingSpecialValue="+guardSelector}
[VAN]
Cost=100
CanPassiveAquire=no
[SuperWeaponTypes]
2=TESTSTORM
[TESTSTORM]
Type=LightningStorm
IsPowered=no
RechargeTime=0.05
[Clear]
Amphibious=100%
Track=100%
Wheel=100%
`));
    graphics.mergeWith(new IniFile("[STORMCTRL]\nFoundation=1x1\n[POWERHOUSE]\nFoundation=1x1\n[GUARDHOUSE]\nFoundation=1x1\n[TESTCLOUD]\nRate=900\nStart=0\nEnd=1\n"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored AI special superweapon scoring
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
0=Blue,STORMCTRL,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,POWERHOUSE,256,22,22,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,GUARDHOUSE,256,${sameBucket?"23,22":"29,22"},0,None,0,0,1,Guard,0,0,0,0,0
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Authored special scoring,local.ini,standard,yes"),()=>cfg);
    const humans=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:true,humanPlayers:humans,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",edition,"none");
    const local=game.getPlayerByName("Blue");
    game.init(local);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,local.name);
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(){}});turns.init();
    const actions=new ActionsApi(game as any,factory,queue,local);
    const api=new GameApi(game,true);
    const objs=game.world.getAllObjects() as any[];
    const power=objs.find(o=>o.name==="POWERHOUSE"),guard=objs.find(o=>o.name==="GUARDHOUSE");
    const provider=objs.find(o=>o.name==="STORMCTRL");
    if(!power||!guard||!provider)throw Error("Missing AI value scenario");
    const launches:any[]=[],strikes:any[]=[],decisions:string[]=[];
    game.events.subscribe(EventType.SuperWeaponActivate,(e:any)=>{
        if(e.owner===local)launches.push({tick:game.currentTick,weapon:e.rules?.name,tile:[e.atTile.rx,e.atTile.ry]});
    });
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{
        if(e.sourcePlayer===local&&e.isLightningStrike)strikes.push({tick:game.currentTick,
            warhead:e.target.rules.name,tile:[e.centerTile.rx,e.centerTile.ry]});
    });
    const officer=new SuperweaponOfficer({difficultyId:difficulty} as any);
    const context={game:api,player:{name:local.name,actions},matchAwareness:{}} as any;
    const missions={getMissions:()=>[]} as any;
    let run=false;
    return {
        read:()=>({tick:game.currentTick,power:{id:power.id,hp:power.healthTrait.getHitPoints(),tile:[power.tile.rx,power.tile.ry]},
            guard:{id:guard.id,hp:guard.healthTrait.getHitPoints(),tile:[guard.tile.rx,guard.tile.ry]},
            visible:api.getVisibleUnits(local.name,"enemy"),launches:launches.slice(),strikes:strikes.slice(),decisions:decisions.slice(),
            superweapon:api.getAllSuperWeaponData().map(s=>({name:s.name,status:s.status,index:s.index,type:s.type})),
        }),
        runOfficer:()=>{run=true;},
        step:()=>{
            if(run&&!launches.length)officer.onAiUpdate(context,missions,message=>decisions.push(message));
            turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        },
        dispose(){turns.dispose();game.dispose();}
    };
}
