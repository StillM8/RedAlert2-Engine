import {expect, test} from "bun:test";
import {MapFile} from "@/data/MapFile";
import {IniFile} from "@/data/IniFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {PointerType} from "@/engine/type/PointerType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {OrderType} from "@/game/order/OrderType";
import {MoveOrder} from "@/game/order/MoveOrder";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {BoxedVar} from "@/util/BoxedVar";
import {art,rules,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

function coastalSkirmish(edition:NpatchEdition) {
    const config=rules.clone(), graphics=art.clone();
    config.mergeWith(new IniFile(`[BuildingTypes]
1=INLET
2=GARAGE
[INLET]
Factory=UnitType
Naval=yes
Strength=200
Sight=12
Owner=Indigo,Ochre
[GARAGE]
Factory=UnitType
Strength=200
Sight=12
Owner=Indigo,Ochre
[Clear]
Track=100%
[Water]
Float=100%
`));
    graphics.mergeWith(new IniFile("[INLET]\nFoundation=1x1\n[GARAGE]\nFoundation=1x1"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored inlet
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
0=Blue,INLET,256,21,21,0,None,0,0,1,Guard,0,0,0,0,0
1=Blue,GARAGE,256,25,22,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,DEPOT,256,28,25,0,None,0,0,1,Guard,0,0,0,0,0
`);
    for(const tile of map.tiles) if(tile.rx<=22)tile.tileNum=1;
    map.maxTileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const mode=new GameModes(new IniFile("[Battle]\n0=Battle,Rally,local.ini,standard,yes"),()=>config);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map,terrain,config,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        mode,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",edition);
    const player=game.getPlayerByName("Blue");game.init(player);game.start();
    const actions=new ActionFactory(), queue=new ActionQueue();
    new ActionFactoryReg().register(actions,game,player.name);
    const turns=new SoloPlayTurnManager(game,player,queue,undefined,{recordActions(){}});turns.init();
    const api=new ActionsApi(game as any,actions,queue,player);
    const structures=game.world.getAllObjects();
    const inlet=structures.find(x=>x.name==="INLET")!, garage=structures.find(x=>x.name==="GARAGE")!;
    const land=game.map.tiles.getByMapCoords(24,22)!, water=game.map.tiles.getByMapCoords(21,23)!;
    expect(water.terrainType).toBe(TerrainType.Water); expect(land.terrainType).toBe(TerrainType.Clear);
    const order=(yard:any,dest:any,force=false)=>{
        api.orderUnits([yard.id],force?OrderType.ForceMove:OrderType.Move,dest.rx,dest.ry);
        for(let i=0;i<3;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        return yard.rallyTrait.getRallyPoint()?.id;
    };
    const cursor=(yard:any,dest:any,mini:boolean)=>{
        const move=new MoveOrder(game,game.map,{isSelected:()=>false});move.set(yard,game.createTarget(undefined,dest));
        return move.getPointerType(mini);
    };
    return {inlet,garage,land,water,order,cursor,dispose(){turns.dispose();game.dispose();}};
}

test("NPatch #169: player's shipyard rejects ordinary and forced inland rally, retains its valid water rally",()=>{
    const g=coastalSkirmish("extended-169");
    try {
        expect(g.cursor(g.inlet,g.water,false)).toBe(PointerType.Move);
        expect(g.cursor(g.inlet,g.water,true)).toBe(PointerType.MoveMini);
        expect(g.order(g.inlet,g.water)).toBe(g.water.id);
        expect(g.order(g.inlet,g.land)).toBe(g.water.id);
        expect(g.order(g.inlet,g.land,true)).toBe(g.water.id);
        expect(g.cursor(g.inlet,g.land,false)).toBe(PointerType.NoMove);
        expect(g.cursor(g.inlet,g.land,true)).toBe(PointerType.NoActionMini);
        expect(g.order(g.garage,g.land)).toBe(g.land.id);
    } finally {g.dispose();}
});
test("without the #169 profile ordinary shipyard land rally stays unchanged",()=>{
    const g=coastalSkirmish("none");
    try {expect(g.order(g.inlet,g.water)).toBe(g.water.id);expect(g.order(g.inlet,g.land)).toBe(g.land.id);}
    finally {g.dispose();}
});
