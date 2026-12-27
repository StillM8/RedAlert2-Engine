import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {OrderType} from "@/game/order/OrderType";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {AiDifficulty} from "@/game/gameopts/GameOpts";
import {OBS_COUNTRY_ID,NO_TEAM_ID} from "@/game/gameopts/constants";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export interface VisionConfig {spy?:boolean;gap?:boolean;stock?:boolean;delay?:boolean;area?:boolean;credit?:boolean;dead?:boolean;allyUnknown?:boolean;farArea?:boolean;}
export function visionBattle(cfg:VisionConfig={},resume?:Replay){
    const r=rules.clone().mergeWith(new IniFile(`[MultiplayerDialogSettings]
AlliesAllowed=yes
[VAN]
Primary=ScoutShot
CanPassiveAquire=no
Sight=4
[DEPOT]
Strength=3000
Sight=4
SuperWeapon=VisionPulse
[BuildingTypes]
1=WATCH
[WATCH]
Strength=3000
Sight=4
Owner=Indigo,Ochre
[ScoutShot]
Range=9
ROF=300
Damage=15
Projectile=${cfg.delay?"Travel":"Flash"}
Warhead=VisionWH
Speed=${cfg.delay?12:100}
[Travel]
Arcing=yes
AG=yes
[Flash]
Inviso=yes
AG=yes
[Warheads]
12=VisionWH
[VisionWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
SpySat=${cfg.spy?"yes":"no"}
BigGap=${cfg.gap?"yes":"no"}
CellSpread=1
PercentAtMax=1
TransactMoney=${cfg.credit?12:0}
TransactMoney.Display=yes
[SuperWeaponTypes]
1=VisionPulse
[VisionPulse]
Type=GenericWarhead
Action=Custom
IsPowered=no
RechargeTime=1
SW.InitialReady=yes
DisableableFromShell=no
SW.FireIntoShroud=yes
SW.AffectsHouse=all
SW.AffectsTarget=all
SW.Warhead=VisionWH
SW.Damage=15
SW.Deferment=0`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored vision survey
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
2=19028
3=28019
4=24028
[Structures]
0=Blue,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,WATCH,256,22,22,0,None,0,0,1,Guard,0,0,0,0,0
2=Azure,WATCH,256,28,19,0,None,0,0,1,Guard,0,0,0,0,0
3=@@AI1@@,WATCH,256,19,28,0,None,0,0,1,Guard,0,0,0,0,0
${cfg.dead?"4=Ochre,WATCH,256,28,24,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Units]
0=Blue,VAN,256,19,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
[Infantry]
0=Amber,MECHANIC,256,23,22,1,Guard,0,None,0,0,0,0
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Vision fixture,fixture.ini,standard,yes"),()=>r);
    const humans=[
        {name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0},
        {name:"Amber",countryId:1,colorId:1,startPos:1,teamId:1},
        {name:"Azure",countryId:0,colorId:2,startPos:3,teamId:0},
        ...(cfg.dead?[{name:"Ochre",countryId:1,colorId:4,startPos:4,teamId:NO_TEAM_ID}]:[]),
        {name:"Spectator",countryId:OBS_COUNTRY_ID,colorId:5,startPos:5,teamId:NO_TEAM_ID}
    ];
    const options={gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:6,shortGame:false,multiEngineer:false,cratesAppear:false,
        superWeapons:true,humanPlayers:humans,aiPlayers:[{countryId:1,colorId:3,startPos:2,teamId:2,difficulty:AiDifficulty.Easy}]};
    const game=GameFactory.create(map as any,terrain,r,art.clone().mergeWith(new IniFile("[WATCH]\nFoundation=1x1")),
        new IniFile(),new IniFile(),[],71,1,options as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy","none",cfg.stock?"none":"0.4.0.2");
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber"),azure=game.getPlayerByName("Azure"),ai=game.getPlayerByName("@@AI1@@"),spectator=game.getPlayerByName("Spectator");
    game.init(blue);game.start();
    const defeated=cfg.dead?game.getPlayerByName("Ochre"):undefined;
    const players=[blue,amber,azure,ai],remote=game.map.tiles.getByMapCoords(33,30)!,center=game.map.tiles.getByMapCoords(22,22)!;
    if(!remote || !center)throw Error("Missing test cells");
    const actor=game.world.getAllObjects().find(o=>o.name==="VAN"&&o.owner===blue)!;
    const victim=game.world.getAllObjects().find(o=>o.name==="WATCH"&&o.owner===amber) as any;
    if(!actor||!victim)throw Error("Missing authored units");
    // Seed a known map-history boundary, without pretending that it came
    // from scouting; the real player order must perform every later change.
    for(const viewer of (cfg.spy?[amber,azure,ai]:players)){
        if(cfg.allyUnknown && viewer===azure)continue;
        game.mapShroudTrait.getPlayerShroud(viewer).revealAll();
    }
    if(defeated)game.mapShroudTrait.getPlayerShroud(defeated).revealAll();
    const replay=new Replay();replay.gameOpts=options;replay.name="Survey";
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,new ReplayRecorder(game,replay),resume?{
        records:resume.actionRecords,untilTick:resume.finishedTick,actionFactory:factory,extensionState:resume.extensionState,worldState:resume.worldState,
        restoreWorldState:s=>restoreWorldState(game,s,{strict:true,createObject:(type,name)=>game.createObject(type,name),
            spawnObject:(obj,tile)=>game.restoreSpawnedObject(obj,tile),unspawnObject:obj=>game.restoreUnspawnedObject(obj)}),
        restoreExtensionState:s=>restoreExtensionState(game,s,{strict:true,superWeaponWorld:game})
    }:undefined);
    turns.init();
    const actions=new ActionsApi(game as any,factory,queue,blue);
    const otherQueue=new ActionQueue();
    const otherTurns=defeated?new SoloPlayTurnManager(game,defeated,otherQueue,undefined,new ReplayRecorder(game,replay)):undefined;
    otherTurns?.init();
    const read=()=>({tick:game.currentTick,credits:blue.credits,hp:victim.healthTrait.getHitPoints(),hash:game.getHash(),
        far:players.map(p=>game.mapShroudTrait.getPlayerShroud(p).isShrouded(remote)),
        currentSight:players.map(p=>game.mapShroudTrait.getPlayerShroud(p).isShrouded(center)),
        shots:game.world.getAllObjects().filter(o=>o.name==="Travel").length});
    return {game,blue,amber,azure,ai,spectator,remote,actor,victim,read,defeated,
        resignOther:()=>{if(!otherTurns)throw Error("Missing departing player");
            new ActionsApi(game as any,factory,otherQueue,defeated).quitGame();
            otherTurns.doGameTurn(game.currentTick*otherTurns.getTurnMillis());
        },
        fire:()=>cfg.area?actions.activateSuperWeapon("VisionPulse",cfg.farArea?{rx:33,ry:30}:{rx:22,ry:22}):actions.orderUnits([actor.id],OrderType.Attack,victim.id),
        step(n=1){for(let i=0;i<n;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());},
        snapshot(){const s=new Replay();Object.assign(s,{gameOpts:options,actionRecords:replay.actionRecords.map(a=>({...a})),
            worldState:captureWorldState(game),extensionState:captureExtensionState(game)});s.finish(game.currentTick);return s.serialize();},
        dispose(){turns.dispose();otherTurns?.dispose();game.dispose();}
    };
}
