import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {ParadropTask} from "@/game/gameobject/task/ParadropTask";
import {Coords} from "@/game/Coords";
import {Box2} from "@/game/math/Box2";
import {Vector2} from "@/game/math/Vector2";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {art,rules,solidOverlayPack} from "./AuthoredRelayContent";

export interface ParadropPlacementCase {route:"AmerParaDrop"|"ParaDrop";kill?:boolean;count?:number;stock?:boolean;infantry?:boolean;groundOnly?:boolean}
export function runParadropPlacement(cfg:ParadropPlacementCase){
    const count=cfg.count??1,payload=cfg.infantry?"MECHANIC":"PACKER";
    const defs=rules.clone().mergeWith(new IniFile(`[General]
FlightLevel=256
ParadropPlane=PARACARRIER
ParadropRadius=1024
ParachuteMaxFallRate=-16
NoParachuteMaxFallRate=-16
AmerParaDropInf=${payload}
AmerParaDropNum=${count}
AllyParaDropInf=${payload}
AllyParaDropNum=${count}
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
1=PACKER
2=WATCHER
3=ROVER
[PACKER]
Speed=9
Strength=150
Armor=steel
ROT=15
CanPassiveAquire=no
CanRetaliate=no
Owner=Indigo,Ochre
Sight=10
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[WATCHER]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Sight=18
Speed=6
ROT=25
Turret=yes
Primary=ProbeHit
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[ProbeHit]
Damage=200
ROF=600
Range=15
Speed=100
Projectile=ProbeFlash
Warhead=DAMAGE
[ProbeFlash]
Inviso=yes
AA=${cfg.groundOnly?"no":"yes"}
AG=${cfg.groundOnly?"yes":"no"}
[ROVER]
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
1=WALKER
[WALKER]
Strength=100
Speed=9
Sight=8
Owner=Indigo,Ochre
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[Clear]
Wheel=100%
Track=100%
Winged=100%
Foot=100%
`));
    const graphics=art.clone().mergeWith(new IniFile("[AIRFIELD]\nFoundation=1x1\n[PACKER]\nVoxel=yes\n[ROVER]\nVoxel=yes\n[WATCHER]\nVoxel=yes\n[WALKER]\n[PARACARRIER]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored vehicle drop placement and tile reuse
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
1=Blue,ROVER,256,21,24,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,WALKER,256,20,24,1,Guard,0,None,0,0,0,0
`);
    const {game,local,turns,actions}=startAuthoredNpatchSkirmish(defs,map,cfg.stock?"none":"extended-169",graphics);
    const enemy=game.getPlayerByName("Amber"),objects=game.world.getAllObjects() as any[];
    const watcher=objects.find(o=>o.name==="WATCHER"),rover=objects.find(o=>o.name==="ROVER"),walker=objects.find(o=>o.name==="WALKER");
    if(!watcher||!rover||!walker)throw Error("Missing authored tile-reuse participants");
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,enemy.name);
    const remote=new SoloPlayTurnManager(game,enemy,queue,undefined,{recordActions(){}});remote.init();
    const enemyActions=new ActionsApi(game as any,factory,queue,enemy);
    const known:any[]=[],spawns:any[]=[],planeIds:number[]=[],launches:any[]=[],shots:any[]=[],damage:any[]=[],deaths:any[]=[],unspawns:any[]=[],rows:any[]=[],reuse:any[]=[];
    const fall=(o:any)=>o.unitOrderTrait.getCurrentTask() instanceof ParadropTask;
    const unit=(o:any)=>({id:o.id,owner:o.owner.name,cell:[o.tile.rx,o.tile.ry],offset:o.position.getTileOffset().toArray(),
        position:o.position.worldPosition.toArray(),subCell:o.position.subCell,desired:o.position.desiredSubCell,alt:o.position.worldPosition.y,
        zone:o.zone,onBridge:o.onBridge,hp:o.healthTrait.getHitPoints(),spawned:o.isSpawned,destroyed:o.isDestroyed,
        fall:fall(o),idle:o.moveTrait.isIdle(),reservations:o.moveTrait.captureState().reservedPathNodes,
        tileOccupied:game.map.tileOccupation.isTileOccupiedBy(o.tile,o),
        ground:game.map.tileOccupation.getGroundObjectsOnTile(o.tile).includes(o),
        air:game.map.tileOccupation.getAirObjectsOnTile(o.tile).includes(o)});
    const tileState=(t:any)=>({cell:[t.rx,t.ry],objects:game.map.tileOccupation.getObjectsOnTile(t).map((o:any)=>o.id).sort((a,b)=>a-b),
        ground:game.map.tileOccupation.getGroundObjectsOnTile(t).map((o:any)=>o.id).sort((a,b)=>a-b),
        air:game.map.tileOccupation.getAirObjectsOnTile(t).map((o:any)=>o.id).sort((a,b)=>a-b),
        roverObstacles:game.map.terrain.findObstacles({tile:t,onBridge:false},rover).map((o:any)=>o.obj.id).sort((a,b)=>a-b),
        walkerObstacles:game.map.terrain.findObstacles({tile:t,onBridge:false},walker).map((o:any)=>o.obj.id).sort((a,b)=>a-b)});
    const worldIds=()=>game.world.getAllObjects().map((o:any)=>o.id).sort((a:number,b:number)=>a-b);
    const globalRefs=(o:any)=>{
        const size=game.map.tiles.getMapSize();
        const cells=game.map.tiles.getAll().filter((t:any)=>game.map.tileOccupation.isTileOccupiedBy(t,o)).map((t:any)=>[t.rx,t.ry]);
        return {world:game.world.hasObjectId(o.id),owned:local.getOwnedObjects(true).includes(o),
            index:game.map.technosByTile.queryRange(new Box2(new Vector2(0,0),new Vector2(size.width,size.height))).includes(o),cells};
    };
    game.events.subscribe(EventType.SuperWeaponActivate,(e:any)=>{if(e.owner===local)launches.push({tick:game.currentTick,owner:e.owner.name,cell:[e.atTile.rx,e.atTile.ry]});});
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{
        const o=e.gameObject;
        if(o.name==="PARACARRIER")planeIds.push(o.id);
        if(o.name===payload&&o.owner===local&&(o.isVehicle()||o.isInfantry())){
            known.push(o);spawns.push({tick:game.currentTick,unit:unit(o),refs:globalRefs(o)});
        }
    });
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===watcher)shots.push({tick:game.currentTick,source:watcher.id,weapon:e.weapon.rules.name});});
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(known.includes(e.target))damage.push({tick:game.currentTick,target:e.target.id,source:e.attacker?.obj?.id??null,
        owner:e.attacker?.player?.name??null,amount:e.damageHitPoints,prev:e.prevHealth,health:e.currentHealth,alt:e.target.position.worldPosition.y,fall:fall(e.target)});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(known.includes(e.target))deaths.push({tick:game.currentTick,target:e.target.id,source:e.attackerInfo?.obj?.id,
        owner:e.attackerInfo?.player?.name,weapon:e.attackerInfo?.weapon?.rules?.name,air:e.attackerInfo?.weapon?.projectileRules?.isAntiAir,
        alt:e.target.position.worldPosition.y,zone:e.target.zone,fall:fall(e.target),hp:e.target.healthTrait.getHitPoints(),cell:[e.target.tile.rx,e.target.tile.ry]});});
    game.events.subscribe(EventType.ObjectUnspawn,(e:any)=>{if(known.includes(e.gameObject))unspawns.push({tick:game.currentTick,id:e.gameObject.id,refs:globalRefs(e.gameObject),
        cell:[e.gameObject.tile.rx,e.gameObject.tile.ry]});});
    const state=()=>({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),payloads:known.filter(o=>game.world.hasObjectId(o.id)).map(unit),
        plane:game.world.getAllObjects().filter((o:any)=>o.name==="PARACARRIER").map((o:any)=>({id:o.id,cell:[o.tile.rx,o.tile.ry],alt:o.position.worldPosition.y})),
        rover:unit(rover),walker:unit(walker),shots:shots.length,damage:damage.length,deaths:deaths.length,unspawns:unspawns.length});
    const step=(actor=turns)=>{actor.doGameTurn(game.currentTick*actor.getTurnMillis());rows.push(state());};
    const settle=(n:number,actor=turns)=>{for(let i=0;i<n;i++)step(actor);};
    const until=(p:()=>boolean,label:string,actor=turns,max=350)=>{for(let i=0;i<max&&!p();i++)step(actor);if(!p())throw Error(label+" "+JSON.stringify(state()));};
    const move=(o:any,t:any)=>{actions.orderUnits([o.id],OrderType.Move,t.rx,t.ry);
        until(()=>o.tile===t&&o.moveTrait.isIdle(),o.name+" did not reach the actual reuse cell");};
    const neighbors=(t:any,o:any)=>[[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dy])=>game.map.tiles.getByMapCoords(t.rx+dx,t.ry+dy))
        .filter((q:any)=>q&&game.map.mapBounds.isWithinBounds(q)&&game.map.terrain.getPassableSpeed(q,o.rules.speedType,o.isInfantry(),false)>0&&
            !game.map.terrain.findObstacles({tile:q,onBridge:false},o).length);
    let first:any,landing:any,deathCleanup:any,former:any;
    try{
        settle(30);actions.activateSuperWeapon("GIVEDROP",{rx:24,ry:22});step();
        if(cfg.stock&&!cfg.infantry){settle(250);return {cfg,count,payload,half:Coords.LEPTONS_PER_TILE/2,airZone:ZoneType.Air,groundZone:ZoneType.Ground,
            watcher:watcher.id,rover:rover.id,walker:walker.id,rows,launches,planeIds,spawns,shots,damage,deaths,unspawns,reuse,first,landing,deathCleanup,former,final:state(),worldIds:worldIds()};}
        until(()=>known.length>0&&fall(known[0]),"No actual falling payload");
        const subject=known[0],tile=subject.tile;
        first={tick:game.currentTick,unit:unit(subject),tile:tileState(tile),refs:globalRefs(subject)};
        // Let the actual fall advance first so the lethal test is neither
        // the spawn phase nor a grounded unit.
        settle(2);
        const mid={tick:game.currentTick,unit:unit(subject),tile:tileState(tile)};
        if(cfg.kill||cfg.groundOnly){
            enemyActions.orderUnits([watcher.id],OrderType.Attack,subject.id);
            if(cfg.kill){
                until(()=>subject.isDestroyed,"Actual in-air targeted removal failed",remote,20);
                deathCleanup={tick:game.currentTick,refs:globalRefs(subject),tile:tileState(tile),reservations:subject.moveTrait.captureState().reservedPathNodes};
                enemyActions.orderUnits([watcher.id],OrderType.Stop);step(remote);
            }else{
                // The explicit ground-only order must not hit the descending
                // target. Observe several live Air samples then stop.
                settle(3,remote);enemyActions.orderUnits([watcher.id],OrderType.Stop);step(remote);
            }
        }
        if(cfg.kill){
            until(()=>known.length===count&&known.slice(1).every(o=>o.isSpawned&&!fall(o)),"Other actual payload did not settle");
            former={tick:game.currentTick,tile:tileState(tile),refs:globalRefs(subject)};
        }else{
            until(()=>known.length===count&&known.every(o=>o.isSpawned&&!fall(o)&&o.zone===ZoneType.Ground),"Actual landing did not settle");
            landing={tick:game.currentTick,units:known.map(unit),tile:tileState(tile),refs:globalRefs(subject)};
            if(cfg.infantry){settle(12);return {cfg,count,payload,half:Coords.LEPTONS_PER_TILE/2,airZone:ZoneType.Air,groundZone:ZoneType.Ground,
                watcher:watcher.id,rover:rover.id,walker:walker.id,rows,launches,planeIds,spawns,shots,damage,deaths,unspawns,reuse,first,mid,landing,deathCleanup,former,final:state(),worldIds:worldIds()};}
            const away=neighbors(tile,subject)[0];if(!away)throw Error("No cell for ordinary landed vehicle egress");
            move(subject,away);
            former={tick:game.currentTick,tile:tileState(tile),refs:globalRefs(subject)};
        }
        move(rover,tile);
        reuse.push({name:"rover",tick:game.currentTick,unit:unit(rover),tile:tileState(tile)});
        const away=neighbors(tile,rover)[0];if(!away)throw Error("No exit from actual reused cell");
        move(rover,away);
        reuse.push({name:"rover-left",tick:game.currentTick,unit:unit(rover),tile:tileState(tile)});
        move(walker,tile);
        reuse.push({name:"walker",tick:game.currentTick,unit:unit(walker),tile:tileState(tile)});
        settle(8);
        return {cfg,count,payload,half:Coords.LEPTONS_PER_TILE/2,airZone:ZoneType.Air,groundZone:ZoneType.Ground,
            watcher:watcher.id,rover:rover.id,walker:walker.id,rows,launches,planeIds,spawns,shots,damage,deaths,unspawns,reuse,first,mid,landing,deathCleanup,former,final:state(),worldIds:worldIds()};
    }finally{turns.dispose();remote.dispose();game.dispose();}
}
