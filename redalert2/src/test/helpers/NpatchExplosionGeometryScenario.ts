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
import { art,rules,solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "@/test/helpers/AuthoredNpatchSkirmish";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

/** Ground and airborne targets use ordinary authored game objects. Amber
 * actually orders its aircraft to fly; Blue shoots the structure or flyer.
 * The damage oracle records the exact world positions at detonation. */
export function startNpatchExplosionGeometryScenario(
    edition:NpatchEdition, flat?:boolean, spread=8, directAir=false, airborne=true, mixed?:"ordinary"|"shield"|"pulse",
) {
    const cfg=rules.clone(), graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
FlightLevel=300
[VAN]
Strength=1000
Armor=steel
ROT=100
Turret=yes
Sight=18
Primary=TestBlast
CanPassiveAquire=no
[TestBlast]
Damage=100
ROF=600
Range=18
Speed=100
Projectile=TestInstant
Warhead=TestBlastWH
[TestBlastWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=${spread}
PercentAtMax=0.2
AffectsAllies=no
AffectsOwner=no
${flat===undefined?"":"IsFlatExplosion="+(flat?"yes":"no")}
[TestInstant]
Inviso=yes
AG=yes
AA=yes
[AircraftTypes]
0=TESTFLYER
[TESTFLYER]
Strength=1000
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
FlightLevel=300
[DEPOT]
Strength=1000
[Clear]
Amphibious=100%
Track=100%
Wheel=100%
`));
    if(mixed)cfg.mergeWith(new IniFile(`[AttachEffectTypes]
0=BlastArmor
[BlastArmor]
Duration=20
ArmorMultiplier=2
[Warheads]
74=TestBlastWH
[TestBlastWH]
AttachEffect.AttachTypes=BlastArmor
${mixed==="pulse"?"EMEffect=yes":""}
[ShieldTypes]
0=BlastGuard
[BlastGuard]
Strength=150
Armor=steel
[TESTFLYER]
${mixed!=="ordinary"?"ShieldType=BlastGuard":""}
ImmuneToEMP=no
[VAN]
ImmuneToEMP=no
${mixed==="pulse"?"ShieldType=BlastGuard":""}
[DEPOT]
ImmuneToEMP=no`));
    graphics.mergeWith(new IniFile("[TESTFLYER]\nVoxel=yes\n"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored 3D explosion geometry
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
1=Amber,DEPOT,256,26,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,23,22,64,Guard,None,0,0,0,0,0,0
1=Amber,VAN,256,26,23,64,Guard,None,0,0,0,0,0,0
[Aircraft]
0=Amber,TESTFLYER,256,26,21,0,Guard,None,0,0,0,0,0,0,0
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics,false,mixed?"0.4.0.2":"none");
    const amber=game.getPlayerByName("Amber");
    const objs=game.world.getAllObjects() as any[];
    const shooter=objs.find(o=>o.name==="VAN"&&o.owner===local&&o.tile.rx===23);
    const flyer=objs.find(o=>o.name==="TESTFLYER"&&o.owner===amber);
    const witness=objs.find(o=>o.name==="VAN"&&o.owner===amber&&o.tile.rx===26&&o.tile.ry===23);
    const ground=objs.find(o=>o.name==="DEPOT"&&o.owner===amber);
    if(!shooter||!flyer||!witness||!ground)throw Error("Missing authored explosion fixture");
    const factory=new ActionFactory(), queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,amber.name);
    const enemyTurns=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});
    const enemyActions=new ActionsApi(game as any,factory,queue,amber);
    enemyTurns.init();
    const sample=(obj:any)=>({id:obj.id,hp:obj.healthTrait.getHitPoints(),zone:obj.zone,
        position:obj.position.worldPosition.toArray(),tile:[obj.tile.rx,obj.tile.ry],
        effect:obj.phobosInnateEffectTrait?.captureState?.()??null,shield:obj.phobosShieldTrait?.getHitPoints?.()??null,emp:obj.empTrait?.getRemainingFrames?.()??0});
    const impacts:any[]=[], shots:any[]=[];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{
        if(e.gameObject===shooter)shots.push({tick:game.currentTick,name:e.weapon.name});
    });
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{
        if(e.sourceObject===shooter)impacts.push({tick:game.currentTick,zone:e.zone,
            position:e.position.toArray(),elevation:e.elevation,air:sample(flyer),ground:sample(ground),witness:sample(witness)});
    });
    const read=()=>({tick:game.currentTick,air:sample(flyer),ground:sample(ground),witness:sample(witness),
        impacts:impacts.slice(),shots:shots.slice(),shooter:sample(shooter)});
    if(airborne){
        enemyActions.orderUnits([flyer.id],OrderType.Move,33,21);
        for(let i=0;i<160&&(flyer.zone!==ZoneType.Air||flyer.position.worldPosition.y<300);i++){
            enemyTurns.doGameTurn(game.currentTick*enemyTurns.getTurnMillis());
        }
        if(flyer.zone!==ZoneType.Air||flyer.position.worldPosition.y<300){
            enemyTurns.dispose();turns.dispose();game.dispose();
            throw Error("Authored aircraft did not take off");
        }
    }
    return {read,
        attack:()=>actions.orderUnits([shooter.id],OrderType.Attack,(directAir?flyer:ground).id),
        step:()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis()),
        dispose(){enemyTurns.dispose();turns.dispose();game.dispose();}
    };
}
