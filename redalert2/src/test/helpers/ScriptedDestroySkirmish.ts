import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { EventsApi, ApiEventType } from "@/game/api/EventsApi";
import { OrderType } from "@/game/order/OrderType";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { BoxedVar } from "@/util/BoxedVar";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

export const scriptedDestroyCases = ["all", "buildings", "land", "naval", "missing-house", "combat"] as const;
type Mode = typeof scriptedDestroyCases[number];

// Every action in this fixture starts in an authored map, except the
// ordinary credited attack control which goes through the player order queue.
export function scriptedDestroySkirmish(mode: Mode) {
    const actionId = {all:119, buildings:120, land:121, naval:122, "missing-house":120, combat:0}[mode];
    const config = rules.clone(), graphics = art.clone();
    config.mergeWith(new IniFile(`[General]
FlightLevel=256
[Clear]
Track=100%
Wheel=100%
Float=0%
Winged=100%
[Water]
Foot=0%
Track=0%
Float=100%
Winged=100%
[AircraftTypes]
0=PLANE
[PLANE]
Strength=200
Armor=steel
Sight=8
Speed=16
ROT=10
Owner=Indigo,Ochre
Landable=yes
AirportBound=no
MovementZone=Fly
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
[VehicleTypes]
1=SKIFF
2=ATTACKER
[SKIFF]
Strength=300
Owner=Indigo,Ochre
Speed=7
ROT=5
Naval=yes
SpeedType=Float
MovementZone=Water
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[ATTACKER]
Strength=300
Owner=Indigo,Ochre
Speed=5
Sight=20
ROT=15
Turret=yes
Primary=FixtureShot
CanPassiveAquire=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[FixtureShot]
Damage=500
ROF=20
Range=20
Speed=100
Projectile=FixtureInstant
Warhead=DAMAGE
[FixtureInstant]
Inviso=yes
AG=yes
AA=no
[MECHANIC]
Points=25`));
    graphics.mergeWith(new IniFile("[PLANE]\nVoxel=yes\n[SKIFF]\nVoxel=yes\n[ATTACKER]\nVoxel=yes"));
    const map = new MapFile().fromString(`[Basic]
Name=Authored scripted loss
MultiplayerOnly=yes
[Map]
Size=0,0,42,42
LocalSize=2,3,37,36
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=26018
1=41039
[Structures]
0=Blue,DEPOT,256,21,30,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,39,33,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,ATTACKER,256,27,25,0,Guard,None,0,0,0,0,0,0
1=Blue,SKIFF,256,29,25,0,Guard,None,0,0,0,0,0,0
2=Amber,ATTACKER,256,36,27,0,Guard,None,0,0,0,0,0,0
3=Amber,SKIFF,256,35,31,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,24,25,1,Guard,0,None,0,0,0,0
1=Amber,MECHANIC,256,30,27,1,Guard,0,None,0,0,0,0
[Aircraft]
0=Blue,PLANE,256,24,28,0,None,None,0,0,0,Guard,None,0
1=Amber,PLANE,256,34,29,0,None,None,0,0,0,Guard,None,0
${mode === "combat" ? "" : `[Tags]
LOSS=0,Scripted loss,LOSS
[Triggers]
LOSS=Amber,<none>,Timed scripted loss,0,1,1,1,0
[Events]
LOSS=1,13,0,1
[Actions]
LOSS=2,${actionId},0,${mode === "missing-house" ? 4482 : 4475},0,0,0,0,A,56,0,17,0,0,0,0,A
[VariableNames]
17=Completed,0`}`);
    // Authored water cells, not a fake replacement world or selection filter.
    for (const tile of map.tiles) if (tile && [ [29,25],[35,31] ].some(([x,y])=>tile.rx===x&&tile.ry===y)) tile.tileNum=1;
    const terrain = {getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes = new GameModes(new IniFile("[Battle]\n0=Battle,Scripted loss,local.ini,standard,yes"),()=>config);
    const game = GameFactory.create(map as any,terrain,config,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,
            humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");
    game.init(blue);game.start(); // Normal BotManager subscriber remains attached.
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});turns.init();
    const actions=new ActionsApi(game as any,factory,queue,blue);
    const events=new EventsApi(game.events);
    const observed:{target:number;attacker:{playerName:string;objId?:number;weaponName?:string}|null;tick:number}[]=[];
    events.subscribe(ApiEventType.ObjectDestroy,e=>{
        if(e.type===ApiEventType.ObjectDestroy)observed.push({target:Number(e.target),tick:game.currentTick,
            attacker:e.attackerInfo?{playerName:e.attackerInfo.playerName,objId:e.attackerInfo.objId===undefined?undefined:Number(e.attackerInfo.objId),weaponName:e.attackerInfo.weaponName}:null});
    });
    const initial=[...blue.getOwnedObjects(true),...amber.getOwnedObjects(true)] as any[];
    const objects=()=>initial.map(o=>({name:o.name,id:o.id,owner:o.owner.name,spawned:o.isSpawned,owned:o.owner.getOwnedObjects(true).includes(o),
        destroyed:o.isDestroyed,disposed:o.isDisposed,hp:o.healthTrait.getHitPoints()}));
    const stats=()=>[blue,amber].map(p=>({credits:p.credits,score:p.score,lost:p.getUnitsLost(),kills:p.getUnitsKilled()}));
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    try {
        const before=objects(),beforeStats=stats(),flagBefore=game.triggers.getLocalVariable(17);
        let combatSource:number|null=null,combatTarget:number|null=null;
        if(mode==="combat"){
            const source=initial.find(o=>o.owner===blue&&o.name==="ATTACKER"),target=initial.find(o=>o.owner===amber&&o.name==="MECHANIC");
            if(!source||!target)throw Error("Missing combat control");
            combatSource=source.id;combatTarget=target.id;
            actions.orderUnits([source.id],OrderType.Attack,target.id);
            for(let i=0;i<120&&!target.isDestroyed;i++)tick();
        }else{
            for(let i=0;i<40&&!game.triggers.getLocalVariable(17);i++)tick();
        }
        const completed=game.triggers.getLocalVariable(17),after=objects(),afterStats=stats(),tickAtCompletion=game.currentTick;
        // Execute a further turn: destruction must not wedge subsequent turns.
        tick();
        return {before,beforeStats,flagBefore,after,afterStats,completed,tickAtCompletion,nextTick:game.currentTick,observed,combatSource,combatTarget};
    }finally{events.dispose();turns.dispose();game.dispose();}
}
