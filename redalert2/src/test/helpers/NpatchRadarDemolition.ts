import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {DefaultActionHandler,ActionFilter} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {WorldInteraction} from "@/gui/screen/game/worldInteraction/WorldInteraction";
import {MinimapHandler} from "@/gui/screen/game/worldInteraction/MinimapHandler";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

export type RadarDemolitionKind="ordinary"|"force"|"attack-move"|"mixed"|"mixed-reverse"|"friendly-force"|"friendly-occupy"|"neutral-occupy"|"friendly-repair"|"force-move"|"battlefield"|"gun"|"unit"|"move";
export function runRadarDemolition(edition:NpatchEdition="extended-169",kind:RadarDemolitionKind="ordinary"){
 const cfg=rules.clone(),graphics=art.clone();
 cfg.mergeWith(new IniFile(`[CombatDamage]
C4Delay=0.02
[BuildingTypes]
1=WORKS
[WORKS]
Strength=1000
Cost=200
Armor=steel
Owner=Indigo,Ochre
Sight=5
CanC4=yes
Capturable=yes
${(kind==="friendly-occupy"||kind==="neutral-occupy")?"CanBeOccupied=yes\nMaxNumberOccupants=1":""}
[InfantryTypes]
1=FIELDOP
2=RIFLE
3=MARKER
[FIELDOP]
Strength=100
Owner=Indigo,Ochre
Sight=12
Speed=6
ROT=8
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
C4=yes
${kind==="friendly-repair"?"Engineer=yes":""}
${(kind==="friendly-occupy"||kind==="neutral-occupy")?"Occupier=yes":""}
Primary=MARK
CanPassiveAquire=no
CanRetaliate=no
Selectable=yes
[RIFLE]
Strength=100
Owner=Indigo,Ochre
Sight=12
Speed=6
ROT=8
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
C4=no
Primary=MARK
CanPassiveAquire=no
CanRetaliate=no
Selectable=yes
[MARKER]
Strength=1000
Owner=Indigo,Ochre
Sight=4
Speed=6
ROT=8
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
Selectable=yes
[MARK]
Damage=5
ROF=20
Range=2
Speed=100
Projectile=GAME_INSTANT
Warhead=DAMAGE
[GAME_INSTANT]
Inviso=yes
AG=yes
AA=no
[Clear]
Foot=100%
Track=100%
Wheel=100%`));
 graphics.mergeWith(new IniFile("[WORKS]\nFoundation=1x1\n[FIELDOP]\n[RIFLE]\n[MARKER]"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored radar input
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
1=30026
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
2=${kind==="neutral-occupy"?"Civilian":(kind==="friendly-force"||kind==="friendly-occupy"||kind==="friendly-repair")?"Blue":"Amber"},WORKS,${kind==="friendly-repair"?128:256},25,22,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Blue,FIELDOP,256,20,22,1,Guard,0,None,0,0,0,0,0
1=Blue,RIFLE,256,20,23,1,Guard,0,None,0,0,0,0,0
2=Amber,MARKER,256,25,24,1,Guard,0,None,0,0,0,0,0`);
 const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
 const actor=local.getOwnedObjects().find(o=>o.name==="FIELDOP")!,rifle=local.getOwnedObjects().find(o=>o.name==="RIFLE")!;
 const target=game.world.getAllObjects().find(o=>o.name==="WORKS")!,mark=game.world.getAllObjects().find(o=>o.name==="MARKER")!;
 const events:any[]=[],charges:number[]=[],shots:any[]=[],orders:any[]=[];
 game.events.subscribe(EventType.EnterObject,(e:any)=>{if(e.target===target)events.push({kind:"enter",id:e.source.id,tick:game.currentTick});});
 game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===target)events.push({kind:"destroy",tick:game.currentTick,killer:e.attackerInfo?.obj?.id??null});});
 game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===actor||e.gameObject===rifle)shots.push({id:e.gameObject.id,tick:game.currentTick});});
 const step=(n=1)=>{for(let i=0;i<n;i++){turns.doGameTurn(game.currentTick*turns.getTurnMillis());if(target.c4ChargeTrait?.hasCharge())charges.push(game.currentTick);}};
 const task=(o:any)=>o.unitOrderTrait.getCurrentTask()?.constructor.name??null;
 const read=()=>({tick:game.currentTick,actorTask:task(actor),rifleTask:task(rifle),actorAt:[actor.tile.rx,actor.tile.ry],hp:target.healthTrait.getHitPoints(),unitHp:mark.healthTrait.getHitPoints(),destroyed:target.isDestroyed,cargo:target.garrisonTrait?.getOccupantsInEntryOrder().map(o=>o.id)??[],events:events.slice(),charges:charges.slice(),shots:shots.slice()});
 try{
    step(45);
    const model=game.getUnitSelection(),selector=new UnitSelectionHandler(undefined,undefined,local,model,undefined,2,edition,game);
    const handler=DefaultActionHandler.factory({createTransientAnim:()=>{}},model,selector,local,game.map,game,game.rules.audioVisual);
    const pans:any[]=[];
    const minimap=new MinimapHandler(undefined,game.map,game.mapShroudTrait.getPlayerShroud(local),
        {cameraPan:{setPan:(pos:any)=>pans.push(pos)}},{computeCameraPanFromTile:(x:number,y:number)=>({x,y})});
    const selected=kind==="gun"?[rifle]:kind==="mixed"?[actor,rifle]:kind==="mixed-reverse"?[rifle,actor]:[actor];
    // Admit the actual selection through UnitSelectionHandler before dispatch.
    selector.selectSingleUnit(selected[0]);if(selected.length===2)selector.toggleSelection(selected[1]);
    const clicked=selector.getSelectedUnits();
    if(clicked.length!==selected.length)throw Error("Selection mismatch");
    const tile=kind==="move"?game.map.tiles.getByMapCoords(22,20):kind==="unit"?mark.tile:target.tile;
    const mini=kind!=="battlefield",hover=minimap.getHover(tile);
    if(kind!=="move"&&hover.gameObject!==(kind==="unit"?mark:target))throw Error("Actual unshrouded radar hover did not hit target");
    const mods=kind==="force"||kind==="friendly-force"?{ctrlKey:true}:kind==="attack-move"?{ctrlKey:true,shiftKey:true}:kind==="force-move"?{altKey:true}:{};
    handler.onOrder.subscribe(({orderType,target}:any)=>{
      orders.push({type:orderType,id:target.obj?.id??null,at:[target.tile.rx,target.tile.ry],ids:clicked.map(o=>o.id)});
      if(target.obj)actions.orderUnits(clicked.map(o=>o.id),orderType,target.obj.id);
      else actions.orderUnits(clicked.map(o=>o.id),orderType,target.tile.rx,target.tile.ry);
    });
    const before=read();
    handler.update(hover,clicked,false,mods,mini);const pointer=handler.getPointerType(mini);
    let executed:boolean;
    if(mini){
      // Run the actual radar click dispatcher, including its real pan fallback.
      // The renderer/camera transform and input event source alone are adapters.
      const input=Object.assign(Object.create(WorldInteraction.prototype),{
        minimapHandler:minimap,defaultActionHandler:handler,unitSelectionHandler:selector,rightClickMove:{value:false},lastKeyMods:mods,
      });
      input.executeMinimapClickCommand(tile,false);
      executed=orders.length>0;
    }else executed=handler.execute(hover,clicked,ActionFilter.All,false,false,mods,false);
    step();const begun=read();step(220);const after=read();
    return {edition,kind,ids:{actor:actor.id,rifle:rifle.id,target:target.id,unit:mark.id},pointer,executed,pans,orders,before,begun,after};
 }finally{turns.dispose();game.dispose();}
}
