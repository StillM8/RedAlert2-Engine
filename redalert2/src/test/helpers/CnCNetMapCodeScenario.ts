// Independent synthetic CnCNet map and two ordered XNA map-code layers.
// Import the generated map via the same MapFile and GameFactory used in play.
import { IniFile } from '@/data/IniFile';
import { VirtualFile } from '@/data/vfs/VirtualFile';
import { MapFile } from '@/data/MapFile';
import { GameFactory } from '@/game/GameFactory';
import { GameModes } from '@/game/ini/GameModes';
import { BoxedVar } from '@/util/BoxedVar';
import { TerrainType } from '@/engine/type/TerrainType';
import { ActionsApi } from '@/game/api/ActionsApi';
import { ActionFactoryReg } from '@/game/action/ActionFactoryReg';
import { ActionFactory } from '@/game/action/ActionFactory';
import { ActionQueue } from '@/game/action/ActionQueue';
import { OrderType } from '@/game/order/OrderType';
import { SoloPlayTurnManager } from '@/network/gamestate/SoloPlayTurnManager';
import { projectXnaMapCode, serializeMapProjection } from '@/network/cncnet/CnCNetEffectiveSetup';
import { rules, art, solidOverlayPack } from './AuthoredRelayContent';
export const layers = [
    '[ReplaceMapAircraft]\nMoth=\n[ReplaceMapInfantry]\nOldScout=MECHANIC\n' +
    '[ReplaceMapUnits]\nOldVan=VAN\n[ReplaceMapTerrain]\nOldTree=\n[ReplaceMapStructures]\nFarm=Hut',
    '[ReplaceMapStructures]\nHut=DEPOT',
];
export function baseMap() {
    return `[Basic]
Name=Map code relay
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
[Aircraft]
0=Blue,Moth,256,21,22,0,Guard,None,0,0,0,0,0,0
[Terrain]
21022=OldTree
[Units]
0=Blue,OldVan,256,23,22,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,OldScout,256,20,22,1,Guard,0,None,0,0,0,0,0
1=Amber,MECHANIC,256,26,24,1,Guard,0,None,0,0,0,0,0
[Structures]
0=Amber,Farm,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
`;
}
// Independent author-stated result, not rebuilt from the projection.
export const expectedObjects = '[Aircraft]\n0=\n[Terrain]\n21022=\n[Units]\n0=Blue,VAN,256,23,22,0,Guard,None,0,0,0,0,0,0\n' +
    '[Infantry]\n0=Blue,MECHANIC,256,20,22,1,Guard,0,None,0,0,0,0,0\n1=Amber,MECHANIC,256,26,24,1,Guard,0,None,0,0,0,0,0\n' +
    '[Structures]\n0=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0';
export function playProjectedMap() {
    const projection = projectXnaMapCode(baseMap(), layers);
    return {...playGeneratedMap(new TextEncoder().encode(serializeMapProjection(projection.map))), replaced:projection.replaced,removed:projection.removed};
}
export function playGeneratedMap(bytes: Uint8Array) {
    const map = new MapFile(VirtualFile.fromBytes(bytes, 'spawnmap.ini'));
    const config = rules.clone();
    const modes = new GameModes(new IniFile('[Battle]\n0=Battle,Fixture,local.ini,standard,yes'), () => config);
    const humans = ['Blue','Amber'].map((name,i) => ({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game = GameFactory.create(map as any, {getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false},config,art.clone(),new IniFile(),new IniFile(),[],
        71,1,{gameMode:0,gameSpeed:5,credits:1000,unitCount:0,maxSlots:2,shortGame:false,cratesAppear:false,
            superWeapons:false,humanPlayers:humans,aiPlayers:[]} as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const player=game.getPlayerByName('Blue');
    game.init(player); game.start();
    const objects=game.world.getAllObjects();
    const scout=objects.find(o=>o.name==='MECHANIC' && o.owner===player);
    if (!scout) throw new Error('Remapped owned unit did not spawn');
    const factory=new ActionFactory(), queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,player.name);
    const turns=new SoloPlayTurnManager(game,player,queue,undefined,{recordActions(){}});
    turns.init();
    function tile() { return [scout!.tile.rx,scout!.tile.ry]; }
    try {
        const start=tile();
        // The game separately spawns each side's base vehicle. Qualify the
        // four authored placements by their map cells, before issuing a move.
        const cells = new Set(['20,22','23,22','26,24','27,22']);
        const preplaced = objects.filter(o => o.tile && cells.has(o.tile.rx+','+o.tile.ry))
            .map(o => o.owner.name+':'+o.name).sort();
        new ActionsApi(game as any,factory,queue,player).orderUnits([scout.id],OrderType.Move,21,21);
        for(let i=0;i<90;i++) turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        return {start,end:tile(),tick:game.currentTick,
            aircraft:map.aircrafts.length,terrains:map.terrains.length,
            preplaced};
    } finally { turns.dispose(); game.dispose(); }
}
