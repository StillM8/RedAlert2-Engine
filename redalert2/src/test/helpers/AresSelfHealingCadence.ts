import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {EventType} from "@/game/event/EventType";

export const selfHealingCases=["authored","global","delay","delay-through-pulse","delay-pulse-boundary","delay-after-boundary","cap","rank","zero-amount","zero-rate","disabled"] as const;
export type SelfHealMode=typeof selfHealingCases[number];
export type SelfHealingMaxOverrides=Partial<Record<"Max"|"RookieMax"|"VeteranMax"|"EliteMax",string|null>>;
export function selfHealingSkirmish(mode:SelfHealMode,maxOverrides?:SelfHealingMaxOverrides){
    const delay=mode==="delay"?40:mode==="delay-through-pulse"?80:mode==="delay-pulse-boundary"?75:mode==="delay-after-boundary"?76:0;
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
RepairRate=0.1
[VehicleTypes]
1=RECOVER
[RECOVER]
Strength=200
Armor=steel
Cost=100
Owner=Indigo,Ochre
Speed=6
Sight=5
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Trainable=yes
SelfHealing=${mode==="disabled"?"no":"yes"}
SelfHealing.Amount=${mode==="zero-amount"?0:mode==="cap"?8:5}
SelfHealing.Max=${mode==="cap"?"0.6":"1.0"}
${mode==="rank"?"SelfHealing.VeteranAmount=7\nSelfHealing.EliteAmount=9\nSelfHealing.VeteranMax=0.6\nSelfHealing.EliteMax=0.8":""}
${mode==="global"?"":"SelfHealing.Rate="+(mode==="zero-rate"?0:0.1)}
SelfHealing.CombatDelay=${delay}
[Warheads]
1=HE
[HE]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=1
[Clear]
Track=100%
Foot=100%
Wheel=100%`));
    const subject=cfg.getSection("RECOVER")!;
    for(const [key,value] of Object.entries(maxOverrides??{})){
        if(value===null)subject.delete("SelfHealing."+key);
        else subject.set("SelfHealing."+key,value);
    }
    graphics.mergeWith(new IniFile("[RECOVER]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored self recovery
MultiplayerOnly=yes
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=36036
2=25030
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,36,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,RECOVER,128,24,23,0,Guard,None,${mode==="rank"?1:0},0,0,0,0
1=Blue,RECOVER,256,30,25,0,Guard,None,${mode==="rank"?2:0},0,0,0,0
[Tags]
HIT=0,Authored damage sample,HIT
[Triggers]
HIT=Blue,<none>,Timed sample,0,1,1,1,0
[Events]
HIT=1,13,0,1
[Actions]
HIT=1,63,0,2,0,0,0,0,A`);
    const {game,local,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics);
    const units=local.getOwnedObjects().filter(o=>o.name==="RECOVER").sort((a,b)=>a.tile.rx-b.tile.rx);
    const hp=()=>units.map(u=>u.healthTrait.getHitPoints()),initial=hp(),events:any[]=[];
    game.events.subscribe(EventType.HealthChange,(e:any)=>{const index=units.indexOf(e.target);if(index>=0)events.push({index,tick:game.currentTick,hp:e.target.healthTrait.getHitPoints(),old:e.prevHealth,new:e.currentHealth});});
    try{for(let i=0;i<290;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        return {mode,initial,final:hp(),events,ranks:units.map(u=>u.veteranLevel),amount:units[0].rules.aresUnit.selfHealing.amount,max:units[0].rules.aresUnit.selfHealing.max,actualRate:units[0].rules.aresUnit.selfHealing.rate,delay:units[0].rules.aresUnit.selfHealing.combatDelay};
    }finally{turns.dispose();game.dispose();}
}
