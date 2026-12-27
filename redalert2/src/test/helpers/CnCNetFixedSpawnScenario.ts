// Asset-free independent co-op authored map. GameFactory, map/trigger parser,
// world, ownership, starting positions and player actions are the real engine.
import { IniFile } from '@/data/IniFile';
import { VirtualFile } from '@/data/vfs/VirtualFile';
import { MapFile } from '@/data/MapFile';
import { GameFactory } from '@/game/GameFactory';
import { GameModeType } from '@/game/ini/GameModeType';
import { BoxedVar } from '@/util/BoxedVar';
import { TerrainType } from '@/engine/type/TerrainType';
import { ActionsApi } from '@/game/api/ActionsApi';
import { ActionFactoryReg } from '@/game/action/ActionFactoryReg';
import { ActionFactory } from '@/game/action/ActionFactory';
import { ActionQueue } from '@/game/action/ActionQueue';
import { OrderType } from '@/game/order/OrderType';
import { AiDifficulty } from '@/game/gameopts/GameOpts';
import { SoloPlayTurnManager } from '@/network/gamestate/SoloPlayTurnManager';
import { projectFixedCnCNetSpawns } from '@/network/cncnet/CnCNetFixedSpawnPlan';
import { rules,art,solidOverlayPack } from './AuthoredRelayContent';

// Blue is the local player in one file and Other1 in the other. The AI color
// is lower than either human, yet its Multi3 identity is after both humans.
export function authoredSpawn(guest=false) {
    const first=guest?{name:'Amber',side:1,color:5}:{name:'Blue',side:0,color:2};
    const second=guest?{name:'Blue',side:0,color:2}:{name:'Amber',side:1,color:5};
    return `[Settings]
Name=${first.name}
Side=${first.side}
Color=${first.color}
IsSpectator=False
Scenario=spawnmap.ini
UIGameMode=Cooperative
UIMapName=Sparse relay
PlayerCount=2
AIPlayers=1
Seed=104
Protocol=2
GameID=9702
Host=${!guest}
Port=${guest?48011:48010}
[Other1]
Name=${second.name}
Side=${second.side}
Color=${second.color}
IsSpectator=False
Port=${guest?48010:48011}
[SpawnLocations]
Multi1=5
Multi2=0
Multi3=2
[HouseColors]
Multi3=1
[HouseCountries]
Multi3=1
[HouseHandicaps]
Multi3=1
`;
}
export function authoredGeneratedMap(explicit=false) {
    // The independently authored oracle uses ordinary concrete house names
    // rather than position aliases. Same game data, distinct owner references.
    return `[Basic]
Name=Sparse relay
NewINIFormat=4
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
5=23029
0=19019
2=26026
99=21021
[Structures]
0=${explicit?'Amber':'Spawn1'},DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
1=Neutral,DEPOT,256,24,24,0,TRANSFERTAG,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=${explicit?'Blue':'Spawn6'},MECHANIC,256,20,22,1,Guard,0,None,0,0,0,0,0
1=${explicit?'@@AI1@@':'Spawn3'},MECHANIC,256,26,24,1,Guard,0,None,0,0,0,0,0
[Units]
0=${explicit?'@@AI1@@':'Spawn3'},VAN,256,23,22,0,Guard,None,0,0,0,0,0,0
[Tags]
TRANSFERTAG=0,Assign neutral depot,TRANSFER
[Triggers]
TRANSFER=Neutral,<none>,Award depot,0,1,1,1,0
[Events]
TRANSFER=1,8,0,0
[Actions]
TRANSFER=1,14,0,${explicit?'Amber':'4475'},0,0,0,0,0
`;
}
export const expectedProjection = {
    houses:[
        {humanName:'Blue',color:2,side:0,multi:1,waypoint:5,lobbySlot:2,x:29,y:23},
        {humanName:'Amber',color:5,side:1,multi:2,waypoint:0,lobbySlot:0,x:19,y:19},
        {aiIndex:0,color:1,side:1,multi:3,waypoint:2,lobbySlot:1,x:26,y:26},
    ],stackedCells:false,
};
export function playFixedSpawnPlan(spawn:string,mapText:string) {
    const plan=projectFixedCnCNetSpawns(spawn,mapText);
    if (plan.stackedCells) throw new Error('Stacked native initial unit placement not qualified.');
    // For this fixture only, native side/colour values were authored to match
    // the engine rules. Installed arbitrary mods require explicit binding.
    const humans=plan.houses.filter(h=>h.humanName).map(h=>({
        name:h.humanName!,countryId:h.side,colorId:h.color,startPos:h.lobbySlot,teamId:0,
    }));
    const ai=plan.houses.filter(h=>h.aiIndex!==undefined).map(h=>({
        countryId:h.side,colorId:h.color,startPos:h.lobbySlot,teamId:1,difficulty:AiDifficulty.Medium,
    }));
    return playMap(mapText,humans,ai);
}
export function playIndependentSpawnOracle() {
    return playMap(authoredGeneratedMap(true),[
        {name:'Blue',countryId:0,colorId:2,startPos:2,teamId:0},
        {name:'Amber',countryId:1,colorId:5,startPos:0,teamId:0},
    ],[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Medium}]);
}
function playMap(mapText:string,humanPlayers:any[],aiPlayers:any[]) {
    const map=new MapFile(VirtualFile.fromBytes(new TextEncoder().encode(mapText),'spawnmap.ini'));
    const game=GameFactory.create(map as any,{getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false},rules.clone(),art.clone(),new IniFile(),new IniFile(),[],
        104,1,{gameMode:0,gameSpeed:5,credits:1000,unitCount:0,maxSlots:3,shortGame:false,cratesAppear:false,
            superWeapons:false,humanPlayers,aiPlayers} as any,{getById:()=>({type:GameModeType.Cooperative})},true,
        {},undefined,new BoxedVar(false),new BoxedVar(-1));
    const player=game.getPlayerByName('Blue');
    game.init(player);game.start();
    const objects=game.world.getAllObjects();
    const scout=objects.find(o=>o.name==='MECHANIC' && o.tile.rx===20 && o.tile.ry===22);
    const depot=objects.find(o=>o.name==='DEPOT' && o.tile.rx===24 && o.tile.ry===24);
    if (!scout || scout.owner!==player || !depot || !depot.owner.isNeutral)
        throw new Error('Co-op owned scout or independent neutral target missing.');
    const starters=game.getCombatants().map(p=>[p.name,p.startLocation,p.startLocationPoint.x,p.startLocationPoint.y]);
    const cells=new Set(['27,22','20,22','26,24','23,22']);
    const placements=objects.filter(o=>o.tile && cells.has(o.tile.rx+','+o.tile.ry))
        .map(o=>o.owner.name+':'+o.name+':'+o.tile.rx+','+o.tile.ry).sort();
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,player.name);
    const turns=new SoloPlayTurnManager(game,player,queue,undefined,{recordActions(){}});
    turns.init();
    try {
        const before=depot.owner.isNeutral;
        const start=[scout.tile.rx,scout.tile.ry];
        new ActionsApi(game as any,factory,queue,player).orderUnits([scout.id],OrderType.Move,21,21);
        for (let i=0;i<90;i++) turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        return {starters,placements,neutralBefore:before,triggerOwner:depot.owner.name,start,
            end:[scout.tile.rx,scout.tile.ry],tick:game.currentTick};
    } finally {turns.dispose();game.dispose();}
}
