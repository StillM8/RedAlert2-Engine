import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {OrderType} from "@/game/order/OrderType";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EventType} from "@/game/event/EventType";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export interface ParasiteConfig {remove?:string; damage?:number; verses?:number; stock?:boolean; area?:boolean;
    delay?:boolean; noOwner?:boolean; organic?:boolean; npatch?:boolean; rocker?:boolean; shield?:boolean; unqualifiedZero?:boolean; sonicFlag?:string; }
export function parasiteRemovalBattle(cfg:ParasiteConfig={},resume?:Replay){
    const damage=cfg.damage??-20;
    const defs=rules.clone().mergeWith(new IniFile(`[VAN]
Strength=500
Armor=steel
ROT=15
Sight=8
Parasiteable=yes
CanPassiveAquire=no
${cfg.shield?"ShieldType=Barrier":""}
[VehicleTypes]
1=DRONE
2=CLEANER
[DRONE]
Strength=100
Armor=light
Speed=6
ROT=15
Sight=9
Owner=Indigo,Ochre
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Primary=Infect
CanPassiveAquire=no
Organic=${cfg.organic?"yes":"no"}
[Infect]
Range=8
Damage=8
ROF=120
Speed=100
Projectile=Flash
Warhead=InfestWH
LimboLaunch=yes
[CLEANER]
Strength=300
Armor=steel
Speed=6
ROT=15
Sight=9
Owner=Indigo,Ochre
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Primary=Clean
CanPassiveAquire=no
[Clean]
Range=9
Damage=${damage}
ROF=600
Speed=${cfg.delay?12:100}
Projectile=${cfg.sonicFlag!==undefined?"Wave":cfg.delay?"Slow":"Flash"}
${cfg.sonicFlag!==undefined?"IsSonic=yes\nAmbientDamage=10":""}
Warhead=CleanWH
[Flash]
Inviso=yes
AG=yes
[Wave]
AG=yes
[Slow]
Arcing=yes
AG=yes
[Warheads]
70=InfestWH
71=CleanWH
[InfestWH]
Parasite=yes
Paralyzes=1
${cfg.rocker?"Rocker=yes":""}
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[CleanWH]
${cfg.sonicFlag!==undefined?"Sonic=yes\nNonprovocative="+cfg.sonicFlag:""}
Verses=100%,100%,100%,100%,100%,100%,100%,${cfg.verses??100}%,100%,100%,100%
${cfg.remove===undefined?"":"RemoveParasite="+cfg.remove}
AllowZeroDamage=${cfg.unqualifiedZero?"no":"yes"}
AffectsOwner=${cfg.noOwner?"no":"yes"}
CellSpread=${cfg.area?0.8:0}
PercentAtMax=1
[ShieldTypes]
0=Barrier
[Barrier]
Strength=30
Armor=light
[DEPOT]
Strength=4000
SuperWeapon=CleanPulse
[SuperWeaponTypes]
1=CleanPulse
[CleanPulse]
Type=GenericWarhead
Action=Custom
IsPowered=no
RechargeTime=1
SW.InitialReady=yes
DisableableFromShell=no
SW.AffectsHouse=owner
SW.AffectsTarget=all
SW.Warhead=CleanWH
SW.Damage=${damage}
SW.Deferment=0`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored parasite care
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
0=Blue,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,26,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,DRONE,256,19,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
1=Amber,VAN,256,22,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
2=Amber,CLEANER,256,26,22,192,Guard,None,0,-1,0,0,0,-1,None,None,None,0
`);
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Parasite care,fixture.ini,standard,yes"),()=>defs);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const humans=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const options={gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,
        superWeapons:true,humanPlayers:humans,aiPlayers:[]};
    const game=GameFactory.create(map as any,terrain,defs,art.clone().mergeWith(new IniFile("[DRONE]\nVoxel=yes\n[CLEANER]\nVoxel=yes")),
        new IniFile(),new IniFile(),[],71,1,options as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",cfg.npatch?"extended-169":"none",cfg.stock?"none":"0.4.0.2");
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");
    game.init(blue);game.start();
    const objects=game.world.getAllObjects() as any[],drone=objects.find(o=>o.name==="DRONE"),host=objects.find(o=>o.name==="VAN"),cleaner=objects.find(o=>o.name==="CLEANER");
    if(!drone||!host||!cleaner)throw Error("Missing authored units");
    const replay=new Replay();replay.gameOpts=options;replay.name="Parasite care";if(resume)replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const factory=new ActionFactory(),one=new ActionQueue(),two=new ActionQueue();new ActionFactoryReg().register(factory,game,blue.name);
    const recorder=new ReplayRecorder(game,replay);
    const b=new SoloPlayTurnManager(game,blue,one,undefined,recorder,resume?{records:resume.actionRecords,untilTick:resume.finishedTick,actionFactory:factory,extensionState:resume.extensionState,worldState:resume.worldState,
        restoreWorldState:s=>restoreWorldState(game,s,{strict:true,createObject:(t,n)=>game.createObject(t,n),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t),unspawnObject:o=>game.restoreUnspawnedObject(o)}),
        restoreExtensionState:s=>restoreExtensionState(game,s,{strict:true,superWeaponWorld:game})}:undefined);
    const a=new SoloPlayTurnManager(game,amber,two,undefined,recorder);b.init();a.init();let active=b;
    const blueActions=new ActionsApi(game as any,factory,one,blue),amberActions=new ActionsApi(game as any,factory,two,amber);
    const events={impacts:0,killed:0};game.events.subscribe(EventType.WarheadDetonate,()=>events.impacts++);
    game.events.subscribe(EventType.ObjectDestroy,e=>{if(e.target===drone)events.killed++;});
    const read=()=>({tick:game.currentTick,hash:game.getHash(),hostHP:host.healthTrait.getHitPoints(),shield:host.phobosShieldTrait?.getHitPoints()??null,
        parasiteId:host.parasiteableTrait.getParasite()?.id??null,infested:host.parasiteableTrait.isInfested(),
        paralyzed:host.parasiteableTrait.isParalyzed(),moveDisabled:host.moveTrait.isDisabled(),droned:drone.isDestroyed,
        droneSpawned:drone.isSpawned,droneOwned:blue.getOwnedObjects(true).includes(drone),hostTile:[host.tile.rx,host.tile.ry],
        parasiteState:host.parasiteableTrait.captureState(),shots:game.world.getAllObjects().filter(o=>o.name==="Slow").length});
    const step=(n=1)=>{for(let i=0;i<n;i++)active.doGameTurn(game.currentTick*active.getTurnMillis());};
    return {game,blue,amber,drone,host,cleaner,events,read,step,
        infect:()=>{active=b;blueActions.orderUnits([drone.id],OrderType.Attack,host.id);},
        clean:()=>{active=a;if(cfg.area)amberActions.activateSuperWeapon("CleanPulse",{rx:22,ry:22});
            else amberActions.orderUnits([cleaner.id],damage<0?OrderType.Attack:OrderType.ForceAttack,host.id);},
        move:()=>{active=a;amberActions.orderUnits([host.id],OrderType.Move,24,24);},
        snapshot(){const r=new Replay();Object.assign(r,{gameOpts:options,actionRecords:replay.actionRecords.map(x=>({...x})),
            worldState:captureWorldState(game),extensionState:captureExtensionState(game)});r.finish(game.currentTick);return r.serialize();},
        dispose(){a.dispose();b.dispose();game.dispose();}
    };
}
