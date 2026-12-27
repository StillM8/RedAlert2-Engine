import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { BoxedVar } from "@/util/BoxedVar";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { EventType } from "@/game/event/EventType";
import { OrderType } from "@/game/order/OrderType";
import { MoveOrder } from "@/game/order/MoveOrder";
import { getStanceTransitionSequenceBy, getStillSequenceBy } from "@/game/gameobject/infantry/sequenceMap";
import { rules,art,solidOverlayPack } from "./AuthoredRelayContent";

export interface SwimCase {stock?:boolean;land?:boolean;fearless?:boolean;preventScatter?:boolean;move?:boolean;fromShore?:boolean}
export function runSwimmingSuppression(cfg:SwimCase={}){
    const defs=rules.clone().mergeWith(new IniFile(`[VehicleTypes]
0=VAN
[VAN]
Primary=TAGSHOT
ROT=20
Sight=12
CanPassiveAquire=no
CanRetaliate=no
[InfantryTypes]
1=SWIMMER
[SWIMMER]
Strength=300
Armor=none
Owner=Indigo,Ochre
MovementZone=Amphibious
SpeedType=Amphibious
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Speed=8
Sight=10
Fearless=${cfg.fearless?"yes":"no"}
CanPassiveAquire=no
CanRetaliate=no
[TAGSHOT]
Damage=20
Range=12
Speed=100
ROF=5
FireOnce=yes
Projectile=SPARK
Warhead=TagWH
[SPARK]
Inviso=yes
AG=yes
[Warheads]
1=TagWH
[TagWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
PreventScatter=${cfg.preventScatter?"yes":"no"}
[Clear]
Amphibious=100%
Track=100%
[Water]
Amphibious=100%
Track=0%`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored swimmer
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
1=30026
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,20,20,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Amber,SWIMMER,256,${cfg.fromShore?21:24},22,1,Guard,0,None,0,0,0,0,0
`);
    if(!cfg.land)for(const t of map.tiles)if(t&&t.rx>=23&&t.rx<=28&&t.ry>=21&&t.ry<=25)t.tileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Swim,fixture.ini,standard,yes"),()=>defs);
    const humans=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,defs,art.clone().mergeWith(new IniFile("[SWIMMER]\nCrawls=yes")),new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers:humans,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",cfg.stock?"none":"extended-169");
    const local=game.getPlayerByName("Blue");game.init(local);game.start();
    const actor=local.getOwnedObjects().find(o=>o.name==="VAN")!, victim=game.getPlayerByName("Amber").getOwnedObjects().find(o=>o.name==="SWIMMER")!;
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(){}});turns.init();
    const actions=new ActionsApi(game as any,factory,queue,local);
    const read=()=>({tick:game.currentTick,zone:victim.zone,stance:victim.stance,
        suppressed:victim.suppressionTrait?.isSuppressed()??false,timer:(victim.suppressionTrait?.captureState()?.suppressionTicks??0) as number,
        hp:victim.healthTrait.getHitPoints(),position:victim.position.getMapPosition().toArray(),tile:[victim.tile.rx,victim.tile.ry],
        stillSequence:getStillSequenceBy(victim.zone,victim.stance),idle:victim.moveTrait.isIdle(),hash:game.getHash()});
    const shots:number[]=[],impacts:number[]=[];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===actor)shots.push(game.currentTick);});
    game.events.subscribe(EventType.ObjectAttacked,(e:any)=>{if(e.target===victim)impacts.push(game.currentTick);});
    const step=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const wait=(predicate:()=>boolean,max=200)=>{for(let i=0;i<max&&!predicate();i++)step();if(!predicate())throw Error("Condition timeout "+JSON.stringify(read()));};
    // A legal MoveOrder is used for the enemy's fixture-side movement. It
    // enters the same unit-order runner as a validated player command.
    const move=(x:number,y:number)=>{
        const tile=game.map.tiles.getByMapCoords(x,y);
        const order=new MoveOrder(game,game.map,game.getUnitSelection()).set(victim,game.createTarget(undefined,tile));
        if(!order.isValid()||!order.isAllowed())throw Error("Move order not legal");
        victim.unitOrderTrait.addOrder(order);
    };
    try{
        if(cfg.fromShore){move(24,22);wait(()=>victim.tile.rx===24&&victim.tile.ry===22&&victim.moveTrait.isIdle());}
        for(let n=0;n<10;n++)step();
        const before=read();actions.orderUnits([actor.id],OrderType.Attack,victim.id);
        wait(()=>victim.healthTrait.getHitPoints()<300);
        const hit=read(),transition=getStanceTransitionSequenceBy(before.stance,hit.stance);
        if(cfg.move)move(27,22);
        const after=[] as ReturnType<typeof read>[];
        for(let i=0;i<35;i++){step();after.push(read());}
        return {before,hit,after,shots,impacts,transition:transition??null};
    } finally {turns.dispose();game.dispose();}
}
