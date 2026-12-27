import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
export type GroundedTransportOptions={edition?:NpatchEdition;fly?:boolean;explode?:boolean;chance?:number;crashable?:boolean;deathWeapon?:boolean;blocked?:boolean};
export function startGroundedTransport({edition="extended-169",fly=false,explode=false,chance,crashable=true,deathWeapon=false,blocked=false}:GroundedTransportOptions={}){
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
FlightLevel=400
[VehicleTypes]
1=HELICON
2=FIRER
3=BLOCKER
[BLOCKER]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Speed=10
ROT=15
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
SpeedType=Track
MovementZone=Normal
CanPassiveAquire=no
[HELICON]
Strength=100
Cost=400
Armor=steel
Owner=Indigo,Ochre
Speed=12
ROT=15
Sight=9
Landable=yes
MovementZone=Fly
Locomotor={92612C46-F71F-11d1-AC9F-006008055BB5}
SpeedType=Winged
JumpJet=yes
ConsideredAircraft=yes
Crashable=${crashable?"yes":"no"}
BalloonHover=no
JumpjetHeight=400
JumpjetClimb=30
JumpjetCrash=25
AirportBound=no
MoveToShroud=yes
Passengers=2
SizeLimit=2
Crewed=no
Explodes=${explode?"yes":"no"}
${chance===undefined?"":"Survivor.PassengerChance="+chance}
${deathWeapon||explode?"DeathWeapon=Collapse":""}
CanPassiveAquire=no
CanRetaliate=no
[InfantryTypes]
1=RIDER
[RIDER]
Strength=100
Armor=light
Owner=Indigo,Ochre
Speed=6
Sight=5
Size=1
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
[FIRER]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=20
Primary=Strike
Turret=yes
CanPassiveAquire=no
CanRetaliate=no
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
SpeedType=Track
MovementZone=Normal
[Strike]
Damage=200
ROF=600
Range=14
Speed=100
Projectile=Flash
Warhead=DAMAGE
[Collapse]
Damage=1
ROF=600
Range=1
Speed=100
Projectile=Flash
Warhead=DAMAGE
[Flash]
Inviso=yes
AG=yes
AA=yes
[Clear]
Track=100%
Wheel=100%
Foot=100%
Winged=100%`));
    const graphics=art.clone().mergeWith(new IniFile("[HELICON]\nVoxel=yes\n[FIRER]\nVoxel=yes\n[BLOCKER]\nVoxel=yes\n[RIDER]"));
    const ring=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]];
    const map=new MapFile().fromString(`[Basic]
Name=Authored helicopter transport escape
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
1=27024
[Structures]
0=Blue,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,29,25,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,HELICON,256,22,22,64,Guard,None,0,0,0,0,0,0
1=Amber,FIRER,256,27,22,192,Guard,None,0,0,0,0,0,0
${blocked?ring.map(([dx,dy],i)=>`${i+2}=Blue,BLOCKER,256,${22+dx*3},${22+dy*3},64,Guard,None,0,0,0,0,0,0`).join("\n"):""}
[Infantry]
0=Blue,RIDER,256,20,22,1,Guard,0,None,0,0,0,0
1=Blue,RIDER,256,20,23,2,Guard,0,None,0,0,0,0
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const amber=game.getPlayerByName("Amber"),all=game.world.getAllObjects() as any[];
    const host=all.find(o=>o.name==="HELICON"),fire=all.find(o=>o.name==="FIRER"),riders=all.filter(o=>o.name==="RIDER").sort((a,b)=>a.id-b.id);
    if(!host||!fire||riders.length!==2)throw Error("Missing authored transport fixture");
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const remote=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});remote.init();
    const enemyActions=new ActionsApi(game as any,factory,queue,amber);let active=turns;
    const unit=(o:any)=>({id:o.id,hp:o.healthTrait.getHitPoints(),tile:[o.tile?.rx,o.tile?.ry],zone:o.zone,alt:o.position.worldPosition.y,
        spawned:o.isSpawned,dead:o.isDestroyed,crashing:o.isCrashing,limbo:!!o.limboData,owner:o.owner.name,
        tasks:o.unitOrderTrait?.getTasks().map((t:any)=>t.constructor.name)??[],
        canonical:game.world.hasObjectId(o.id)&&game.getObjectById(o.id)===o,
        inMap:!!o.tile&&game.map.getObjectsOnTile(o.tile).includes(o)});
    const events:any[]=[];
    const add=(kind:string,e:any,o:any)=>events.push({kind,tick:game.currentTick,id:o.id,host:unit(host),killer:e.attackerInfo?.obj?.id??e.attacker?.obj?.id??null,riders:riders.map(unit)});
    game.events.subscribe(EventType.ObjectCrashing,(e:any)=>{if(e.gameObject===host)add("crash",e,host);});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===host||riders.includes(e.target))add("death",e,e.target);});
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{const o=e.gameObject??e.target;if(riders.includes(o))add("spawn",e,o);});
    game.events.subscribe(EventType.LeaveTransport,(e:any)=>{if((e.target??e.gameObject??e.transport)===host)add("leave",e,host);});
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target===host)add("damage",e,host);});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===fire)add("fire",e,fire);});
    const read=()=>({tick:game.currentTick,hash:game.getHash(),host:unit(host),riders:riders.map(unit),
        hold:host.transportTrait.units.map((x:any)=>x.id),ledger:{blueKilled:local.getUnitsKilled(),blueLost:local.getUnitsLost(),amberKilled:amber.getUnitsKilled(),amberLost:amber.getUnitsLost()},
        fire:fire.id,owned:riders.map(o=>local.getOwnedObjects(true).includes(o))});
    const step=(n=1)=>{while(n-->0)active.doGameTurn(game.currentTick*active.getTurnMillis());};
    const until=(p:()=>boolean,label:string,n=400)=>{for(let i=0;i<n&&!p();i++)step();if(!p())throw Error(label+" "+JSON.stringify(read()));};
    const dispose=()=>{remote.dispose();turns.dispose();game.dispose();};
    try{
        step(20);for(const rider of riders){actions.orderUnits([rider.id],OrderType.EnterTransport,host.id);until(()=>host.transportTrait.units.includes(rider),"Actual passenger boarding");}
        step(6);const boarded=read();
        const blockers=all.filter(o=>o.name==="BLOCKER").sort((a,b)=>a.id-b.id);
        if(blocked){
            blockers.forEach((o,i)=>actions.orderUnits([o.id],OrderType.Move,22+ring[i][0],22+ring[i][1]));
            until(()=>blockers.every((o,i)=>o.tile.rx===22+ring[i][0]&&o.tile.ry===22+ring[i][1]&&o.moveTrait.isIdle()),"Eight actual blockers deployed");
        }
        if(fly){actions.orderUnits([host.id],OrderType.Move,24,24);until(()=>host.zone===ZoneType.Air&&host.position.worldPosition.y>=200,"Actual takeoff");}
        const before=read();
        const escapeTiles=riders.map(rider=>[...ring,[0,0]].map(([dx,dy])=>{
            const tile=game.map.tiles.getByMapCoords(host.tile.rx+dx,host.tile.ry+dy)!;
            return {tile:[tile.rx,tile.ry],passable:game.map.terrain.getPassableSpeed(tile,rider.rules.speedType,true,false)>0,
                occupants:game.map.terrain.findObstacles({tile,onBridge:undefined},rider).map(o=>o.obj.id)};
        }));
        const kill=()=>{active=remote;enemyActions.orderUnits([fire.id],OrderType.Attack,host.id);};
        return {game,host,riders,fire,local,amber,events,boarded,before,blockers:blockers.map(unit),escapeTiles,read,step,until,kill,actions,dispose};
    }catch(e){dispose();throw e;}
}
export function runGroundedTransport(cfg:GroundedTransportOptions={}){
    const a=startGroundedTransport(cfg);
    try{
        a.kill();const hashes:number[]=[];let crash:ReturnType<typeof a.read>|undefined;
        for(let i=0;i<500&&!a.host.isDestroyed;i++){a.step();const s=a.read();if(!crash&&s.host.crashing)crash=s;hashes.push(s.hash);}
        const death=a.read();for(let i=0;i<80;i++){a.step();hashes.push(a.game.getHash());}
        return {boarded:a.boarded,before:a.before,blockers:a.blockers,escapeTiles:a.escapeTiles,crash,death,after:a.read(),events:a.events,hashes};
    }finally{a.dispose();}
}
