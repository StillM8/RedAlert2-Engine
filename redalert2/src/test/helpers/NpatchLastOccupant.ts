import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameStatus} from "@/game/Game";
import {GameModes} from "@/game/ini/GameModes";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {BoxedVar} from "@/util/BoxedVar";
import {art,rules,solidOverlayPack} from "./AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
export interface LastOccupantOptions {edition?:NpatchEdition;shortGame?:boolean;anchor?:boolean;}
/** Authored multiplayer match with one significant Blue infantry and a
 * non-victory-counting urban shelter. Actual order queues govern occupation,
 * departure, loss of an anchor, and the final opponent-caused unit removal. */
export function startLastOccupant({edition="extended-169",shortGame=false,anchor=shortGame}:LastOccupantOptions={}){
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
RefundPercent=50%
[BuildingTypes]
1=SHELTER
[DEPOT]
Strength=300
Cost=100
Crewed=no
KeepAlive=yes
Sight=8
[SHELTER]
Strength=1000
Cost=200
Armor=steel
Owner=Indigo,Ochre
CanBeOccupied=yes
MaxNumberOccupants=1
Insignificant=yes
KeepAlive=no
Sight=6
[MECHANIC]
Strength=100
Cost=100
Engineer=no
Occupier=yes
CanPassiveAquire=no
CanRetaliate=no
Insignificant=no
KeepAlive=no
[VAN]
Strength=100
Speed=6
Sight=14
ROT=8
Turret=yes
CanPassiveAquire=no
CanRetaliate=no
Primary=GAME_MARK
[GAME_MARK]
Damage=200
Range=10
ROF=12
Speed=100
Projectile=GAME_INSTANT
Warhead=DAMAGE
[GAME_INSTANT]
Inviso=yes
AG=yes
AA=no
[Clear]
Track=100%
Wheel=100%
Foot=100%`));
    graphics.mergeWith(new IniFile("[SHELTER]\nFoundation=1x1"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored sole significant garrison occupant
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
0=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
1=Civilian,SHELTER,256,23,22,0,None,0,0,1,Guard,0,0,0,0,0
${anchor?"2=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Units]
0=Amber,VAN,256,27,24,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,24,22,1,Guard,0,None,0,0,0,0,0
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Last occupant,local.ini,standard,yes"),()=>cfg);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"ares-authored",edition);
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");
    game.init(blue);game.start();
    const controller=(owner:any)=>{
        const factory=new ActionFactory(),queue=new ActionQueue();
        new ActionFactoryReg().register(factory,game,blue.name);
        const turns=new SoloPlayTurnManager(game,owner,queue,undefined,{recordActions(){}});turns.init();
        return {turns,actions:new ActionsApi(game as any,factory,queue,owner)};
    };
    const local=controller(blue),remote=controller(amber);let active=local;
    const shelter=game.world.getAllObjects().find(o=>o.name==="SHELTER")!,soldier=blue.getOwnedObjects().find(o=>o.name==="MECHANIC")!,
        base=blue.getOwnedObjects().find(o=>o.name==="DEPOT"),startVehicle=blue.getOwnedObjects().find(o=>o.name==="VAN")!,opponent=amber.getOwnedObjects().find(o=>o.name==="VAN")!;
    if(!soldier||!shelter||!opponent||!startVehicle||!!base!==anchor)throw Error("Missing authored last-occupant fixture");
    const sales:{id:number;tick:number;credits:number}[]=[],neutral=shelter.owner.name,defeats:{owner:string;tick:number}[]=[],destructions:{id:number;tick:number;by:string|null}[]=[];
    game.events.subscribe(EventType.ObjectSell,(e:any)=>{if(e.target===base)sales.push({id:e.target.id,tick:game.currentTick,credits:blue.credits});});
    game.events.subscribe(EventType.PlayerDefeated,(e:any)=>defeats.push({owner:e.target.name,tick:game.currentTick}));
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{
        if(e.target===soldier||e.target===base||e.target===startVehicle)destructions.push({id:e.target.id,tick:game.currentTick,by:e.attackerInfo?.player?.name??null});
    });
    const records=()=>blue.getOwnedObjects(true).map((o:any)=>({id:o.id,name:o.name,significant:!o.rules.insignificant,
        keepAlive:!!o.rules.keepAlive,spawned:o.isSpawned,dead:o.isDestroyed,limbo:!!o.limboData,inTransport:!!o.limboData?.inTransport})).sort((a,b)=>a.id-b.id);
    const read=()=>({tick:game.currentTick,shortGame:game.gameOpts.shortGame,status:game.status,ended:game.status===GameStatus.Ended,
        blueDefeated:blue.defeated,blueObserver:blue.isObserver,amberDefeated:amber.defeated,combatant:blue.isCombatant(),
        soldier:{id:soldier.id,at:[soldier.tile.rx,soldier.tile.ry],hp:soldier.healthTrait.getHitPoints(),spawned:soldier.isSpawned,dead:soldier.isDestroyed},
        shelter:{id:shelter.id,owner:shelter.owner.name,neutral,occupants:shelter.garrisonTrait?.getOccupantsInEntryOrder().map(p=>p.id)??[],temporary:shelter.garrisonTrait?.isTemporarilyOccupied()},
        base:base?.id??null,credits:blue.credits,sales:sales.slice(),startVehicle:startVehicle.id,assets:records(),defeats:defeats.slice(),destructions:destructions.slice()});
    let trace:string[]|undefined;
    const beginTrace=()=>trace=[];
    const getTrace=()=>trace??[];
    const step=(n=1)=>{while(n-->0&&game.status!==GameStatus.Ended){
        active.turns.doGameTurn(game.currentTick*active.turns.getTurnMillis());
        if(trace)trace.push(JSON.stringify({state:read(),hash:game.getHash()}));
    }};
    const wait=(predicate:()=>boolean,label:string,max=400)=>{
        for(let i=0;i<max&&!predicate()&&game.status!==GameStatus.Ended;i++)step();
        if(!predicate())throw Error(label+" "+JSON.stringify(read()));
    };
    const removeStartVehicle=()=>{
        active=remote;remote.actions.orderUnits([opponent.id],OrderType.Attack,startVehicle.id);
        wait(()=>startVehicle.isDestroyed,"Actual starting vehicle removal failed");
        step(30);
    };
    const enter=()=>{
        active=local;local.actions.orderUnits([soldier.id],OrderType.Occupy,shelter.id);
        wait(()=>shelter.garrisonTrait.getOccupantCount()===1,"Last infantry didn't enter shelter");
    };
    const leave=()=>{
        active=local;local.actions.orderUnits([shelter.id],OrderType.Deploy,shelter.id);
        wait(()=>soldier.isSpawned&&shelter.garrisonTrait.getOccupantCount()===0,"Last infantry didn't evacuate");
        step(30);
    };
    const sell=()=>{
        if(!base)throw Error("Short game anchor missing");
        active=local;local.actions.sellBuilding(base.id);
        wait(()=>!game.world.hasObjectId(base.id),"Anchor sale did not complete");
        step(30);
    };
    const end=()=>{
        active=remote;remote.actions.orderUnits([opponent.id],OrderType.Attack,soldier.id);
        wait(()=>blue.defeated&&soldier.isDestroyed,"Actual final infantry loss did not defeat the house");
    };
    return {game,read,step,removeStartVehicle,enter,leave,sell,end,beginTrace,getTrace,dispose(){local.turns.dispose();remote.turns.dispose();game.dispose();}};
}
export function runLastOccupant(o:LastOccupantOptions={}){
    const g=startLastOccupant(o);
    try{
        g.step(30);const initial=g.read();g.removeStartVehicle();const before=g.read();g.enter();const entered=g.read();
        g.step(120);const held=g.read();
        if(o.shortGame){
            g.sell();return {initial,before,entered,held,afterSale:null,after:g.read(),left:null,reentered:null};
        }
        if(o.anchor)g.sell();
        const afterSale=g.read();
        g.leave();const left=g.read();g.enter();g.step(60);const reentered=g.read();
        g.leave();g.end();return {initial,before,entered,held,afterSale,left,reentered,after:g.read()};
    }finally{g.dispose();}
}

export function rebindLastOccupant(){
    const a=startLastOccupant(),b=startLastOccupant();
    try{
        for(const g of [a,b]){g.step(30);g.removeStartVehicle();g.enter();g.step(30);}
        restoreExtensionState(b.game,JSON.parse(JSON.stringify(captureExtensionState(a.game))),{strict:true,superWeaponWorld:b.game});
        const before=a.read(),initialEqual=a.game.getHash()===b.game.getHash()&&JSON.stringify(before)===JSON.stringify(b.read());
        for(const g of [a,b]){g.beginTrace();g.step(90);g.leave();g.end();}
        const left=a.getTrace(),right=b.getTrace();
        return {before,after:a.read(),compared:left.length,equal:initialEqual&&left.length===right.length&&left.every((v,i)=>v===right[i])};
    }finally{a.dispose();b.dispose();}
}
