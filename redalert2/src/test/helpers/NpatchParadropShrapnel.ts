import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {ParadropTask} from "@/game/gameobject/task/ParadropTask";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {art,rules,solidOverlayPack} from "./AuthoredRelayContent";

export interface ParadropShrapnelCase {route:"AmerParaDrop"|"ParaDrop";mode:"direct"|"area"|"primary";landed?:boolean;stock?:boolean}
export function runParadropShrapnel(cfg:ParadropShrapnelCase){
    const defs=rules.clone().mergeWith(new IniFile(`[General]
FlightLevel=256
ParadropPlane=PARACARRIER
ParadropRadius=1024
ParachuteMaxFallRate=-16
NoParachuteMaxFallRate=-16
AmerParaDropInf=FALLER
AmerParaDropNum=1
AllyParaDropInf=FALLER
AllyParaDropNum=1
[BuildingTypes]
1=AIRFIELD
[AIRFIELD]
SuperWeapon=GIVEDROP
Strength=1000
Owner=Indigo,Ochre
Power=100
Sight=16
[SuperWeaponTypes]
0=GIVEDROP
[GIVEDROP]
Type=${cfg.route}
RechargeTime=0.01
IsPowered=no
[AircraftTypes]
0=PARACARRIER
[PARACARRIER]
Speed=24
ROT=10
FlightLevel=256
Strength=200
Owner=Indigo,Ochre
Landable=no
AirportBound=no
MovementZone=Fly
SpeedType=Winged
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
[VehicleTypes]
1=WATCHER
2=ANCHOR
[WATCHER]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Sight=18
Speed=6
ROT=25
Turret=yes
Primary=GameParent
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[ANCHOR]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Sight=10
Speed=9
ROT=15
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[InfantryTypes]
1=FALLER
2=PEER
[FALLER]
Strength=100
Speed=6
Sight=10
Armor=none
Owner=Indigo,Ochre
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[PEER]
Strength=100
Speed=6
Sight=10
Armor=none
Owner=Indigo,Ochre
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[GameParent]
Damage=5
ROF=600
Range=15
Speed=100
Projectile=GameParentObject
Warhead=ParentWH
[GameParentObject]
Inviso=yes
AG=yes
AA=no
${cfg.mode==="primary"?"":"ShrapnelCount=3\nShrapnelWeapon=GameChild"}
[GameChild]
Damage=10
ROF=600
Range=3
Speed=100
Projectile=GameChildObject
Warhead=ChildWH
[GameChildObject]
Inviso=yes
AG=yes
AA=no
[Warheads]
1=ParentWH
2=ChildWH
[ParentWH]
CellSpread=${cfg.mode==="primary"?3:0}
PercentAtMax=1
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[ChildWH]
CellSpread=${cfg.mode==="area"?3:0}
PercentAtMax=1
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[Clear]
Wheel=100%
Track=100%
Winged=100%
Foot=100%
`));
    const graphics=art.clone().mergeWith(new IniFile("[AIRFIELD]\nFoundation=1x1\n[ANCHOR]\nVoxel=yes\n[WATCHER]\nVoxel=yes\n[FALLER]\n[PEER]\n[PARACARRIER]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored infantry drop and child-effect eligibility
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
0=Blue,AIRFIELD,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,31,24,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Amber,WATCHER,256,25,24,0,Guard,None,0,0,0,0,0,0
1=Blue,ANCHOR,256,21,22,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,PEER,256,20,23,1,Guard,0,None,0,0,0,0
`);
    const {game,local,turns,actions}=startAuthoredNpatchSkirmish(defs,map,cfg.stock?"none":"extended-169",graphics);
    const enemy=game.getPlayerByName("Amber"),objects=game.world.getAllObjects() as any[];
    const watcher=objects.find(o=>o.name==="WATCHER"),anchor=objects.find(o=>o.name==="ANCHOR"),peer=objects.find(o=>o.name==="PEER");
    if(!watcher||!anchor||!peer)throw Error("Missing fixture participants");
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,enemy.name);
    const remote=new SoloPlayTurnManager(game,enemy,queue,undefined,{recordActions(){}});remote.init();
    const enemyActions=new ActionsApi(game as any,factory,queue,enemy);
    let subject:any;
    const shots:any[]=[],children:any[]=[],damage:any[]=[],spawns:any[]=[],landings:any[]=[],detonations:any[]=[],rows:any[]=[];
    const fall=(o:any)=>o.unitOrderTrait.getCurrentTask() instanceof ParadropTask;
    const unit=(o:any)=>({id:o.id,owner:o.owner.name,cell:[o.tile.rx,o.tile.ry],alt:o.position.worldPosition.y,stance:o.stance,
        zone:o.zone,hp:o.healthTrait.getHitPoints(),fall:fall(o),spawned:o.isSpawned,destroyed:o.isDestroyed,
        occupied:game.map.tileOccupation.isTileOccupiedBy(o.tile,o),ground:game.map.tileOccupation.getGroundObjectsOnTile(o.tile).includes(o)});
    game.events.subscribe(EventType.SuperWeaponActivate,(e:any)=>{if(e.owner===local)landings.push({tick:game.currentTick,cell:[e.atTile.rx,e.atTile.ry]});});
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{
        const o=e.gameObject;
        if(o.name==="FALLER"&&o.owner===local){subject=o;spawns.push({tick:game.currentTick,unit:unit(o)});}
        if(o.isProjectile?.()&&o.name==="GameChildObject")children.push({tick:game.currentTick,id:o.id,target:o.target.obj?.id??null,
            targetCell:[o.target.tile.rx,o.target.tile.ry],owner:o.fromPlayer.name,child:o.isShrapnel,subject:subject&&unit(subject)});
    });
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===watcher)shots.push({tick:game.currentTick,source:watcher.id,weapon:e.weapon.rules.name});});
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(e.sourcePlayer===enemy)detonations.push({tick:game.currentTick,target:e.target.obj?.id??null,
        cell:[e.centerTile.rx,e.centerTile.ry],source:e.sourceObject?.id??null,subject:subject&&unit(subject)});});
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{if([subject,anchor,peer].includes(e.target))damage.push({tick:game.currentTick,target:e.target.id,
        owner:e.attacker?.player?.name??null,source:e.attacker?.obj?.id??null,weapon:e.attacker?.weapon?.rules?.name??null,
        amount:e.damageHitPoints,hp:e.target.healthTrait.getHitPoints(),unit:unit(e.target)});});
    const state=()=>({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),subject:subject?unit(subject):null,anchor:unit(anchor),peer:unit(peer),
        shots:shots.length,children:children.length,damage:damage.length,detonations:detonations.length});
    const step=(actor=turns)=>{actor.doGameTurn(game.currentTick*actor.getTurnMillis());rows.push(state());};
    const settle=(n:number,actor=turns)=>{for(let i=0;i<n;i++)step(actor);};
    const until=(p:()=>boolean,label:string,actor=turns,max=350)=>{for(let i=0;i<max&&!p();i++)step(actor);if(!p())throw Error(label+" "+JSON.stringify(state()));};
    try{
        settle(30);actions.activateSuperWeapon("GIVEDROP",{rx:24,ry:22});step();
        until(()=>subject&&fall(subject),"No actual falling infantry");
        const first=state();settle(2);
        if(cfg.landed)until(()=>!fall(subject)&&subject.stance!==StanceType.Paradrop,"No actual landed infantry");
        const before=state();
        enemyActions.orderUnits([watcher.id],OrderType.Attack,anchor.id);
        until(()=>shots.length>0,"No actual ordinary parent shot",remote,30);
        settle(6,remote);enemyActions.orderUnits([watcher.id],OrderType.Stop);step(remote);
        const after=state();
        settle(35);
        return {cfg,paradropStance:StanceType.Paradrop,first,before,after,final:state(),ids:{subject:subject.id,anchor:anchor.id,peer:peer.id,watcher:watcher.id},
            rows,shots,children,damage,spawns,landings,detonations};
    }finally{remote.dispose();turns.dispose();game.dispose();}
}
