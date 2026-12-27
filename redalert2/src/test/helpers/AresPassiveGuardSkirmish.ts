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
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

export function passiveGuardSkirmish(tags:string, next:"guard-area"|"attack"|"none"="none", building=false) {
    const config=rules.clone(), artwork=art.clone();
    config.mergeWith(new IniFile(`[General]
NormalTargetingDelay=4
GuardAreaTargetingDelay=4
CloakDelay=15
[VehicleTypes]
1=SENTRY
[BuildingTypes]
1=POST
[SENTRY]
Speed=6
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
MovementZone=Normal
[BenchRound]
Damage=1
ROF=6
Range=8
Speed=100
Projectile=BenchInstant
Warhead=DAMAGE
[BenchInstant]
Inviso=yes
AG=yes
[DEPOT]
ThreatPosed=20
Strength=2000
[${building?"POST":"SENTRY"}]
Strength=200
TechLevel=1
Owner=Indigo,Ochre
Sight=10
ROT=12
Turret=yes
IsSelectableCombatant=yes
Primary=BenchRound
${tags}`));
    artwork.mergeWith(new IniFile("[SENTRY]\nVoxel=yes\n[POST]\nFoundation=1x1"));
    const map=new MapFile().fromString(`[Basic]
Name=Guard duty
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
0=Amber,DEPOT,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0
${building?"1=Blue,POST,256,21,22,0,None,0,0,1,Guard,0,0,0,0,0":"[Units]\n0=Blue,SENTRY,256,21,22,0,Guard,None,0,0,0,0,0,0"}`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Guard duty,fixture.ini,standard,yes"),()=>config);
    const players=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,config,artwork,new IniFile(),new IniFile(),[],75,1,
        {gameSpeed:5,gameMode:0,credits:0,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers:players,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const blue=game.getPlayerByName("Blue");game.init(blue);game.start();
    const guard=game.world.getAllObjects().find(o=>o.name===(building?"POST":"SENTRY")) as any;
    const target=game.world.getAllObjects().find(o=>o.name==="DEPOT") as any;
    if(!guard||!target) throw Error("Guard fixture is incomplete");
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});
    turns.init();
    const api=new ActionsApi(game as any,factory,queue,blue);
    const advance=()=>{for(let n=0;n<100;n++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
    try {
        const start=target.healthTrait.getHitPoints();
        advance();
        const idle=target.healthTrait.getHitPoints(),wasArea=guard.guardMode;
        if(next==="guard-area") api.orderUnits([guard.id],OrderType.Guard);
        if(next==="attack") api.orderUnits([guard.id],OrderType.Attack,target.id);
        advance();
        return {initialDamage:start-idle,additionalDamage:idle-target.healthTrait.getHitPoints(),wasArea,nowArea:guard.guardMode};
    } finally {turns.dispose();game.dispose();}
}
