import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameStatus } from "@/game/Game";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { GameModes } from "@/game/ini/GameModes";
import { OrderType } from "@/game/order/OrderType";
import { TriggerConditionFactory } from "@/game/trigger/TriggerConditionFactory";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { BoxedVar } from "@/util/BoxedVar";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

// The first player uses ordinary serialized Attack orders to destroy the
// second player's starting base vehicle and (optionally) its marked infantry.
// No direct defeat, asset removal, health or score manipulation.
export function keepAliveSkirmish(buildingTags: string, infantryTags: string, shortGame=true) {
    const ini = rules.clone();
    ini.mergeWith(new IniFile(`[DEPOT]
${buildingTags}
[MECHANIC]
${infantryTags}
[VAN]
KeepAlive=no
Turret=yes
Sight=16
ROT=10
Primary=BenchShot
IsSelectableCombatant=yes
CanPassiveAquire=no
CanRetaliate=no
[BenchShot]
Damage=200
ROF=6
Range=18
Speed=100
Projectile=BenchInstant
Warhead=DAMAGE
[BenchInstant]
Inviso=yes
AG=yes`));
    const map = new MapFile().fromString(`[Basic]
Name=Short game ownership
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
0=Amber,DEPOT,256,25,22,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Amber,MECHANIC,256,23,23,1,Guard,0,None,0,0,0,0`);
    const terrain = {getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}), isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes = new GameModes(new IniFile("[Battle]\n0=Battle,Short game bench,fixture.ini,standard,yes"),()=>ini);
    const players = ["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game = GameFactory.create(map as any,terrain,ini,art,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:0,unitCount:0,maxSlots:2,shortGame,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers:players,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const attacker = game.getPlayerByName("Blue"), defender = game.getPlayerByName("Amber");
    game.init(attacker); game.start();
    const base = defender.getOwnedObjects().find(o=>o.name==="VAN")!;
    const gun = attacker.getOwnedObjects().find(o=>o.name==="VAN")!;
    const inf = defender.getOwnedObjects().find(o=>o.name==="MECHANIC")!;
    const building = defender.getOwnedObjects().find(o=>o.name==="DEPOT")!;
    if (!base||!gun||!inf||!building) throw Error("Invalid skirmish fixture");
    const events = [87,88].map(type => new TriggerConditionFactory().create({type,params:[0,"Amber"]},{}));
    const check = () => events.map(e=>e.check(game,[]));
    const factory = new ActionFactory(), queue = new ActionQueue();
    new ActionFactoryReg().register(factory,game,attacker.name);
    const turns=new SoloPlayTurnManager(game,attacker,queue,undefined,{recordActions(){}});
    turns.init();
    const api=new ActionsApi(game as any,factory,queue,attacker);
    const ticks=(n:number)=>{for(let i=0;i<n && game.status!==GameStatus.Ended;i++) turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
    const destroy=(o:any)=>{
        api.orderUnits([gun.id],OrderType.Attack,o.id);
        for(let i=0;i<180&&!o.isDestroyed&&game.status!==GameStatus.Ended;i++) ticks(1);
        if(!o.isDestroyed) throw Error("Attack order failed for "+o.name);
    };
    try {
        ticks(30);
        const pre={lost:defender.defeated,events:check()};
        destroy(base); ticks(40);
        const afterBase={lost:defender.defeated,events:check(),unit:inf.isSpawned,building:building.isSpawned};
        if(!defender.defeated) {destroy(inf); ticks(40);}
        return {pre,afterBase,afterInfantry:{lost:defender.defeated,events:check(),ended:game.status===GameStatus.Ended,attackerWon:game.status===GameStatus.Ended&&!attacker.defeated}};
    } finally {turns.dispose();game.dispose();}
}
