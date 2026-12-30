import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { OrderType } from "@/game/order/OrderType";
import { EventType } from "@/game/event/EventType";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { art,rules,solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "@/test/helpers/AuthoredNpatchSkirmish";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import type { PhobosEdition } from "@/extensions/phobos/MissionVariables";

export type EmpClass="vehicle"|"infantry"|"building"|"aircraft";

/** Blue attacks normally. Amber can issue actual move and attack commands
 * while disabled or after recovery using the same deterministic turn queue.
 */
export function startNpatchLegacyEmpScenario(
    edition:NpatchEdition, kind:EmpClass="vehicle", targetRules="", area=false,
    verses=100, legacy=true, aresDuration=0, airborne=false,
    extra:{rules?:string;phobos?:PhobosEdition}={},
) {
    const cfg=rules.clone(), graphics=art.clone();
    const typeSection={vehicle:"VehicleTypes",infantry:"InfantryTypes",building:"BuildingTypes",aircraft:"AircraftTypes"}[kind];
    const classRules={
        vehicle:"Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}\nTurret=yes",
        infantry:"Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}\nMovementZone=Infantry",
        building:"Powered=no",
        aircraft:"Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}\nMovementZone=Fly\nLandable=yes\nAirportBound=no\nFlightLevel=400",
    }[kind];
    const typeRegistry=kind==="aircraft"?"0":"1";
    cfg.mergeWith(new IniFile(`[VAN]
Strength=200
Armor=steel
ROT=15
Turret=yes
Sight=12
Primary=TestPulse
CanPassiveAquire=no
[TestPulse]
Damage=60
ROF=600
Range=10
Speed=100
Projectile=TestInstant
Warhead=TestPulseWH
[TestPulseWH]
EMEffect=${legacy?"yes":"no"}
${aresDuration?"EMP.Duration="+aresDuration:""}
Verses=${Array(11).fill(verses+"%").join(",")}
CellSpread=${area?2:0}
PercentAtMax=.5
[TestInstant]
Inviso=yes
AA=yes
AG=yes
[${typeSection}]
${typeRegistry}=TESTTARGET
[TESTTARGET]
Strength=200
Cost=100
Armor=steel
Speed=8
ROT=15
Sight=12
Owner=Indigo,Ochre
Primary=TestReply
CanPassiveAquire=no
${classRules}
${targetRules}
[TestReply]
Damage=7
ROF=600
Range=10
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[Clear]
Amphibious=100%
Track=100%
Wheel=100%
`));
    if(extra.rules)cfg.mergeWith(new IniFile(extra.rules));
    graphics.mergeWith(new IniFile("[TESTTARGET]\n"+(kind==="building"?"Foundation=1x1":kind==="infantry"?"":"Voxel=yes")+"\n"));
    const unitEntry=(x:number,y:number)=>`Amber,TESTTARGET,256,${x},${y},0,Guard,None,0,0,0,0,0,0`;
    const infantryEntry=(x:number,y:number)=>`Amber,TESTTARGET,256,${x},${y},1,Guard,0,None,0,0,0,0,0`;
    const structureEntry=(x:number,y:number)=>`Amber,TESTTARGET,256,${x},${y},0,None,0,0,1,Guard,0,0,0,0,0`;
    const aircraftEntry=(x:number,y:number)=>`Amber,TESTTARGET,256,${x},${y},0,Guard,None,0,0,0,0,0,0,0`;
    const map = new MapFile().fromString(`[Basic]
Name=Authored pulse status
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
${kind==="building"?"2="+structureEntry(26,22):""}
${kind==="building"&&area?"3="+structureEntry(27,22):""}
[Units]
0=Blue,VAN,256,22,22,0,Guard,None,0,0,0,0,0,0
${kind==="vehicle"?"1="+unitEntry(26,22):""}
${kind==="vehicle"&&area?"2="+unitEntry(27,22):""}
[Infantry]
${kind==="infantry"?"0="+infantryEntry(26,22):""}
[Aircraft]
${kind==="aircraft"?"0="+aircraftEntry(26,22):""}
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics,false,extra.phobos);
    const amber=game.getPlayerByName("Amber");
    const objs=game.world.getAllObjects() as any[];
    const shooter=objs.find(o=>o.name==="VAN"&&o.owner===local);
    const target=objs.find(o=>o.name==="TESTTARGET"&&o.owner===amber&&o.tile.rx===26);
    const witness=objs.find(o=>o.name==="TESTTARGET"&&o.owner===amber&&o.tile.rx===27);
    if(!shooter||!target)throw Error("Missing pulse fixture");
    const factory=new ActionFactory(), queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,amber.name);
    const amberTurns=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});
    amberTurns.init();
    const amberActions=new ActionsApi(game as any,factory,queue,amber);
    const shots:any[]=[], effects:any[]=[], crashEvents:any[]=[];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{
        if(e.gameObject===shooter||e.gameObject===target)
            shots.push({weapon:e.weapon.name,tick:game.currentTick});
    });
    game.events.subscribe(EventType.AresEmpStateChange,(e:any)=>{
        if(e.target===target||e.target===witness) effects.push({object:e.target===target?"target":"witness",
            enabled:e.underEMP,frames:e.target.empTrait.getRemainingFrames(),tick:game.currentTick});
    });
    game.events.subscribe(EventType.ObjectCrashing,(e:any)=>{
        if(e.gameObject===target)crashEvents.push({type:"crash",tick:game.currentTick,elevation:target.position.worldPosition.y});
    });
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{
        if(e.target===target)crashEvents.push({type:"destroy",tick:game.currentTick,elevation:target.position.worldPosition.y});
    });
    const state=(o:any)=>o?{hp:o.healthTrait.getHitPoints(),remaining:o.empTrait.getRemainingFrames(),
        disabled:o.empTrait.isDeactivated(),moveDisabled:o.moveTrait?.isDisabled(),attackDisabled:o.attackTrait?.isDisabled(),
        tile:[o.tile?.rx,o.tile?.ry],zone:o.zone,elevation:o.position.worldPosition.y,crashing:o.isCrashing,destroyed:o.isDestroyed}:null;
    if(airborne) {
        amberActions.orderUnits([target.id],OrderType.Move,29,23);
        for(let i=0;i<180&&(target.zone!==1||target.position.worldPosition.y<400);i++)
            amberTurns.doGameTurn(game.currentTick*amberTurns.getTurnMillis());
        if(target.zone!==1||target.position.worldPosition.y<400){
            turns.dispose();amberTurns.dispose();game.dispose();
            throw Error("Fixture aircraft did not take off");
        }
    }
    return {
        game,local,target,
        read:()=>({tick:game.currentTick,shooterHealth:shooter.healthTrait.getHitPoints(),target:state(target)!,witness:state(witness),shots:shots.slice(),effects:effects.slice(),crashEvents:crashEvents.slice()}),
        attack:()=>actions.orderUnits([shooter.id],OrderType.Attack,target.id),
        reply:()=>amberActions.orderUnits([target.id],OrderType.Attack,shooter.id),
        move:()=>amberActions.orderUnits([target.id],OrderType.Move,26,25),
        stepBlue:()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis()),
        stepAmber:()=>amberTurns.doGameTurn(game.currentTick*amberTurns.getTurnMillis()),
        dispose(){turns.dispose();amberTurns.dispose();game.dispose();}
    };
}
