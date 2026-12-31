// Authored skirmish: actual transport entry, equipment, shot and evacuation.
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {FacingUtil} from "@/game/gameobject/unit/FacingUtil";
import {MovePositionHelper} from "@/game/gameobject/unit/MovePositionHelper";
import {EvacuateTransportTask} from "@/game/gameobject/task/EvacuateTransportTask";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export type OpenTransportCase = "default"|"primary-bonus"|"secondary-bonus"|"elite-secondary"|
    "missing-secondary"|"closed-transport"|"unsafe-secondary"|"no-multiplier"|"audited-global";

export function startOpenTransportScenario(testCase: OpenTransportCase, overrides: IniFile | { overlay?: string | IniFile; npatchEdition?: "none" | "extended-169"; evacuationRing?: "front"|"rear"|"blocked" } = {}) {
    const options = overrides instanceof IniFile ? { overlay: overrides } : overrides;
    const evacuationRing=options.evacuationRing;
    if(evacuationRing&&(testCase!=="closed-transport"||options.npatchEdition!=="none"))
        throw Error("Evacuation geometry requires an ordinary stock closed carrier");
    const center=[22,22],opening=[22,evacuationRing==="front"?21:23];
    const ring=Array.from({length:9},(_,i)=>[center[0]+i%3-1,center[1]+Math.floor(i/3)-1])
        .filter(([x,y])=>x!==center[0]||y!==center[1]);
    const walls=ring.filter(([x,y])=>x!==opening[0]||y!==opening[1]);
    const config=rules.clone(), authoredArt=art.clone();
    config.mergeWith(new IniFile(`[VAN]
Strength=200
Armor=steel
ROT=10
Turret=yes
IsSelectableCombatant=yes
Sight=6
Speed=6
Owner=Indigo,Ochre
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Passengers=2
SizeLimit=2
OpenTopped=${testCase==="closed-transport"?"no":"yes"}
Primary=OwnShot
CanPassiveAquire=no
[CombatDamage]
${testCase==="default"||testCase==="no-multiplier"?"":testCase==="audited-global"?"OpenToppedDamageMultiplier=1.1":"OpenToppedDamageMultiplier=1.5"}
OpenToppedRangeBonus=1
[InfantryTypes]
1=RIDER
[RIDER]
Strength=100
Armor=steel
Sight=4
Speed=6
Size=1
Cost=100
Owner=Indigo,Ochre
Trainable=yes
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
Primary=RiderPrimary
${testCase==="missing-secondary"?"":testCase==="unsafe-secondary"?"Secondary=UnsafeShot":"Secondary=RiderSecondary"}
EliteSecondary=RiderEliteSecondary
${testCase==="default"?"":`OpenTransportWeapon=${testCase==="primary-bonus"?0:1}`}
[OwnShot]
Damage=10
ROF=300
Range=8
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[RiderPrimary]
Damage=20
ROF=300
Range=5
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[RiderSecondary]
Damage=${testCase==="audited-global"?100:40}
ROF=300
Range=5
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[RiderEliteSecondary]
Damage=60
ROF=300
Range=5
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[UnsafeShot]
Damage=70
ROF=300
Range=5
Speed=100
Projectile=TestInstant
Warhead=UNSAFE
[UNSAFE]
MindControl=yes
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[TestInstant]
Inviso=yes
AG=yes
AA=no
[DEPOT]
Strength=1000
`));
    if (options.overlay) config.mergeWith(typeof options.overlay === "string" ? new IniFile(options.overlay) : options.overlay);
    authoredArt.mergeWith(new IniFile("[RIDER]\n"));
    if(evacuationRing){
        config.mergeWith(new IniFile(`[BuildingTypes]
1=RINGWALL
[RINGWALL]
Strength=500
Owner=Indigo,Ochre
TechLevel=-1
Sight=1
[VehicleTypes]
1=RINGBLOCKER
[RINGBLOCKER]
Strength=200
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=4
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
[RIDER]
SpeedType=Foot
[Clear]
Foot=100%
Track=100%
Wheel=100%`));
        authoredArt.mergeWith(new IniFile("[RINGWALL]\nFoundation=1x1\n[RINGBLOCKER]\nVoxel=yes"));
    }
    const map=new MapFile().fromString(`[Basic]
Name=Transport weapon test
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
${evacuationRing?walls.map(([x,y],i)=>(i+1)+"=Blue,RINGWALL,256,"+x+","+y+",0,None,0,0,1,Guard,0,0,0,0,0").join("\n"):""}
[Units]
0=Blue,VAN,256,22,22,0,Guard,None,0,0,0,0,0,0
${evacuationRing==="blocked"?"1=Blue,RINGBLOCKER,256,24,24,0,Guard,None,0,0,0,0,0,0":""}
[Infantry]
0=Blue,RIDER,256,${evacuationRing?"22,"+(evacuationRing==="front"?20:24):"20,22"},1,Guard,0,None,${testCase==="elite-secondary"?2:0},0,0,0,0
1=Amber,MECHANIC,256,26,24,1,Guard,0,None,0,0,0,0,0
`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Transport test,local.ini,standard,yes"),()=>config);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,config,authoredArt,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"ares-authored",options.npatchEdition);
    const local=game.getPlayerByName("Blue");game.init(local);game.start();
    const all=game.world.getAllObjects();
    const van=all.find(o=>o.name==="VAN") as any, rider=all.find(o=>o.name==="RIDER") as any,
        target=all.find(o=>o.name==="DEPOT" && o.owner!==local) as any;
    if(!van||!rider||!target)throw Error("Authored objects missing");
    const factory=new ActionFactory(), queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,local.name);
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(){}});
    turns.init();
    const actions=new ActionsApi(game as any,factory,queue,local);
    const read=()=>({rank:rider.veteranLevel,passengers:van.transportTrait.units.length,
        weapon:van.primaryWeapon?.name??null,damage:van.primaryWeapon?.rules.damage??0,
        armedRiders:van.openToppedTrait?.getArmedPassengerCount()??0,
        hp:target.healthTrait.health,hitPoints:target.healthTrait.getHitPoints(),tick:game.currentTick,range:van.primaryWeapon?.range,
        tile:[van.tile.rx,van.tile.ry], direction:van.direction, turret:van.turretTrait?.captureState(),
        tasks:van.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name),
        cooldown:van.primaryWeapon?.getCooldownTicks(),state:van.attackTrait?.attackState});
    function step(n=1){for(let i=0;i<n;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis()); return read();}
    const evacuationProbe=()=>{
        if(!evacuationRing)throw Error("Missing authored evacuation ring");
        const pos=(o:any)=>[o.tile.rx,o.tile.ry],same=(a:number[],b:number[])=>a.join(",")===b.join(",");
        const wait=(predicate:()=>boolean,label:string,max=500)=>{
            for(let i=0;i<max&&!predicate();i++)step();
            if(!predicate())throw Error(label+" "+JSON.stringify(read()));
        };
        const entries:number[]=[],leaves:{tick:number;id:number}[]=[],spawns:{tick:number;id:number;at:number[]}[]=[],deaths:number[]=[];
        game.events.subscribe(EventType.EnterTransport,(e:any)=>{if(e.target===van)entries.push(game.currentTick);});
        game.events.subscribe(EventType.LeaveTransport,(e:any)=>{if(e.target===van)leaves.push({tick:game.currentTick,id:van.id});});
        game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{if(e.gameObject===rider)spawns.push({tick:game.currentTick,id:rider.id,at:pos(rider)});});
        game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===rider)deaths.push(rider.id);});
        const geometry=()=>ring.map(([x,y])=>{
            const tile=game.map.tiles.getByMapCoords(x,y)!;
            return {at:[x,y],legal:game.map.mapBounds.isWithinBounds(tile)&&
                game.map.terrain.getPassableSpeed(tile,rider.rules.speedType,true,false)>0&&
                new MovePositionHelper(game.map as any).isEligibleTile(tile,undefined,undefined,van.tile)&&
                !game.map.terrain.findObstacles({tile,onBridge:undefined},rider).length,
                obstacles:game.map.terrain.findObstacles({tile,onBridge:undefined},rider).map(o=>o.obj.id).sort((a,b)=>a-b)};
        });
        const snapshot=()=>({tick:game.currentTick,host:{id:van.id,tile:pos(van),direction:van.direction,hp:van.healthTrait.getHitPoints(),owner:van.owner.name},
            rider:{id:rider.id,spawned:rider.isSpawned,dead:rider.isDestroyed,limbo:!!rider.limboData,hp:rider.healthTrait.getHitPoints(),owner:rider.owner.name,tile:pos(rider)},
            hold:van.transportTrait.captureState(),entries:[...entries],leaves:[...leaves],spawns:[...spawns],deaths:[...deaths],geometry:geometry()});
        const before=snapshot();
        actions.orderUnits([rider.id],OrderType.EnterTransport,van.id);
        wait(()=>van.transportTrait.units.includes(rider),"Actual rider failed to enter");
        const boarded=snapshot();
        if(evacuationRing==="blocked"){
            const gate=all.find(o=>o.name==="RINGBLOCKER") as any;
            if(!gate)throw Error("Missing actual closing vehicle");
            actions.orderUnits([gate.id],OrderType.Move,opening[0],opening[1]);
            wait(()=>same(pos(gate),opening)&&gate.unitOrderTrait.isIdle(),"Actual gate failed to close sole opening");
        }
        const ready=snapshot();
        const front=FacingUtil.toMapCoords(van.direction),frontCell=[van.tile.rx+Math.sign(front.x),van.tile.ry+Math.sign(front.y)];
        const rearCell=[van.tile.rx-Math.sign(front.x),van.tile.ry-Math.sign(front.y)];
        if(!same(opening,evacuationRing==="front"?frontCell:rearCell))
            throw Error("Authored opening did not match actual facing "+JSON.stringify({opening,frontCell,rearCell,ready}));
        actions.orderUnits([van.id],OrderType.DeploySelected);
        wait(()=>van.unitOrderTrait.getCurrentTask() instanceof EvacuateTransportTask,"Actual soft Deploy did not start");
        wait(()=>van.unitOrderTrait.isIdle(),"Actual evacuation did not terminate");
        if(evacuationRing!=="blocked")wait(()=>rider.isSpawned&&rider.unitOrderTrait.isIdle(),"Actual rider did not finish evacuation movement");
        step(20);
        return {mode:evacuationRing,opening,frontCell,rearCell,before,boarded,ready,final:snapshot()};
    };
    return {game,target,read,step,evacuationProbe,readExperience:()=>({rider:rider.veteranTrait?.captureState()?.xp??0, van:van.veteranTrait?.captureState()?.xp??0}),board(){actions.orderUnits([rider.id],OrderType.EnterTransport,van.id);},
        attack(attackerId=van.id,targetId=target.id){actions.orderUnits([attackerId],OrderType.Attack,targetId);},
        stop(){actions.orderUnits([van.id],OrderType.Stop);},
        evacuate(){actions.orderUnits([van.id],OrderType.DeploySelected);},
        dispose(){turns.dispose();game.dispose();}};
}

// The two extensions use the same temporary passenger weapon, but answer
// different questions: how it fires and who receives experience for its kill.
const extendedTransportOverlay = `[General]
VeteranRatio=100
[VAN]
Cost=100
Trainable=yes
TrainPassengers=yes
OpenTopped.RangeBonus=3
OpenTopped.DamageMultiplier=2.5
[RIDER]
Trainable=yes
[RiderSecondary]
ROF=25
[DEPOT]
Strength=200
Cost=11
`;

export function startExtendedTransportScenario(edition: "none" | "extended-169") {
    return startOpenTransportScenario("secondary-bonus", { overlay: extendedTransportOverlay, npatchEdition: edition });
}
