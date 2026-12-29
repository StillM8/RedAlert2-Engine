import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {GameApi} from "@/game/api/GameApi";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {BoxedVar} from "@/util/BoxedVar";
import {AiDifficulty} from "@/game/gameopts/GameOpts";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

export type CloakTargetMode="hidden"|"revealed"|"uncloaked"|"hidden-only";
export type OffensiveType="LightningStorm"|"MultiMissile";
/** The built-in AI, its actual offensive targeting officer and paid/ready
 * provider all live in this authored skirmish. The human orders a ground
 * unit into a different cell; the optional sensor really decloaks it. */
export function runAiCloakTarget(edition:NpatchEdition,weapon:OffensiveType="LightningStorm",mode:CloakTargetMode="hidden"){
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BaseUnit=STARTER
CloakDelay=0.025
LightningDeferment=0
LightningDamage=31
LightningStormDuration=1
LightningWarhead=EFFECTWH
LightningHitDelay=1
LightningScatterDelay=0
LightningCellSpread=0
[AudioVisual]
WeatherConClouds=TESTCLOUD
[Animations]
0=TESTCLOUD
[Warheads]
1=EFFECTWH
[EFFECTWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0.5
PercentAtMax=100%
AffectsAllies=no
AffectsOwner=no
[NukePayload]
Damage=31
ROF=100
Range=1
Speed=100
Projectile=TESTDELIVERY
Warhead=EFFECTWH
[TESTDELIVERY]
Inviso=yes
AG=yes
AA=yes
[BuildingTypes]
1=PROVIDER
2=SENSOR
[DEPOT]
Strength=100
Cost=100
TechLevel=-1
[PROVIDER]
Strength=1000
Cost=500
Owner=Indigo,Ochre
TechLevel=-1
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Power=100
Sight=28
SuperWeapon=PROBE
Unsellable=yes
[SENSOR]
Strength=200
Cost=100
TechLevel=-1
Owner=Indigo,Ochre
Powered=no
Sight=5
SensorArray=${mode==="revealed"?"yes":"no"}
SensorsSight=3
SensorArray.Warn=no
[VehicleTypes]
1=STARTER
[STARTER]
Strength=100
Cost=75
TechLevel=-1
Cloakable=yes
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Speed=6
ROT=8
Owner=Indigo,Ochre
CanPassiveAquire=no
[VAN]
Strength=100
Cost=4000
TechLevel=-1
Cloakable=${mode==="uncloaked"?"no":"yes"}
CanPassiveAquire=no
Speed=8
ROT=8
SpeedType=Track
Sight=4
[SuperWeaponTypes]
2=PROBE
[PROBE]
Type=${weapon}
IsPowered=no
RechargeTime=0.2
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[PROVIDER]\nFoundation=1x1\n[SENSOR]\nFoundation=1x1\n[STARTER]\nVoxel=yes\n[TESTCLOUD]\nRate=900\nStart=0\nEnd=1\n"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored AI offensive awareness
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
0=20019
1=24024
[Structures]
0=Spawn2,PROVIDER,256,24,24,0,None,0,0,1,Guard,0,0,0,0,0
1=Spawn2,SENSOR,256,28,25,0,None,0,0,1,Guard,0,0,0,0,0
${mode==="hidden-only"?"":"2=Blue,DEPOT,256,21,19,0,None,0,0,1,Guard,0,0,0,0,0"}
[Units]
0=Blue,VAN,256,29,19,0,Guard,None,0,0,0,0,0,0
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Awareness,fixture.ini,standard,yes"),()=>cfg);
    const aiPlayers=[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Brutal}];
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:2000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,
            superWeapons:true,humanPlayers:[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0}],aiPlayers} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",edition);
    const blue=game.getPlayerByName("Blue"),bot=game.getPlayerByName(game.getAiPlayerName(aiPlayers[0]));
    game.init(blue);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,blue.name);
    const turn=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});turn.init();
    const actions=new ActionsApi(game as any,factory,queue,blue),api=new GameApi(game,true);
    const high=blue.getOwnedObjects().find(o=>o.name==="VAN")!,low=blue.getOwnedObjects().find(o=>o.name==="DEPOT");
    const provider=bot.getOwnedObjects().find(o=>o.name==="PROVIDER")!;
    const cloakEvents:any[]=[],launches:any[]=[],impacts:any[]=[];
    game.events.subscribe(EventType.ObjectCloakChange,(e:any)=>{if(e.target===high)cloakEvents.push({tick:game.currentTick,cloaked:high.cloakableTrait.isCloaked(),cell:[high.tile.rx,high.tile.ry]});});
    game.events.subscribe(EventType.SuperWeaponActivate,(e:any)=>{if(e.owner===bot)launches.push({tick:game.currentTick,cell:[e.atTile.rx,e.atTile.ry],name:e.rules?.name,cloaked:!!high.cloakableTrait?.isCloaked()});});
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(e.sourcePlayer===bot)impacts.push({tick:game.currentTick,cell:[e.centerTile?.rx,e.centerTile?.ry],wh:e.target.rules.name});});
    const hp=()=>[high.healthTrait.getHitPoints(),low?.healthTrait.getHitPoints()??null];
    const tick=()=>turn.doGameTurn(game.currentTick*turn.getTurnMillis());
    const read=()=>({tick:game.currentTick,highId:high.id,visible:api.getVisibleUnits(bot.name,"enemy"),visibleStates:api.getVisibleUnits(bot.name,"enemy").map(id=>({id,cloaked:api.getUnitData(id)?.isCloaked===true})),highCell:[high.tile.rx,high.tile.ry],
        highShrouded:game.mapShroudTrait.getPlayerShroud(bot).isShrouded(high.tile,high.tileElevation),
        highCloaked:!!high.cloakableTrait?.isCloaked(),lowCell:low?[low.tile.rx,low.tile.ry]:null,lowId:low?.id??null,hp:hp(),
        botIsAi:bot.isAi,provider:provider.id,status:bot.superWeaponsTrait.get("PROBE")?.status??null,launches:launches.slice(),impacts:impacts.slice(),cloaks:cloakEvents.slice()});
    try{
        for(let i=0;i<65;i++)tick();const before=read();
        actions.orderUnits([high.id],OrderType.Move,29,23);
        for(let i=0;i<200&&(high.tile.rx!==29||high.tile.ry!==23);i++)tick();
        for(let i=0;i<30;i++)tick();const afterMove=read();
        for(let i=0;i<2000&&!launches.length;i++)tick();
        const atLaunch=read();
        if(launches.length)for(let i=0;i<60&&!impacts.length;i++)tick();
        return {before,afterMove,atLaunch,after:read()};
    } finally{turn.dispose();game.dispose();}
}
