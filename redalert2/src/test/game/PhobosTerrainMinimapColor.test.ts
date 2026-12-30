import {expect,test} from "bun:test";
import * as THREE from "three";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {OrderType} from "@/game/order/OrderType";
import {MapShroud,ShroudType} from "@/game/map/MapShroud";
import {MinimapModel} from "@/engine/renderable/entity/map/MinimapModel";
import {BoxedVar} from "@/util/BoxedVar";
import {rules,art,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";

const defaultTerrain="#adaA84".toLowerCase();
const custom="#0c2278";
const hex=(n:number)=>"#"+new THREE.Color(n).getHexString();
function authoredMinimap(stock=false,invalid=false){
    // Same authored flat terrain/map/ordinary unit machinery as
    // PhobosTerrainAccess; no retail TMP or terrain graphics required.
    const cfg=rules.clone().mergeWith(new IniFile(`[TerrainTypes]
0=GROVE
1=ROCK
2=PLAIN
3=HIDDEN
[GROVE]
Strength=300
SnowOccupationBits=7
TemperateOccupationBits=7
IsPassable=yes
MinimapColor=${invalid?"12,34,120,9":"12, 34, 120"}
[ROCK]
Strength=300
MinimapColor=${invalid?"256,0,0":"0,0,0"}
[PLAIN]
Strength=300
[HIDDEN]
Strength=300
RadarInvisible=yes
MinimapColor=255,0,0
[VehicleTypes]
1=DRIVER
[DRIVER]
Strength=200
Cost=100
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=12
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[Clear]
Track=100%
Wheel=100%
Foot=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[DRIVER]\nVoxel=yes\n[GROVE]\n[ROCK]\n[PLAIN]\n[HIDDEN]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored terrain minimap colors
MultiplayerOnly=yes
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=36036
[Structures]
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,36,0,None,0,0,1,Guard,0,0,0,0,0
[Terrain]
22022=GROVE
24024=ROCK
24026=PLAIN
26024=HIDDEN
[Units]
0=Blue,DRIVER,256,19,22,0,Guard,None,0,0,0,0,0`);
    // Invented radar RGB for the actual TileCollection fallback path.
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0,radarLeft:new THREE.Color(0x667788)}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Terrain,local.ini,standard,yes"),()=>cfg);
    const humans=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,
            superWeapons:false,humanPlayers:humans,aiPlayers:[]} as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,
        "ares-authored","none",stock?"none":"0.4.0.2");
    const local=game.getPlayerByName("Blue");game.init(local);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(){}});turns.init();
    const actions=new ActionsApi(game as any,factory,queue,local);
    const find=(name:string)=>game.world.getAllObjects().find(o=>o.name===name&&o.isSpawned)!;
    const grove=find("GROVE"),rock=find("ROCK"),plain=find("PLAIN"),hidden=find("HIDDEN"),actor=find("DRIVER");
    const model=(shroud?:MapShroud)=>new MinimapModel(game.map.tiles,game.map.tileOccupation,shroud,local,game.alliances,game.rules.general.paradrop);
    const selected=model(),shroud=new MapShroud().fromTiles(game.map.tiles),fogged=model(shroud);
    const sample=(m:MinimapModel=selected)=>{
        const before=game.getHash(),tiles=[grove.tile,rock.tile,plain.tile,hidden.tile];m.updateColors(tiles);
        if(game.getHash()!==before)throw Error("Minimap presentation changed game state");
        return tiles.map(t=>m.getTileColor(t));
    };
    const step=(n:number)=>{while(n-->0){if(!turns.doGameTurn(game.currentTick*turns.getTurnMillis()))throw Error("Turn failed");}};
    return {game,local,actor,grove,rock,plain,hidden,sample,shroud,fogged,step,
        ground:"#"+game.map.tiles.getTileRadarColor(hidden.tile).getHexString(),
        move(x:number,y:number){actions.orderUnits([actor.id],OrderType.Move,x,y);},
        dispose(){turns.dispose();game.dispose();}};
}

test("selected Phobos terrain minimap colors and true black hide neither actual radar-invisible fallback nor default terrain",()=>{
    const g=authoredMinimap();try{
        expect(g.grove.rules.phobosMinimapColor).toBe(0x0c2278);
        expect(g.rock.rules.phobosMinimapColor).toBe(0);
        expect(g.plain.rules.phobosMinimapColor).toBeUndefined();
        expect(g.hidden.rules.phobosMinimapColor).toBe(0xff0000);
        expect(g.hidden.radarInvisible).toBe(true);
        expect(g.sample()).toEqual([custom,"#000000",defaultTerrain,g.ground]);
    }finally{g.dispose();}
});
test("stock terrain minimap ignores all authored Phobos colors",()=>{
    const g=authoredMinimap(true);try{
        expect([g.grove,g.rock,g.plain,g.hidden].map(o=>o.rules.phobosMinimapColor)).toEqual([undefined,undefined,undefined,undefined]);
        expect(g.sample()).toEqual([defaultTerrain,defaultTerrain,defaultTerrain,g.ground]);
    }finally{g.dispose();}
});
test("selected malformed and out-of-range terrain RGB preserve ordinary colors",()=>{
    const g=authoredMinimap(false,true);try{
        expect(g.grove.rules.phobosMinimapColor).toBeUndefined();
        expect(g.rock.rules.phobosMinimapColor).toBeUndefined();
        expect(g.sample()).toEqual([defaultTerrain,defaultTerrain,defaultTerrain,g.ground]);
    }finally{g.dispose();}
});
test("custom terrain minimap obeys actual unexplored shroud and real moving unit priority",()=>{
    const g=authoredMinimap();try{
        expect(g.shroud.getShroudType(g.grove.tile)).toBe(ShroudType.Unexplored);
        expect(g.sample(g.fogged)).toEqual(["#000000","#000000","#000000","#000000"]);
        g.shroud.revealAll();expect(g.sample(g.fogged)).toEqual([custom,"#000000",defaultTerrain,g.ground]);
        g.step(5);g.move(22,22);g.step(180);
        expect([g.actor.tile.rx,g.actor.tile.ry]).toEqual([22,22]);
        expect(g.grove.isSpawned).toBe(true);expect(g.grove.healthTrait.getHitPoints()).toBe(300);
        expect(g.sample()[0]).toBe(hex(g.local.color.asHex()));
        g.move(19,22);g.step(180);expect([g.actor.tile.rx,g.actor.tile.ry]).toEqual([19,22]);
        expect(g.sample()[0]).toBe(custom);
    }finally{g.dispose();}
},30000);
