import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { EventType } from "@/game/event/EventType";
import { OrderType } from "@/game/order/OrderType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { art, rules, solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "@/test/helpers/AuthoredNpatchSkirmish";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

// Ordinary map aircraft and vehicle. Amber's move action makes the aircraft
// take off through its locomotor; Blue then gives a normal attack order.
export function startNpatchAircraftDeathScenario(edition:NpatchEdition, explodes?:boolean, hit=25, airborne=true) {
    const cfg=rules.clone(), graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
FlightLevel=400
[VAN]
Primary=TestHit
Sight=9
ROT=15
Turret=yes
CanPassiveAquire=no
[TestHit]
Damage=${hit}
ROF=600
Range=10
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[TestInstant]
Inviso=yes
AG=yes
AA=yes
[AircraftTypes]
0=TESTFLYER
[TESTFLYER]
Strength=10
Armor=steel
Cost=400
Owner=Indigo,Ochre
Speed=12
ROT=15
Sight=6
Landable=yes
MovementZone=Fly
IsSelectableCombatant=yes
MoveToShroud=yes
AirportBound=no
CanPassiveAquire=no
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
FlightLevel=400
Primary=TestEffect
DeathWeapon=TestEffect
${explodes===undefined?"":"Explodes="+(explodes?"yes":"no")}
[Clear]
Amphibious=100%
Track=100%
Wheel=100%
[TestEffect]
Damage=1
ROF=400
Range=1
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
`));
    graphics.mergeWith(new IniFile("[TESTFLYER]\nVoxel=yes\n"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored aircraft destruction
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
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,31,24,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,22,22,0,Guard,None,0,0,0,0,0,0
[Aircraft]
0=Amber,TESTFLYER,256,26,22,0,Guard,None,0,0,0,0,0,0,0
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const amber=game.getPlayerByName("Amber");
    const objects=game.world.getAllObjects() as any[];
    const shooter=objects.find(o=>o.name==="VAN"&&o.owner===local);
    const flyer=objects.find(o=>o.name==="TESTFLYER"&&o.owner===amber);
    if(!shooter||!flyer) throw Error("Missing fixture aircraft or attacker");
    const factory=new ActionFactory(), queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,amber.name);
    const otherTurns=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});
    const otherActions=new ActionsApi(game as any,factory,queue,amber);
    otherTurns.init();
    const events:any[]=[];
    const sample=(event:string)=>({event,tick:game.currentTick,elevation:flyer.position.worldPosition.y,
        zone:flyer.zone,crashing:flyer.isCrashing});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{
        if(e.gameObject===shooter)events.push(sample("shot"));
        if(e.gameObject===flyer&&e.weapon.name==="TestEffect")events.push(sample("effect"));
    });
    game.events.subscribe(EventType.ObjectCrashing,(e:any)=>{if(e.gameObject===flyer)events.push(sample("crash"));});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===flyer)events.push({...sample("destroy"), attacker:e.attackerInfo?.obj?.name, attributed:e.attackerInfo?.obj===shooter});});
    const read=()=>({tick:game.currentTick,hp:flyer.healthTrait.getHitPoints(),
        elevation:flyer.position.worldPosition.y,zone:flyer.zone,crashing:flyer.isCrashing,
        destroyed:flyer.isDestroyed, present:game.world.hasObjectId(flyer.id), tile:[flyer.tile?.rx,flyer.tile?.ry], events:events.slice()});
    try {
        if(airborne) {
            otherActions.orderUnits([flyer.id],OrderType.Move,29,23);
            for(let i=0;i<200&&(flyer.zone!==ZoneType.Air||flyer.position.worldPosition.y<400);i++) {
                otherTurns.doGameTurn(game.currentTick*otherTurns.getTurnMillis());
            }
            if(flyer.zone!==ZoneType.Air||flyer.position.worldPosition.y<400)
                throw Error("Fixture aircraft failed to fly: "+JSON.stringify(read()));
        }
    } catch(e) {otherTurns.dispose();turns.dispose();game.dispose();throw e;}
    otherTurns.dispose();
    return {
        read,
        attack:()=>actions.orderUnits([shooter.id],OrderType.Attack,flyer.id),
        step:()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis()),
        dispose(){turns.dispose();game.dispose();}
    };
}
