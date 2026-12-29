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
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {RadarTrait} from "@/game/trait/RadarTrait";
import {SuperWeaponsTrait} from "@/game/trait/SuperWeaponsTrait";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export type RadarScenarioMode="jammer"|"storms";
export type GroundMovementFixture="drive"|"foot"|"mech";
export function radarCheckpointScenario(mode:RadarScenarioMode,resume?:Replay,movementFixture?:GroundMovementFixture,idleFrequency?:number,scatterIdle=false){
    const storm=(name:string,delay:number,duration:number,outage:number)=>`[${name}]
Type=LightningStorm
IsPowered=no
RechargeTime=1
SW.InitialReady=yes
SW.FireIntoShroud=yes
SW.Deferment=${delay}
Lightning.Duration=${duration}
Lightning.HitDelay=0
Lightning.ScatterDelay=0
Lightning.ScatterCount=0
Lightning.RadarOutage=${outage}
Lightning.RadarOutageAffects=enemies`;
    const cfg=rules.clone().mergeWith(new IniFile(`[BuildingTypes]
1=RELAY
[RELAY]
Strength=1000
Armor=steel
Owner=Indigo,Ochre
Radar=yes
Sight=8
${movementFixture?"SpySat=yes":""}
${mode==="storms"?"SuperWeapon=STORMA\nSuperWeapon2=DECOY":""}
[DEPOT]
Strength=1000
Radar=yes
Sight=8
${movementFixture?"SpySat=yes":""}
${mode==="storms"?"SuperWeapon=STORMB":""}
[VAN]
Sight=8
Speed=8
ROT=15
CanPassiveAquire=no
RadarJamRadius=${mode==="jammer"&&!movementFixture?2:0}
${movementFixture==="mech"?"Locomotor=Mech":""}
${movementFixture==="foot"?"[MECHANIC]\nSpeed=8\nSight=8\nCanPassiveAquire=no":""}
[SuperWeaponTypes]
0=STORMA
1=STORMB
2=DECOY
${storm("STORMA",3,14,30)}
${storm("STORMB",6,25,8)}
[DECOY]
Type=UnitDelivery
IsPowered=no
RechargeTime=1
SW.InitialReady=yes
SW.FireIntoShroud=yes
SW.Deferment=30
Deliver.Types=VAN
Deliver.Owner=invoker`));
    if(idleFrequency!==undefined)cfg.mergeWith(new IniFile(`[AudioVisual]\nIdleActionFrequency=${idleFrequency}`));
    if(scatterIdle)cfg.mergeWith(new IniFile("[MECHANIC]\nFraidycat=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Radar checkpoint fixture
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
0=Blue,RELAY,256,18,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,22,22,0,None,0,0,1,Guard,0,0,0,0,0
${movementFixture==="foot"?"[Infantry]\n0=Blue,MECHANIC,256,19,22,1,Guard,0,None,0,0,0,0,0":"[Units]\n0=Blue,VAN,256,19,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0"}
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Radar fixture,fixture.ini,standard,yes"),()=>cfg);
    const humans=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const options={gameSpeed:5,gameMode:0,credits:2000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,
        cratesAppear:false,superWeapons:mode==="storms",humanPlayers:humans,aiPlayers:[]};
    const game=GameFactory.create(map as any,terrain,cfg,art.clone().mergeWith(new IniFile("[RELAY]\nFoundation=1x1")),
        new IniFile(),new IniFile(),[],71,1,options as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,
        "legacy","none","none");
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");
    game.init(blue);game.start();
    const replay=new Replay();replay.gameOpts=options;replay.name="Radar checkpoint fixture";
    if(resume)replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const recorder=new ReplayRecorder(game,replay);
    const controller=(owner:any,catchUp?:Replay)=>{
        const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,owner.name);
        // Replay the actual recorded commands from both houses through the
        // ordinary action factory; the test then displaces and invokes the
        // same canonical world/extension restore as the shipping container.
        const turns=new SoloPlayTurnManager(game,owner,queue,undefined,recorder,
            catchUp?{records:catchUp.actionRecords,untilTick:catchUp.finishedTick,actionFactory:factory}:undefined);
        turns.init();return {turns,api:new ActionsApi(game as any,factory,queue,owner)};
    };
    const b=controller(blue,resume),a=controller(amber);let active=b;
    const step=(n=1)=>{for(let i=0;i<n;i++)active.turns.doGameTurn(game.currentTick*active.turns.getTurnMillis());};
    const jammer=game.world.getAllObjects().find(o=>o.name===(movementFixture==="foot"?"MECHANIC":"VAN")&&o.owner===blue) as any;
    const worldRadar=game.traits.getAll().find((t:any)=>t instanceof RadarTrait) as RadarTrait;
    const worldEffects=game.traits.getAll().find((t:any)=>t instanceof SuperWeaponsTrait) as SuperWeaponsTrait;
    const status=()=>({tick:game.currentTick,hash:game.getHash(),radarHash:worldRadar.getHash(),
        blueDisabled:blue.radarTrait.isDisabled(),amberDisabled:amber.radarTrait.isDisabled(),
        jammer:{id:jammer.id,x:jammer.tile.rx,y:jammer.tile.ry},
        radar:captureExtensionState(game).radarState,effects:worldEffects.captureAresState().effects});
    const snapshot=()=>{const r=new Replay();Object.assign(r,{gameOpts:options,name:replay.name,actionRecords:replay.actionRecords.map(x=>({...x})),
        worldState:captureWorldState(game),extensionState:captureExtensionState(game)});r.finish(game.currentTick);return r.serialize();};
    const restore=(r:Replay)=>{
        restoreWorldState(game,r.worldState,{strict:true,createObject:(type,name)=>game.createObject(type,name),
            spawnObject:(obj,tile)=>game.restoreSpawnedObject(obj,tile),unspawnObject:obj=>game.restoreUnspawnedObject(obj)});
        restoreExtensionState(game,r.extensionState,{strict:true,superWeaponWorld:game});
        // The harness deliberately displaced five ticks without additional
        // commands. Subsequent snapshots still retain the recorded prefix.
    };
    return {game,blue,amber,worldRadar,worldEffects,step,state:status,snapshot,restore,moveActor:jammer,
        scatter:()=>{active=b;b.api.orderUnits([jammer.id],OrderType.Scatter);},
        move:(x:number,y:number)=>{active=b;b.api.orderUnits([jammer.id],OrderType.Move,x,y);},
        near:()=>{active=b;b.api.orderUnits([jammer.id],OrderType.Move,21,22);},
        far:()=>{active=b;b.api.orderUnits([jammer.id],OrderType.Move,19,22);},
        decoy:()=>{active=b;b.api.activateSuperWeapon("DECOY",{rx:18,ry:21});},
        stormA:()=>{active=b;b.api.activateSuperWeapon("STORMA",{rx:21,ry:21});},
        stormB:()=>{active=a;a.api.activateSuperWeapon("STORMB",{rx:19,ry:21});},
        dispose:()=>{b.turns.dispose();a.turns.dispose();game.dispose();}};
}
