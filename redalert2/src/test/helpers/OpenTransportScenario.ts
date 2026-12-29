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
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export type OpenTransportCase = "default"|"primary-bonus"|"secondary-bonus"|"elite-secondary"|
    "missing-secondary"|"closed-transport"|"unsafe-secondary"|"no-multiplier"|"audited-global";

export function startOpenTransportScenario(testCase: OpenTransportCase, overrides: IniFile | { overlay?: string | IniFile; npatchEdition?: "none" | "extended-169" } = {}) {
    const options = overrides instanceof IniFile ? { overlay: overrides } : overrides;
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
[Units]
0=Blue,VAN,256,22,22,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,RIDER,256,20,22,1,Guard,0,None,${testCase==="elite-secondary"?2:0},0,0,0,0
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
    return {game,target,read,step,readExperience:()=>({rider:rider.veteranTrait?.captureState()?.xp??0, van:van.veteranTrait?.captureState()?.xp??0}),board(){actions.orderUnits([rider.id],OrderType.EnterTransport,van.id);},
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
