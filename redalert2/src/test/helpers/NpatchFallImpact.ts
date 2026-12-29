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

// Actual airborne target by ordinary movement, then a lethal player order.
export function startFallImpactScenario(edition:NpatchEdition,kind:"aircraft"|"vehicle"|"infantry"="aircraft",balloon=false,hit=25) {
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
[${kind==="aircraft"?"AircraftTypes":kind==="vehicle"?"VehicleTypes":"InfantryTypes"}]
1=TESTFLYER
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
Locomotor=${kind==="aircraft"?"{4A582746-9839-11d1-B709-00A024DDAFD1}":"{92612C46-F71F-11d1-AC9F-006008055BB5}"}
SpeedType=Winged
JumpJet=${kind==="aircraft"?"no":"yes"}
Crashable=yes
BalloonHover=${balloon?"yes":"no"}
JumpjetHeight=400
JumpjetClimb=30
JumpjetCrash=25
FlightLevel=400
Primary=TestEffect
DeathWeapon=TestEffect

[Clear]
Amphibious=100%
Track=100%
Wheel=100%
[TestEffect]
Damage=20
ROF=400
Range=1
Speed=100
Projectile=TestInstant
Warhead=FALLFX
[Warheads]
1=FALLFX
[FALLFX]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=6
PercentAtMax=100%
AffectsAllies=yes
[BuildingTypes]
1=WITNESS
[WITNESS]
Strength=100
Armor=steel
Owner=Indigo,Ochre
`));
    graphics.mergeWith(new IniFile(`[TESTFLYER]\nVoxel=${kind==="infantry"?"no":"yes"}\n[WITNESS]\nFoundation=1x1`));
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
2=Amber,WITNESS,256,27,24,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,22,22,0,Guard,None,0,0,0,0,0,0
${kind==="vehicle"?"1=Amber,TESTFLYER,256,26,22,0,Guard,None,0,0,0,0,0,0":kind==="infantry"?"[Infantry]\n0=Amber,TESTFLYER,256,26,22,1,Guard,0,None,0,0,0,0":"[Aircraft]\n0=Amber,TESTFLYER,256,26,22,0,Guard,None,0,0,0,0,0,0,0"}
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const amber=game.getPlayerByName("Amber");
    const objects=game.world.getAllObjects() as any[];
    const shooter=objects.find(o=>o.name==="VAN"&&o.owner===local);
    const flyer=objects.find(o=>o.name==="TESTFLYER"&&o.owner===amber);
    if(!shooter||!flyer) throw Error("Missing airborne fixture or attacker");
    const factory=new ActionFactory(), queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,amber.name);
    const otherTurns=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});
    const otherActions=new ActionsApi(game as any,factory,queue,amber);
    otherTurns.init();
    const witness=objects.find(o=>o.name==="WITNESS")!,events:any[]=[];
    const witnessHp=()=>witness.healthTrait.getHitPoints();
    const impacts:any[]=[];
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{
        if(e.sourceObject===flyer)impacts.push({tick:game.currentTick,elevation:e.elevation,cell:[e.centerTile?.rx,e.centerTile?.ry],house:e.sourcePlayer?.name});
    });
    game.events.subscribe(EventType.HealthChange,(e:any)=>{if(e.target===witness)events.push({event:"witness",tick:game.currentTick,hp:witnessHp()});});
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
        witnessHp:witnessHp(),impacts:impacts.slice(),destroyed:flyer.isDestroyed, present:game.world.hasObjectId(flyer.id), tile:[flyer.tile?.rx,flyer.tile?.ry], events:events.slice()});
    try {
        {
            otherActions.orderUnits([flyer.id],OrderType.Move,29,23);
            for(let i=0;i<200&&(flyer.zone!==ZoneType.Air||flyer.position.worldPosition.y<400);i++) {
                otherTurns.doGameTurn(game.currentTick*otherTurns.getTurnMillis());
            }
            if(flyer.zone!==ZoneType.Air||flyer.position.worldPosition.y<400)
                throw Error("Fixture unit failed to fly: "+JSON.stringify(read()));
        }
    } catch(e) {otherTurns.dispose();turns.dispose();game.dispose();throw e;}
    otherTurns.dispose();
    return {game,
        read,
        attack:()=>actions.orderUnits([shooter.id],OrderType.Attack,flyer.id),
        step:()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis()),
        dispose(){turns.dispose();game.dispose();}
    };
}

export function runFallImpact(...params:Parameters<typeof startFallImpactScenario>) {
    const m=startFallImpactScenario(...params);
    try { const before=m.read();m.attack();let crash:any;
        for(let i=0;i<500&&!m.read().destroyed;i++){m.step();const state=m.read();if(!crash&&state.crashing)crash=state;}
        const death=m.read();for(let i=0;i<45;i++)m.step();return {before,crash,death,after:m.read()};
    }finally{m.dispose();}
}
