import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { BoxedVar } from "@/util/BoxedVar";
import { art } from "@/test/helpers/AuthoredRelayContent";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import type { PhobosEdition } from "@/extensions/phobos/MissionVariables";

/** Build a two-player skirmish on the flat authored test map; all commands
 * enter the same solo turn queue as an ordinary offline match. */
export function startAuthoredNpatchSkirmish(cfg: IniFile, map: MapFile, edition: NpatchEdition, gameArt=art.clone(), withAlly=false, phobosEdition:PhobosEdition="none", startingCredits=1000) {
    const terrain = {getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes = new GameModes(new IniFile("[Battle]\n0=Battle,Capture,local.ini,standard,yes"),()=>cfg);
    const humanPlayers = ["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    if (withAlly) humanPlayers.push({name:"Azure",countryId:0,colorId:2,startPos:2,teamId:0});
    const game = GameFactory.create(map as any, terrain, cfg, gameArt,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5, gameMode:0, credits:startingCredits,unitCount:0,maxSlots:humanPlayers.length,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"ares-authored",edition,phobosEdition);
    const local = game.getPlayerByName("Blue");
    game.init(local); game.start();
    const factory=new ActionFactory(), queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,local.name);
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(){}}); turns.init();
    const actions=new ActionsApi(game as any,factory,queue,local);
    return {game,local,actions,turns,factory,queue};
}
