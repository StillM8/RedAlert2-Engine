import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { OrderType } from "@/game/order/OrderType";
import { GameModes } from "@/game/ini/GameModes";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { BoxedVar } from "@/util/BoxedVar";
import { rules,art,solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";

import type { PhobosEdition } from "@/extensions/phobos/MissionVariables";

export function carryallSkirmish(carryallTags="",cargoTags="",cargoOwner="Blue", waterCells:string[]=[], cargoName="VAN", phobosEdition:PhobosEdition="none") {
    const config=rules.clone(), artwork=art.clone();
    config.mergeWith(new IniFile(`[General]
FlightLevel=256
[Clear]
Foot=100%
Track=100%
Wheel=100%
Float=0%
Winged=100%
Amphibious=100%
Hover=100%
[Water]
Foot=0%
Track=0%
Float=100%
Winged=100%
Amphibious=100%
Hover=100%
[AircraftTypes]
0=SKYLIFT
[SKYLIFT]
Strength=200
Armor=steel
Sight=12
Speed=16
ROT=10
Cost=800
Owner=Indigo,Ochre
Landable=yes
AirportBound=no
Carryall=yes
MovementZone=Fly
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
IsSelectableCombatant=yes
${carryallTags}
[VehicleTypes]
1=SKIFF
[SKIFF]
Strength=300
Owner=Indigo,Ochre
Speed=7
ROT=5
Naval=yes
SpeedType=Float
MovementZone=Water
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[${cargoName}]
Size=3
IsSelectableCombatant=yes
${cargoTags}
`));
    artwork.mergeWith(new IniFile("[SKYLIFT]\nVoxel=yes\n[SKIFF]\nVoxel=yes"));
    const map = new MapFile().fromString(`[Basic]
Name=Authored carryall bench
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
0=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=${cargoOwner},${cargoName},256,22,22,0,Guard,None,0,0,0,0,0,0
[Aircraft]
0=Blue,SKYLIFT,256,19,22,0,None,None,0,0,0,Guard,None,0
`);
    for (const t of map.tiles) if (t && waterCells.includes(t.rx+","+t.ry)) t.tileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Carryall test,local.ini,standard,yes"),()=>config);
    const players=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,config,artwork,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:0,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers:players,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy","none",phobosEdition);
    const blue=game.getPlayerByName("Blue");game.init(blue);game.start();
    const carrier=game.world.getAllObjects().find(o=>o.name==="SKYLIFT") as any;
    const cargo=game.world.getAllObjects().find(o=>o.name===cargoName) as any;
    if (!carrier||!cargo) throw Error("Carryall fixture missing");
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});
    turns.init();
    const api=new ActionsApi(game as any,factory,queue,blue);
    const step=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const until=(predicate:()=>boolean,max=400)=>{for(let i=0;i<max&&!predicate();i++)step();};
    const pickup=()=>api.orderUnits([carrier.id],OrderType.Carryall,cargo.id);
    const deliver=(rx:number,ry:number)=>api.orderUnits([carrier.id],OrderType.Carryall,rx,ry);
    return {game,blue,carrier,cargo,step,until,pickup,deliver,api,close(){turns.dispose();game.dispose();}};
}
