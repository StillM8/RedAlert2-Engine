import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { EventType } from "@/game/event/EventType";
import { OrderType } from "@/game/order/OrderType";
import { art,rules,solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "@/test/helpers/AuthoredNpatchSkirmish";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

export type ChildMode="normal"|"nested"|"cycle"|"missing"|"none"|"nestedHuge";
/** A genuine fired projectile and nine authored victim cells, with ordinary
 * engine projectile creation/impact events and health; no synthetic detonation
 * or injected child, target, position, random stream or HP. */
export function startNpatchImpactAirburstScenario(
    edition:NpatchEdition, cluster=1, mode:ChildMode="normal", airburst=false,
    arcing=false, vehicle=false, vertical=cluster===1, spread=0.5, fragile=false, mixed?:"ordinary"|"shield"|"pulse",
    configure?:(rules:IniFile,art:IniFile)=>void,
) {
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
VeteranRatio=100
[VehicleTypes]
1=FRAGILE
[FRAGILE]
Strength=18
Cost=50
Armor=steel
Speed=6
Owner=Indigo,Ochre
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
[VAN]
Trainable=yes
Cost=100
Strength=1000
Armor=steel
ROT=100
Turret=yes
Sight=18
Primary=ParentWeapon
CanPassiveAquire=no
[DEPOT]
Strength=1000
[Warheads]
1=ParentWH
2=ChildWH
3=GrandWH
[ParentWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0
AffectsAllies=no
AffectsOwner=no
[ChildWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0
AffectsAllies=no
AffectsOwner=no
[GrandWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0
AffectsAllies=no
AffectsOwner=no
[ParentWeapon]
Damage=11
ROF=600
Range=15
Speed=${arcing?40:100}
Projectile=ParentBullet
Warhead=ParentWH
[ParentBullet]
Inviso=yes
AG=yes
Airburst=${airburst?"yes":"no"}
${mode==="none"?"":"AirburstWeapon="+(mode==="missing"?"UnregisteredChild":"ChildWeapon")}
Cluster=${cluster}
AirburstSpread=${spread}
Arcing=${arcing?"yes":"no"}
[ChildWeapon]
Damage=7
ROF=600
Range=9
Speed=100
Projectile=ChildBullet
Warhead=ChildWH
[ChildBullet]
Inviso=yes
AG=yes
Airburst=no
Vertical=${vertical?"yes":"no"}
DetonationAltitude=0
${mode==="nested"?"AirburstWeapon=GrandWeapon\\nCluster=1":mode==="nestedHuge"?"AirburstWeapon=GrandWeapon\\nCluster=64":mode==="cycle"?"AirburstWeapon=ParentWeapon\\nCluster=1":""}
[GrandWeapon]
Damage=3
ROF=600
Range=9
Speed=100
Projectile=GrandBullet
Warhead=GrandWH
[GrandBullet]
Inviso=yes
AG=yes
Vertical=yes
DetonationAltitude=0
[Clear]
Amphibious=100%
Track=100%
Wheel=100%
`.replaceAll("\\n","\n")));
    if(mixed)cfg.mergeWith(new IniFile(`[AttachEffectTypes]
0=ChildExposure
[ChildExposure]
Duration=20
ArmorMultiplier=0.5
[ChildWH]
AttachEffect.AttachTypes=ChildExposure
${mixed==="pulse"?"EMEffect=yes":""}
[ShieldTypes]
0=ChildGuard
[ChildGuard]
Strength=30
Armor=steel
[DEPOT]
${mixed!=="ordinary"?"ShieldType=ChildGuard":""}
ImmuneToEMP=no`));
    graphics.mergeWith(new IniFile("[FRAGILE]\nVoxel=yes\n"));
    const cells=Array.from({length:9},(_,i)=>[25+i%3,21+Math.floor(i/3)]);
    const structures=cells.flatMap(([x,y],i)=>vehicle&&x===26&&y===22?[]:
        [`${i+1}=Amber,DEPOT,256,${x},${y},0,None,0,0,1,Guard,0,0,0,0,0`]).join("\n");
    const map=new MapFile().fromString(`[Basic]
Name=Authored impact child projectile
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
${structures}
[Units]
0=Blue,VAN,256,22,22,64,Guard,None,0,0,0,0,0,0
${vehicle?`1=Amber,${fragile?"FRAGILE":"VAN"},256,26,22,64,Guard,None,0,0,0,0,0,0`:""}
`);
    configure?.(cfg,graphics);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics,false,mixed?"0.4.0.2":"none");
    const amber=game.getPlayerByName("Amber");
    const objects=game.world.getAllObjects() as any[];
    const shooter=objects.find(o=>o.name==="VAN"&&o.owner===local&&o.tile.rx===22&&o.tile.ry===22);
    const victims=cells.map(([x,y])=>objects.find(o=>o.owner===amber&&o.tile?.rx===x&&o.tile?.ry===y&&
        (o.isBuilding()||(vehicle&&x===26&&y===22&&o.isVehicle()))));
    if(!shooter||victims.some(v=>!v))throw Error("Missing authored impact child fixture");
    const center=victims[4];
    const trace:any[]=[],shots:any[]=[],deaths:any[]=[];
    const centerState=()=>({hp:center.healthTrait.getHitPoints(),shield:center.phobosShieldTrait?.getHitPoints?.()??null,
        effect:center.phobosInnateEffectTrait?.captureState?.()??null,emp:center.empTrait?.getRemainingFrames?.()??0});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{
        if(e.target===center)deaths.push({tick:game.currentTick,target:e.target.id,
            source:e.attackerInfo?.obj?.id,owner:e.attackerInfo?.player?.name,weapon:e.attackerInfo?.weapon?.rules?.name});
    });
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{
        if(e.gameObject===shooter)shots.push({tick:game.currentTick,weapon:e.weapon.name});
    });
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{
        const p=e.gameObject;
        if(!p.isProjectile?.()||p.fromObject!==shooter)return;
        trace.push({kind:"spawn",tick:game.currentTick,id:p.id,weapon:p.fromWeapon.rules.name,
            source:p.fromObject.id,owner:p.fromPlayer.name,origin:p.position.worldPosition.toArray(),
            target:[p.target.tile.rx,p.target.tile.ry],targetId:p.target.obj?.id??null});
    });
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{
        if(e.sourceObject!==shooter)return;
        trace.push({kind:"impact",tick:game.currentTick,warhead:e.target.rules.name,
            owner:e.sourcePlayer.name,source:e.sourceObject.id,position:e.position.toArray(),
            tile:[e.centerTile.rx,e.centerTile.ry],...(mixed?{centerState:centerState()}:{})});
    });
    return {game,
        read:()=>({tick:game.currentTick,source:shooter.id,center:center.id,
            hp:victims.map(o=>o.healthTrait.getHitPoints()),...(mixed?{centerState:centerState()}:{}),cells,shots:shots.slice(),trace:trace.slice(),deaths:deaths.slice(),
            xp:shooter.veteranTrait?.captureState()?.xp??0,
            liveProjectiles:(game.world.getAllObjects() as any[]).filter(o=>o.isProjectile?.()&&o.fromObject===shooter).length}),
        attack:()=>actions.orderUnits([shooter.id],OrderType.Attack,center.id),
        step:()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis()),
        dispose(){turns.dispose();game.dispose();}
    };
}
