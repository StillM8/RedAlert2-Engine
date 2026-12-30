import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { EventType } from "@/game/event/EventType";
import { OrderType } from "@/game/order/OrderType";
import { ObjectType } from "@/engine/type/ObjectType";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { UnitSelectionHandler } from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import { art,rules,solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "@/test/helpers/AuthoredNpatchSkirmish";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

/** Authored ground vehicle conversion: selection/group controls and ordinary
 * DeploySelected/Attack orders. Neither the source nor destination object
 * state is edited by the fixture. The alternate is genuinely unavailable
 * from production (TechLevel=15 and absent authored prerequisite).
 */
export function startNpatchTrueConversionScenario(
    edition:NpatchEdition, flag?:boolean, reciprocal=false,
    targetName="ALTFORM", simple=true, sourceExtra="", targetExtra="", elite=false, phobosMode:"off"|"empty"|"active"="off",
) {
    const cfg=rules.clone(), graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
VeteranRatio=100
[VAN]
Strength=200
Armor=steel
Cost=120
ROT=10
Turret=yes
Sight=12
Trainable=yes
Primary=TestOld
ElitePrimary=TestOldElite
CanPassiveAquire=no
${simple?"IsSimpleDeployer=yes":"Deployer=yes"}
${flag===undefined?"":"TrueConversion="+(flag?"yes":"no")}
${targetName?"UnloadingClass="+targetName:""}
UndeploysInto=ALTFORM
DeploySound=TestForwardSound
${sourceExtra}
[VehicleTypes]
1=ALTFORM
[ALTFORM]
Strength=400
Armor=steel
Cost=900
Speed=4
ROT=15
Turret=yes
Sight=12
Owner=Indigo,Ochre
Trainable=yes
TechLevel=15
Prerequisite=LOCK
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Primary=TestNew
ElitePrimary=TestNewElite
CanPassiveAquire=no
${reciprocal?`IsSimpleDeployer=yes
TrueConversion=yes
UnloadingClass=VAN
UndeploysInto=VAN
DeploySound=TestBackSound`:""}
${targetExtra}
[BuildingTypes]
1=LOCK
[LOCK]
Strength=100
Armor=steel
Owner=Indigo,Ochre
Cost=100
TechLevel=10
[TestOld]
Damage=5
ROF=12
Range=9
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[TestOldElite]
Damage=7
ROF=12
Range=9
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[TestNew]
Damage=13
ROF=12
Range=9
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[TestNewElite]
Damage=20
ROF=12
Range=9
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[TestInstant]
Inviso=yes
AG=yes
[DEPOT]
Strength=1000
[Clear]
Amphibious=100%
Track=100%
Wheel=100%
`));
    if(phobosMode==="active")cfg.mergeWith(new IniFile(`[AttachEffectTypes]
0=ConversionGuard
[ConversionGuard]
Duration=-1
ArmorMultiplier=2
Powered=yes
[VAN]
AttachEffect.AttachTypes=ConversionGuard`));
    graphics.mergeWith(new IniFile("[ALTFORM]\nVoxel=yes\n[LOCK]\nFoundation=1x1\n"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored true conversion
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
1=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,128,22,22,64,Guard,None,${elite?2:0},0,0,0,0,0
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics,false,phobosMode==="off"?"none":"0.4.0.2");
    const objects=game.world.getAllObjects() as any[];
    let current=objects.find(o=>o.name==="VAN"&&o.owner===local);
    const first=current;
    const target=objects.find(o=>o.name==="DEPOT"&&o.owner!==local);
    if(!current||!target)throw Error("Missing true conversion fixture");
    const selection=game.getUnitSelection();
    const handler=new UnitSelectionHandler(undefined,undefined,local,selection,undefined,VeteranLevel.Elite,edition);
    const forms:any[]=[], deployEvents:any[]=[], denials:any[]=[], shots:any[]=[];
    game.events.subscribe(EventType.ObjectMorph,(e:any)=>{
        if(e.from!==current)return;
        forms.push({from:e.from.id,to:e.to.id,type:e.to.name,tick:game.currentTick});
        current=e.to;
    });
    game.events.subscribe(EventType.UnitDeployUndeploy,(e:any)=>{
        deployEvents.push({id:e.unit.id,type:e.deployType,sound:e.soundOverride??null,tick:game.currentTick});
    });
    game.events.subscribe(EventType.DeployNotAllowed,(e:any)=>{
        denials.push({id:e.target.id,code:e.issue?.code??null,target:e.issue?.target??null});
    });
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{
        if(e.gameObject===current)shots.push({id:e.gameObject.id,weapon:e.weapon.name,tick:game.currentTick});
    });
    const targetRules=game.rules.getObject("ALTFORM",ObjectType.Vehicle);
    const read=()=>({tick:game.currentTick,id:current.id,type:current.name,owner:current.owner.name,
        health:current.healthTrait.health,hp:current.healthTrait.getHitPoints(),maxHp:current.healthTrait.getMaxHitPoints(),
        purchase:current.purchaseValue,rank:current.veteranLevel,xp:current.veteranTrait?.captureState()?.xp??0,
        weapon:current.primaryWeapon?.name??null,tile:[current.tile.rx,current.tile.ry],
        world:current.position.worldPosition.toArray(),direction:current.direction,
        deployed:current.deployerTrait?.isDeployed()??false,firstDisposed:first.isDisposed,
        firstPresent:game.world.hasObjectId(first.id),firstReplacedBy:first.replacedBy?.id??null,
        selected:selection.getSelectedUnits().map(u=>u.id),group:selection.getGroupUnits(3).map(u=>u.id),
        owned:local.getOwnedObjects(true).filter(o=>o.isVehicle?.()).map(o=>o.id),
        credits:local.credits, targetAvailable:local.production.isAvailableForProduction(targetRules),
        targetPrereq:local.production.meetsPrerequisites(targetRules),
        targetHp:target.healthTrait.getHitPoints(),forms:forms.slice(),deployEvents:deployEvents.slice(),
        denials:denials.slice(),shots:shots.slice(),namedEffects:current.phobosInnateEffectTrait?.captureState()??null});
    return {
        read,
        selectAndGroup:()=>{handler.selectSingleUnit(current);handler.createGroup(3);},
        deploy:()=>actions.orderUnits([current.id],OrderType.DeploySelected),
        stop:()=>actions.orderUnits([current.id],OrderType.Stop),
        attack:()=>actions.orderUnits([current.id],OrderType.Attack,target.id),
        step:()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis()),
        dispose(){turns.dispose();game.dispose();}
    };
}
