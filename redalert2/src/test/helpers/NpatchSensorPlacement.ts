import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueStatus,QueueType} from "@/game/player/production/ProductionQueue";
import {BuildStatus} from "@/game/gameobject/Building";
import {PlacementMode} from "@/gui/screen/game/worldInteraction/PlacementMode";
import {Coords} from "@/game/Coords";
import {Building as RenderBuilding} from "@/engine/renderable/entity/Building";
import {IsoCoords} from "@/engine/IsoCoords";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {EventDispatcher} from "@/util/event";
import {OrthographicCamera,Line} from "three";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

export function runSensorPlacement(edition:NpatchEdition="extended-169",array=true,armed=true,geometry=false,plain=false,override?:number){
 const cfg=rules.clone(),graphics=art.clone();
 cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.01
BuildupTime=0.03
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=12
Power=200
[BuildingTypes]
1=DETECTOR
[DETECTOR]
Strength=200
Owner=Indigo,Ochre
TechLevel=1
Cost=100
Adjacent=8
BaseNormal=yes
BuildCat=Tech
Prerequisite=DEPOT
Power=-10
Armor=steel
Sight=8
SensorArray=${array?"yes":"no"}
SensorsSight=4
CloakRadiusInCells=11
HasRadialIndicator=yes
${armed?"Primary=Signal":plain?"":"PsychicDetectionRadius=2"}
${override===undefined?"":"RadialIndicatorRadius="+override}
CanPassiveAquire=no
CanRetaliate=no
[Signal]
Damage=1
ROF=20
Range=2
Speed=100
Projectile=Instant
Warhead=DAMAGE
[Instant]
Inviso=yes
AG=yes
AA=no`));
 graphics.mergeWith(new IniFile("[DETECTOR]\nFoundation=1x1"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored sensor placement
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
1=Blue,DETECTOR,256,21,21,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
`);
 const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
 const step=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
 const until=(f:()=>boolean,label:string,n=400)=>{for(let i=0;i<n&&!f();i++)step();if(!f())throw Error(label);};
 if(geometry)IsoCoords.init({x:0,y:0});
 const frame=new EventDispatcher(),scene={camera:new OrthographicCamera(-100,100,100,-100),add(grid:any){if(geometry)grid.create3DObject();},remove(){}};
 let mode:PlacementMode|undefined;
 try {
   const existing=local.getOwnedObjects().find(o=>o.name==="DETECTOR")!;
   until(()=>existing.buildStatus===BuildStatus.Ready,"existing detector not ready");
   actions.queueForProduction(QueueType.Structures,ObjectType.Building,"DETECTOR",1);
   const queue=local.production.getQueue(QueueType.Structures);
   until(()=>queue.status===QueueStatus.Ready,"paid detector not ready");
   const paid=queue.getFirst()?.creditsSpent,credits=local.credits;
   // Run the actual existing-building circle initializer without unrelated
   // SHP/image loading; the rules and owner are the real spawned detector.
   const existingRenderer=Object.assign(Object.create(RenderBuilding.prototype),{gameObject:existing,rules:game.rules});
   const existingRadius=existingRenderer.getRangeCircleRadius(),existingLine=existingRenderer.createRangeCircle(existingRadius);
   const existingPos=existingLine.geometry.getAttribute("position");
   const existingGeometry=Math.hypot(existingPos.getX(0),existingPos.getY(0))/Coords.getWorldTileSize();
   existingLine.geometry.dispose();existingLine.material.dispose();
   const previewHash=game.getHash(), placementEvents:any[]=[];
   mode=PlacementMode.factory(game,local,{onFrame:frame},{...scene},{play:(s:string)=>{throw Error("Unexpected EVA "+s);}});
   mode.init();
   const state=mode as any,grid=state.placementGrid;
   const render=()=>{if(!geometry)return null;grid.update();const line=grid.get3DObject().children.find((x:any)=>x instanceof Line);
       if(!line)return null;const pos=line.geometry.getAttribute("position");
       return {radius:Math.hypot(pos.getX(0),pos.getY(0))/Coords.getWorldTileSize(),center:[line.position.x,line.position.z].map(v=>v/Coords.getWorldTileSize())};};
   mode.onBuildingPlaceRequest.subscribe(({rules,tile})=>{
     placementEvents.push({name:rules.name,x:tile.rx,y:tile.ry});actions.placeBuilding(rules.name,tile.rx,tile.ry);
   });
   const detectorRules=game.rules.getBuilding("DETECTOR");
   mode.enter();mode.setBuilding(detectorRules);
   const hover=(x:number,y:number,t:number)=>{
      const tile=game.map.tiles.getByMapCoords(x,y);
      mode!.hover({tile},false);frame.dispatch({},t as any);
      const ring=state.placementGridModel.rangeIndicator;
      return {radius:ring?.radius??null,center:ring?.center??null,existing:!!existing.showWeaponRange,model:render(),placementTiles:state.placementGridModel.tiles.map((t:any)=>({x:t.rx,y:t.ry,buildable:t.buildable}))};
   };
   const near=hover(28,21,100),far=hover(30,19,200);
   const previewUnchanged=game.getHash()===previewHash;
   mode.cancel();
   const canceled={visible:state.placementGridModel.visible,ring:state.placementGridModel.rangeIndicator??null,existing:!!existing.showWeaponRange};
   mode.enter();mode.setBuilding(detectorRules);const build=hover(23,21,300);
   mode.execute({tile:game.map.tiles.getByMapCoords(23,21)},false);
   until(()=>local.getOwnedObjects().filter(o=>o.name==="DETECTOR").length===2,"placement request not delivered");
   const placed=local.getOwnedObjects().find(o=>o.name==="DETECTOR"&&o!==existing)!;
   until(()=>placed.buildStatus===BuildStatus.Ready,"placed detector not ready");
   return {edition,array,armed,paid,credits,existingRadius,existingGeometry,near,far,build,canceled,previewUnchanged,placementEvents,placed:{id:placed.id,x:placed.tile.rx,y:placed.tile.ry,status:placed.buildStatus,hp:placed.healthTrait.getHitPoints(),value:placed.purchaseValue},hash:game.getHash(),tick:game.currentTick};
 }finally{mode?.dispose();turns.dispose();game.dispose();}
}
