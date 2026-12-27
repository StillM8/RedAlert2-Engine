import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {AiDifficulty} from "@/game/gameopts/GameOpts";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export function terminalSkirmish(viewer=false,singlePlayer=true,rulesOverlay?:IniFile,trainingDummy=false,defeatLocal=false){
    const map=new MapFile().fromString(`[Basic]
Name=Terminal stock skirmish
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
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=${trainingDummy?"Spawn2":"Amber"},DEPOT,256,25,25,0,None,0,0,1,Guard,0,0,0,0,0
[Tags]
KILLTAG=0,Eliminate second house,KILL
[Triggers]
KILL=Blue,<none>,Eliminate second house,0,1,1,1,0
[Events]
KILL=1,13,0,3
[Actions]
KILL=1,119,0,${defeatLocal?"Blue":trainingDummy?"Spawn2":"Amber"},0,0,0,0,0`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const cfg=rulesOverlay?rules.clone().mergeWith(rulesOverlay):rules.clone(),modes=new GameModes(new IniFile("[Battle]\n0=Battle,Terminal fixture,fixture.ini,standard,yes"),()=>cfg);
    const humanPlayers=(trainingDummy?["Blue"]:["Blue","Amber"]).map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const options={gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:trainingDummy?[{difficulty:AiDifficulty.Medium,countryId:1,colorId:1,startPos:1,teamId:1}]:[]};
    const game=GameFactory.create(map as any,terrain as any,cfg,art.clone(),new IniFile(),new IniFile(),[],71,1,
        options as any,modes,singlePlayer,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy","none","none");
    const local=game.getPlayerByName("Blue"),enemy=game.getPlayerByName(trainingDummy?"@@AI1@@":"Amber");
    game.init(viewer?undefined:local);game.start();
    const replay=new Replay();replay.gameOpts=options;replay.name="Terminal stock skirmish";
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,viewer?undefined:local.name);
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,new ReplayRecorder(game,replay));turns.init();
    return {game,local,enemy,replay,factory,queue,turns,actions:new ActionsApi(game as any,factory,queue,local),
        dispose(){turns.dispose();game.dispose();}};
}
