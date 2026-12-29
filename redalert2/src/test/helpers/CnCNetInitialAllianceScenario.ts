import { IniFile } from '@/data/IniFile';
import { MapFile } from '@/data/MapFile';
import { VirtualFile } from '@/data/vfs/VirtualFile';
import { GameFactory } from '@/game/GameFactory';
import { GameModeType } from '@/game/ini/GameModeType';
import { BoxedVar } from '@/util/BoxedVar';
import { TerrainType } from '@/engine/type/TerrainType';
import { ActionFactory } from '@/game/action/ActionFactory';
import { ActionFactoryReg } from '@/game/action/ActionFactoryReg';
import { ActionQueue } from '@/game/action/ActionQueue';
import { ActionsApi } from '@/game/api/ActionsApi';
import { SoloPlayTurnManager } from '@/network/gamestate/SoloPlayTurnManager';
import { AiDifficulty, type GameOpts } from '@/game/gameopts/GameOpts';
import { NO_TEAM_ID } from '@/game/gameopts/constants';
import { rules,art } from './AuthoredRelayContent';
import { authoredGeneratedMap,authoredSpawn } from './CnCNetFixedSpawnScenario';
import { projectCnCNetInitialAlliances,bindCnCNetInitialAlliances } from '@/network/cncnet/CnCNetInitialAlliances';

// Literal final XNA INI: native Multi1=Blue, Multi2=Amber (sorted human
// colors), Multi3=the AI (despite the AI's lower color).
export function authoredAlliedSpawn(guest=false,allowChanges=false) {
    return authoredSpawn(guest).replace('[Settings]',`[Settings]\nAlliesAllowed=${allowChanges}`)+
        '[Multi1_Alliances]\nHouseAllyOne=1\n[Multi2_Alliances]\nHouseAllyOne=0\n';
}
export function independentlyBoundOptions() {
    // Deliberately reverse human lobby order compared with native MultiN.
    return {gameMode:0,gameSpeed:5,credits:1000,unitCount:0,maxSlots:3,
        shortGame:false,cratesAppear:false,superWeapons:false,humanPlayers:[
            {name:'Amber',countryId:1,colorId:5,startPos:0,teamId:0},
            {name:'Blue',countryId:0,colorId:2,startPos:2,teamId:0},
        ],aiPlayers:[{countryId:1,colorId:1,startPos:1,teamId:NO_TEAM_ID,difficulty:AiDifficulty.Medium}],
    } as GameOpts;
}
export function playAllianceMatch(opts:GameOpts, ordinaryLobbyAllowsAllies:boolean, allowBreak:boolean) {
    const mapText=authoredGeneratedMap().split('[Structures]')[0];
    const map=new MapFile(VirtualFile.fromBytes(new TextEncoder().encode(mapText),'spawnmap.ini'));
    const config=rules.clone();
    config.getSection('VAN')!.set('Sight','3');
    config.getSection('MultiplayerDialogSettings')!.set('AlliesAllowed',ordinaryLobbyAllowsAllies?'yes':'no');
    config.getSection('MultiplayerDialogSettings')!.set('AllyChangeAllowed',allowBreak?'yes':'no');
    const game=GameFactory.create(map as any,{getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false},config,art.clone(),new IniFile(),new IniFile(),[],
        104,1,opts,{getById:()=>({type:GameModeType.Cooperative})},true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const blue=game.getPlayerByName('Blue'),amber=game.getPlayerByName('Amber'),ai=game.getPlayerByName('@@AI1@@');
    game.init(blue); game.start();
    const starting=[game.alliances.areAllied(blue,amber),game.alliances.areAllied(blue,ai),game.alliances.areAllied(amber,ai)];
    const amberStart=game.map.tiles.getByMapCoords(19,19)!;
    const blueSeesAmber = !game.mapShroudTrait.getPlayerShroud(blue).isShrouded(amberStart);
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});
    turns.init();
    try {
        new ActionsApi(game as any,factory,queue,blue).toggleAlliance('Amber',false);
        for(let i=0;i<6;i++) turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        return {starting,blueSeesAmber,afterBreak:game.alliances.areAllied(blue,amber),tick:game.currentTick};
    } finally {turns.dispose();game.dispose();}
}

export function playNativeAllianceMatch(spawn:string) {
    const opts=independentlyBoundOptions(),plan=projectCnCNetInitialAlliances(spawn);
    return playAllianceMatch({...opts,cncNetInitialAlliances:bindCnCNetInitialAlliances(plan,opts)},false,true);
}
export function playOrdinaryAllianceControl(allowBreak=false) {
    return playAllianceMatch(independentlyBoundOptions(),true,allowBreak);
}
