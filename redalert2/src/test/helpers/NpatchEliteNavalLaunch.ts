import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {EventType} from "@/game/event/EventType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {BoxedVar} from "@/util/BoxedVar";
import {OrderType} from "@/game/order/OrderType";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {EliteNavalLaunchCase} from "./NpatchEliteNavalLaunchCases";
export {eliteNavalLaunchCases} from "./NpatchEliteNavalLaunchCases";

/** Engine-only symbolic game entity and payload attribution. The authored
 * child uses the normal existing fly movement path; no trajectory model,
 * physical system, or original art is involved in this qualification. */
export function eliteNavalLaunchBattle(c:EliteNavalLaunchCase){
    const defs=rules.clone().mergeWith(new IniFile(`[General]
VeteranRatio=1
CloakDelay=0.01
FlightLevel=400
DMislType=VIRTUALCHILD
DMislPauseFrames=12
DMislDamage=13
DMislEliteDamage=29
[CombatDamage]
DMislWarhead=NORMALWH
DMislEliteWarhead=ELITEWH
[BuildingTypes]
1=GAUGE
[DEPOT]
Strength=4000
Sight=12
[GAUGE]
Strength=200
Armor=steel
Cost=100
Owner=Indigo,Ochre
Sight=4
[VehicleTypes]
1=LAUNCHER
2=TRAINING
[LAUNCHER]
Strength=300
Cost=100
Armor=steel
Owner=Indigo,Ochre
Speed=8
ROT=15
Sight=15
Naval=yes
Underwater=yes
MovementZone=Water
SpeedType=Float
Locomotor={2BEA74E1-7CCA-11d3-BE14-00104B62A16C}
LandTargeting=2
NavalTargeting=0
Trainable=yes
Primary=SEAORDER
ElitePrimary=SEARANKED
Secondary=DISPATCH
${c.omittedElite?"":"EliteSecondary=DISPATCHELITE"}
Spawns=VIRTUALCHILD
SpawnsNumber=2
SpawnRegenRate=60
SpawnReloadRate=5
CanPassiveAquire=no
CanRetaliate=no
[TRAINING]
Strength=10
Cost=101
Armor=steel
Owner=Indigo,Ochre
Speed=5
ROT=15
Sight=4
Naval=yes
MovementZone=Water
SpeedType=Float
Locomotor={2BEA74E1-7CCA-11d3-BE14-00104B62A16C}
CanPassiveAquire=no
CanRetaliate=no
[AircraftTypes]
0=VIRTUALCHILD
[VIRTUALCHILD]
Strength=50
Armor=steel
Cost=50
Owner=Indigo,Ochre
Speed=12
ROT=15
Sight=6
Landable=no
AirportBound=no
MovementZone=Fly
SpeedType=Winged
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
MissileSpawn=yes
Spawned=yes
Trainable=no
Ammo=1
Selectable=no
CanPassiveAquire=no
CanRetaliate=no
[SEAORDER]
Damage=20
ROF=10
Range=8
Speed=100
Projectile=FLASH
Warhead=TRAINWH
FireOnce=yes
[SEARANKED]
Damage=20
ROF=10
Range=8
Speed=100
Projectile=FLASH
Warhead=TRAINWH
FireOnce=yes
[DISPATCH]
Damage=5
ROF=90
Range=10
Speed=100
Spawner=${c.noSpawner?"no":"yes"}
Projectile=FLASH
Warhead=${c.noSpawner?"DIRECTWH":"Special"}
[DISPATCHELITE]
Damage=7
ROF=90
Range=10
Speed=100
Spawner=${c.noSpawner?"no":"yes"}
Projectile=FLASH
Warhead=${c.noSpawner?"DIRECTWH":"Special"}
[FLASH]
Inviso=yes
AG=yes
[Warheads]
1=TRAINWH
2=NORMALWH
3=ELITEWH
4=DIRECTWH
[TRAINWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
[NORMALWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
[ELITEWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
[DIRECTWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
[Clear]
Float=0%
Track=100%
[Water]
Float=100%
Track=0%`));
    const graphics=art.clone().mergeWith(new IniFile("[GAUGE]\nFoundation=1x1\n[LAUNCHER]\nVoxel=yes\n[TRAINING]\nVoxel=yes\n[VIRTUALCHILD]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored elite naval virtual launch selection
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
0=Blue,DEPOT,256,18,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,GAUGE,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,LAUNCHER,256,21,22,64,Guard,None,${c.rank},0,0,0,0,0
${c.earned?"1=Amber,TRAINING,256,23,22,64,Guard,None,0,0,0,0,0,0":""}
${c.earned===2?"2=Amber,TRAINING,256,24,23,64,Guard,None,0,0,0,0,0,0":""}`);
    for(const t of map.tiles)if(t&&t.rx>=18&&t.rx<=25&&t.ry>=21&&t.ry<=25)t.tileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),
        isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Ranked virtual launch,fixture.ini,standard,yes"),()=>defs);
    const humans=[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0},{name:"Amber",countryId:1,colorId:1,startPos:1,teamId:1}];
    const game=GameFactory.create(map as any,terrain,defs,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,
            superWeapons:false,humanPlayers:humans,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",c.stock?"none":"extended-169","none");
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");
    game.init(blue);game.start();
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,blue.name);
    const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});turns.init();
    const actions=new ActionsApi(game as any,factory,queue,blue);
    const launcher=blue.getOwnedObjects().find(o=>o.name==="LAUNCHER")!,gauge=amber.getOwnedObjects().find(o=>o.name==="GAUGE")!,
        training=amber.getOwnedObjects().filter(o=>o.name==="TRAINING").sort((a,b)=>a.id-b.id);
    // Read only the ordinary engine spawn-management state; never mint or
    // mutate a stored child, rank, payload, damage, or pending launch.
    const manager=launcher.airSpawnTrait as any;
    const trace:any[]=[],events:any[]=[],phases:any[]=[],commands:any[]=[];
    const rank=()=>launcher.veteranTrait.captureState();
    const child=(o:any)=>({id:o.id,name:o.name,owner:o.owner.name,spawned:o.isSpawned,limbo:!!o.limboData,
        rank:o.veteranTrait?.captureState()??null});
    const pending=()=>manager.missileLaunches.map((q:any)=>({child:q.missile.id,rule:q.warhead.rules.name,
        damage:q.damage,target:q.target.obj?.id??null}));
    const stored=()=>manager.storage.map(child),hp=()=>gauge.healthTrait.getHitPoints();
    game.events.subscribe(EventType.UnitPromote,(e:any)=>{if(e.target===launcher)events.push({kind:"promotion",tick:game.currentTick,level:e.level,
        rank:rank(),primary:launcher.primaryWeapon?.rules.name??null,secondary:launcher.secondaryWeapon?.rules.name??null,stored:stored().map((x:any)=>x.id),pending:pending()});});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===launcher)events.push({kind:"fire",tick:game.currentTick,
        source:launcher.id,rank:rank(),weapon:e.weapon.rules.name,slot:e.weapon.type,
        target:launcher.attackTrait.captureState().currentTargetId,spawner:e.weapon.rules.spawner,stored:stored().map((x:any)=>x.id)});});
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{const o=e.gameObject;if(o.name==="VIRTUALCHILD"){
        const q=o.missileSpawnTrait;
        events.push({kind:"child",tick:game.currentTick,id:o.id,type:o.name,owner:o.owner.name,rank:rank(),
            rule:q.warhead?.rules.name??null,damage:q.damage??null,parent:q.launcher?.id??null,pending:pending()});
    }});
    game.events.subscribe(EventType.ObjectUnspawn,(e:any)=>{if(e.gameObject.name==="VIRTUALCHILD")events.push({kind:"unspawn",tick:game.currentTick,id:e.gameObject.id});});
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(e.sourceObject===launcher||e.sourceObject?.name==="VIRTUALCHILD")
        events.push({kind:"impact",tick:game.currentTick,source:e.sourceObject.id,name:e.sourceObject.name,owner:e.sourcePlayer?.name??null,
            rule:e.target.rules.name,gaugeHp:hp(),trainingHp:training.map(o=>o.healthTrait.getHitPoints())});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(training.includes(e.target))events.push({kind:"kill",tick:game.currentTick,id:e.target.id,
        owner:e.attackerInfo?.player?.name??null,source:e.attackerInfo?.obj?.id??null,weapon:e.attackerInfo?.weapon?.rules.name??null});});
    const read=()=>({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),rank:rank(),hp:hp(),crewHp:launcher.healthTrait.getHitPoints(),
        zone:launcher.zone,cell:[launcher.tile.rx,launcher.tile.ry],submerged:launcher.submergibleTrait?.isSubmerged()??null,
        primary:launcher.primaryWeapon?.rules.name??null,secondary:launcher.secondaryWeapon?.rules.name??null,
        task:launcher.unitOrderTrait.getCurrentTask()?.getDeterministicState()??null,
        stored:stored(),available:manager.availableSpawns,pending:pending(),managed:manager.spawns.map(child),
        trainingHp:training.map(o=>o.healthTrait.getHitPoints()),trainingAlive:training.map(o=>o.isSpawned),
        score:[blue.score,amber.score],kills:[blue.getUnitsKilled(),amber.getUnitsKilled()],losses:[blue.getUnitsLost(),amber.getUnitsLost()],events:events.slice()});
    const step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());trace.push(read());};
    const until=(p:()=>boolean,msg:string,max=700)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error(msg+" "+JSON.stringify(read()));};
    const sample=(name:string)=>phases.push({name,...read()});
    const attack=(target:any)=>{commands.push({kind:"attack",tick:game.currentTick,source:launcher.id,target:target.id});actions.orderUnits([launcher.id],OrderType.Attack,target.id);};
    const stop=()=>{commands.push({kind:"stop",tick:game.currentTick,source:launcher.id});actions.orderUnits([launcher.id],OrderType.Stop);step();};
    try{
        sample("initial");for(let i=0;i<15;i++)step();sample("ready");
        for(let i=0;!c.transition&&i<training.length;i++){
            attack(training[i]);until(()=>training[i].isDestroyed,"Actual training kill did not occur");stop();sample("earned-"+(i+1));
        }
        const start=game.currentTick;
        attack(gauge);
        if(c.noSpawner){
            until(()=>events.some(e=>e.kind==="impact"&&e.rule==="DIRECTWH"),"Actual no-spawner shot absent");sample("direct");stop();
        }else{
            until(()=>events.filter(e=>e.kind==="child").length>=1,"Actual first managed child did not spawn");sample("first-child");
            if(c.transition){
                attack(training[0]);
                until(()=>training[0].isDestroyed,"Actual post-launch promotion kill did not occur");sample("promoted-after-launch");
                stop();attack(gauge);
            }
            until(()=>events.filter(e=>e.kind==="child").length>=2,"Actual second managed child did not spawn");sample("second-child");
            stop();
            until(()=>events.filter(e=>e.kind==="impact"&&e.name==="VIRTUALCHILD").length>=2,"Actual virtual child impacts absent");sample("impacts");
            until(()=>manager.availableSpawns===2,"Actual replacements did not load");sample("reloaded");
            if(c.reloadLaunch){
                attack(gauge);
                until(()=>events.filter(e=>e.kind==="child").length>=3,"Actual regenerated child launch absent");sample("replacement-child");
                stop();
                until(()=>events.filter(e=>e.kind==="impact"&&e.name==="VIRTUALCHILD").length>=3,"Actual regenerated child impact absent");sample("replacement-impact");
                until(()=>manager.availableSpawns===2,"Actual replacement slot did not load");sample("reloaded-again");
            }
        }
        for(let i=0;i<25;i++)step();sample("settled");
        const abstractRules=game.rules.general.dMisl as any,combat=game.rules.combatDamage as any;
        return {case:c.name,start,ids:{launcher:launcher.id,gauge:gauge.id,training:training.map(o=>o.id)},
            meta:{naval:launcher.rules.naval,underwater:launcher.rules.underwater,owner:launcher.owner.name,
                gaugeOwner:gauge.owner.name,spawnType:launcher.rules.spawns,spawnCount:launcher.rules.spawnsNumber,
                ordinary:abstractRules.damage,elite:abstractRules.eliteDamage,
                normalWarhead:combat.dMislWarhead,eliteWarhead:combat.dMislEliteWarhead},
            commands,phases,trace,events};
    }finally{turns.dispose();game.dispose();}
}
