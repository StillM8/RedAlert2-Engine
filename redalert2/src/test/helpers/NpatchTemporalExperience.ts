import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {DeathType} from "@/game/gameobject/common/DeathType";
import {EventType} from "@/game/event/EventType";
import {art,rules,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";

export interface TemporalExperienceCase {
    stock?: boolean;
    relation: "own"|"ally"|"enemy";
    stop?: boolean;
    secondSource?: boolean;
}

/** All targets are authored units. Both source and target are normal world
 * objects; only actual queued player orders and solo turns advance the effect. */
export function runTemporalExperience(cfg:TemporalExperienceCase) {
    const defs=rules.clone().mergeWith(new IniFile(`[General]
VeteranRatio=1
[MultiplayerDialogSettings]
AlliesAllowed=yes
[VehicleTypes]
1=PHASER
2=SUBJECT
[PHASER]
Strength=200
Cost=100
Trainable=yes
Owner=Indigo,Ochre
Sight=15
Speed=6
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Turret=yes
ROT=20
Primary=PhaseShot
ElitePrimary=PhaseShot
CanPassiveAquire=no
CanRetaliate=no
[SUBJECT]
Strength=300
Cost=121
Points=17
Armor=steel
Trainable=yes
Warpable=yes
Owner=Indigo,Ochre
Sight=6
Speed=6
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[PhaseShot]
Damage=100
ROF=5
Range=15
Speed=100
Projectile=PhaseBolt
Warhead=PHASE
[PhaseBolt]
Inviso=yes
AG=yes
[Warheads]
1=PHASE
[PHASE]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
Temporal=yes
[Clear]
Track=100%
Wheel=100%
`));
    const owner=cfg.relation==="own"?"Blue":cfg.relation==="ally"?"Azure":"Amber";
    const map=new MapFile().fromString(`[Basic]
Name=Authored temporal experience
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
1=28026
2=26026
[Structures]
0=Blue,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,28,26,0,None,0,0,1,Guard,0,0,0,0,0
${cfg.relation==="ally"?"2=Azure,DEPOT,256,26,26,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Units]
0=Blue,PHASER,256,20,22,0,Guard,None,0,0,0,0,0,0
1=${owner},SUBJECT,256,24,22,0,Guard,None,0,0,0,0,0,0
2=Amber,SUBJECT,256,24,24,0,Guard,None,0,0,0,0,0,0
${cfg.secondSource?"3=Blue,PHASER,256,21,23,0,Guard,None,0,0,0,0,0,0":""}
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(defs,map,cfg.stock?"none":"extended-169",
        art.clone().mergeWith(new IniFile("[PHASER]\nVoxel=yes\n[SUBJECT]\nVoxel=yes")),cfg.relation==="ally");
    const sources=game.world.getAllObjects().filter(o=>o.name==="PHASER"&&o.owner===local).sort((a,b)=>a.id-b.id);
    const targets=game.world.getAllObjects().filter(o=>o.name==="SUBJECT").sort((a,b)=>a.id-b.id);
    if(sources.length!==(cfg.secondSource?2:1)||targets.length!==2) throw Error("Missing authored participants");
    const players=game.getCombatants();
    const score=()=>players.map(p=>({name:p.name,points:p.score,kills:p.getUnitsKilled(),losses:p.getUnitsLost()}));
    const xp=()=>sources.map(o=>o.veteranTrait.captureState());
    const friendly=game.areFriendly(sources[0],targets[0]);
    const initial={score:score(),xp:xp(),owners:targets.map(o=>o.owner.name),sourceIds:sources.map(o=>o.id),targetIds:targets.map(o=>o.id),hp:targets.map(o=>o.healthTrait.getHitPoints())};
    const fires:Array<{tick:number;source:number;name:string}>=[],deaths:Array<{
        tick:number;target:number;owner:string;source:number;player:string;weapon:string;
        temporal:boolean;deathType:DeathType;temporalDeath:boolean;hp:number;
        xp:ReturnType<typeof xp>;score:ReturnType<typeof score>
    }>=[],unspawns:Array<{tick:number;target:number}>=[],promotions:Array<{tick:number;source:number;level:number}>=[],hashes:number[]=[];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(sources.includes(e.gameObject))fires.push({tick:game.currentTick,source:e.gameObject.id,name:e.weapon.rules.name});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(targets.includes(e.target))deaths.push({tick:game.currentTick,target:e.target.id,
        owner:e.target.owner.name,source:e.attackerInfo?.obj?.id,player:e.attackerInfo?.player?.name,weapon:e.attackerInfo?.weapon?.rules?.name,
        temporal:e.attackerInfo?.weapon?.warhead?.rules?.temporal,deathType:e.target.deathType,temporalDeath:e.target.deathType===DeathType.Temporal,hp:e.target.healthTrait.getHitPoints(),xp:xp(),score:score()});});
    game.events.subscribe(EventType.ObjectUnspawn,(e:any)=>{if(targets.includes(e.gameObject))unspawns.push({tick:game.currentTick,target:e.gameObject.id});});
    game.events.subscribe(EventType.UnitPromote,(e:any)=>{if(sources.includes(e.target))promotions.push({tick:game.currentTick,source:e.target.id,level:e.level});});
    const step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());hashes.push(game.getHash());};
    const until=(yes:()=>boolean)=>{for(let i=0;i<200&&!yes();i++)step();if(!yes())throw Error("Temporal stage timed out: "+JSON.stringify({cfg,tick:game.currentTick,fires,deaths,xp:xp(),source:sources.map(o=>({tasks:o.unitOrderTrait.getTasks().map(t=>t.constructor.name),temporal:o.temporalTrait.captureState()})),target:targets.map(o=>({dead:o.isDestroyed,temporal:o.temporalTrait.captureState()}))}));};
    const settle=(n:number)=>{for(let i=0;i<n;i++)step();};
    const active=(target:typeof targets[number])=>target.warpedOutTrait.isActive();
    const snapshot=(target:typeof targets[number])=>({tick:game.currentTick,hp:target.healthTrait.getHitPoints(),warped:active(target),invulnerable:target.warpedOutTrait.isInvulnerable(),
        temporal:target.temporalTrait.captureState(),sources:sources.map(o=>o.temporalTrait.captureState()),xp:xp(),score:score()});
    const attack=(target:typeof targets[number],force:boolean)=>actions.orderUnits(sources.map(o=>o.id),force?OrderType.ForceAttack:OrderType.Attack,target.id);
    try {
        settle(5);
        attack(targets[0],friendly);
        until(()=>active(targets[0]));
        const hold=snapshot(targets[0]);
        settle(3);
        const progress=snapshot(targets[0]);
        let release:ReturnType<typeof snapshot>|undefined,reacquire:ReturnType<typeof snapshot>|undefined;
        if(cfg.stop){
            actions.orderUnits(sources.map(o=>o.id),OrderType.Stop);
            until(()=>!active(targets[0]));
            settle(5);
            release=snapshot(targets[0]);
            attack(targets[0],friendly);
            until(()=>active(targets[0]));
            reacquire=snapshot(targets[0]);
        }
        until(()=>targets[0].isDestroyed);
        settle(30);
        const first={xp:xp(),score:score(),removed:!game.world.hasObjectId(targets[0].id),sources:sources.map(o=>o.temporalTrait.captureState())};
        attack(targets[1],false);
        until(()=>active(targets[1]));
        const secondHold=snapshot(targets[1]);
        until(()=>targets[1].isDestroyed);
        settle(30);
        const last={xp:xp(),score:score(),removed:!game.world.hasObjectId(targets[1].id),sources:sources.map(o=>o.temporalTrait.captureState())};
        return {friendly,initial,hold,progress,release,reacquire,first,secondHold,last,fires,deaths,unspawns,promotions,hashes};
    }finally{turns.dispose();game.dispose();}
}
