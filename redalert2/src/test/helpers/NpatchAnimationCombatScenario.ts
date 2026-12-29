import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {ObjectType} from "@/engine/type/ObjectType";
import {art,rules,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";

export type AnimationMode="default"|"named"|"missing"|"emp";
export function startAnimationCombat(edition:NpatchEdition,animation="PROBEGLOW",mode:AnimationMode="default",hp=100,directDamage=4,neighbors=false,configure?:(rules:IniFile,art:IniFile)=>void) {
    const cfg=rules.clone(),graphics=art.clone();const all=(pct:number)=>Array(11).fill(pct+"%").join(",");
    cfg.mergeWith(new IniFile(`[CombatDamage]
C4Warhead=LegacyWH
FlameDamage2=GlobalWH
[VAN]
Primary=Painter
CanPassiveAquire=no
Sight=15
Trainable=yes
Cost=100
ROT=100
Turret=yes
[BuildingTypes]
1=MARKER
[MARKER]
Strength=${hp}
Armor=steel
Points=75
Cost=500
Crewed=no
Owner=Indigo,Ochre
[Warheads]
1=PaintWH
2=LegacyWH
3=GlobalWH
4=CustomWH
5=PulseWH
[PaintWH]
Verses=${all(100)}
CellSpread=0
AnimList=${animation}
[LegacyWH]
Verses=${all(25)}
CellSpread=${neighbors?1.6:.5}
PercentAtMax=100%
AffectsOwner=no
AffectsAllies=no
[GlobalWH]
Verses=${all(100)}
CellSpread=${neighbors?1.6:.5}
PercentAtMax=100%
AffectsOwner=no
AffectsAllies=no
[CustomWH]
Verses=${all(50)}
CellSpread=${neighbors?1.6:.5}
PercentAtMax=100%
AffectsOwner=no
AffectsAllies=no
[PulseWH]
EMEffect=yes
Verses=${all(100)}
CellSpread=${neighbors?1.6:.5}
PercentAtMax=100%
AffectsOwner=no
AffectsAllies=no
[Painter]
Damage=${directDamage}
ROF=600
Range=12
Speed=50
Projectile=PaintBullet
Warhead=PaintWH
[PaintBullet]
Inviso=yes
AG=yes
Arcing=yes
[Animations]
1=${animation}
[Clear]
Amphibious=100%
Track=100%
Wheel=100%`));
    const key=mode==="named"?"Warhead=CustomWH":mode==="missing"?"Warhead=AbsentWH":mode==="emp"?"Warhead=PulseWH":"";
    graphics.mergeWith(new IniFile(`[MARKER]
Foundation=1x1
[${animation}]
Damage=12
Start=0
End=1
LoopCount=1
Rate=900
${key}`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored rules animation combat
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
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0,0
1=Amber,DEPOT,256,31,24,0,None,0,0,1,Guard,0,0,0,0,0,0
2=Amber,MARKER,256,26,22,0,None,0,0,1,Guard,0,0,0,0,0,0
${neighbors?"3=Blue,DEPOT,256,26,23,0,None,0,0,1,Guard,0,0,0,0,0,0\n4=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0,0":""}
[Units]
0=Blue,VAN,256,22,22,64,Guard,None,0,0,0,0,0,0`);
    configure?.(cfg,graphics);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const objects=game.world.getAllObjects() as any[],target=objects.find(o=>o.name==="MARKER"),source=objects.find(o=>o.name==="VAN"),amber=target.owner;
    const impacts:any[]=[],hits:any[]=[],deaths:any[]=[],shots:any[]=[];
    const sideHP=(x:number,y:number)=>objects.find(o=>o.isBuilding()&&o.tile.rx===x&&o.tile.ry===y)?.healthTrait.getHitPoints()??null;
    const state=()=>({neighbors:neighbors?[sideHP(26,23),sideHP(27,22)]:null,hp:target.healthTrait.getHitPoints(),pulse:target.empTrait?.getRemainingFrames?.()??0,kills:local.getUnitsKilled(ObjectType.Building),
        losses:amber.getUnitsLost(ObjectType.Building),score:local.score,xp:source.veteranTrait?.captureState?.().xp??0});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===source)shots.push({tick:game.currentTick,id:e.weapon.name});});
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>impacts.push({tick:game.currentTick,wh:e.target.rules.name,anim:e.explodeAnim??null,owner:e.sourcePlayer?.name??null,pos:e.position.toArray(),...state()}));
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target===target)hits.push({tick:game.currentTick,...state()});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===target)deaths.push({tick:game.currentTick,...state()});});
    return {game,activate:(name:string)=>actions.activateSuperWeapon(name,{rx:26,ry:22}),attack:()=>actions.orderUnits([source.id],OrderType.Attack,target.id),step:(n=1)=>{for(let i=0;i<n;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());},
        read:()=>({tick:game.currentTick,...state(),shots:shots.slice(),impacts:impacts.slice(),hits:hits.slice(),deaths:deaths.slice()}),dispose(){turns.dispose();game.dispose();}};
}
