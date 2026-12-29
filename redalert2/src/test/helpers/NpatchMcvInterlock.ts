import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {BuildStatus} from "@/game/gameobject/Building";
import {EventType} from "@/game/event/EventType";
import {MoveOrder} from "@/game/order/MoveOrder";
import {OrderType} from "@/game/order/OrderType";
import {art,rules,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "@/test/helpers/AuthoredNpatchSkirmish";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
export function makeMcvInterlock(edition:NpatchEdition, yard=true, repacks=true) {
 const cfg=rules.clone(), graphics=art.clone();
 cfg.mergeWith(new IniFile(`[General]
BuildupTime=.05
AlliedCrew=MECHANIC
Engineer=MECHANIC
AlliedSurvivorDivisor=100
RefundPercent=50%
[BuildingTypes]
1=HUB
[HUB]
Strength=300
Sight=12
Armor=steel
Owner=Indigo,Ochre
Cost=600
Soylent=300
Crewed=yes
Unsellable=no
ConstructionYard=${yard?"yes":"no"}
UndeploysInto=VAN
[DEPOT]
Sight=12
[Clear]
Track=100%
Wheel=100%
`));
 graphics.mergeWith(new IniFile("[HUB]\nFoundation=2x2\n"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored pack interlock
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
0=Blue,HUB,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
`);
 const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
 game.gameOpts.mcvRepacks=repacks;
 const hub=game.world.getAllObjects().find((o:any)=>o.name==="HUB");
 const events={sales:0,morphs:0};
 game.events.subscribe(EventType.ObjectSell,()=>events.sales++);game.events.subscribe(EventType.ObjectMorph,()=>events.morphs++);
 const initialVehicles = new Set(game.world.getAllObjects().filter((o:any)=>o.owner===local&&o.name==="VAN"));
 const step=(n=1)=>{for(let i=0;i<n;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
 const objects=()=>game.world.getAllObjects().filter((o:any)=>o.owner===local&&o.isSpawned&&!o.isDestroyed);
 const read=()=>({building:objects().some((o:any)=>o===hub),status:hub.buildStatus,crew:objects().filter((o:any)=>o.name==="MECHANIC").length,
   vehicles:objects().filter((o:any)=>o.name==="VAN"&&!initialVehicles.has(o)).length,credits:local.credits,orders:hub.unitOrderTrait.captureState().orders.length,...events});
 const sell=()=>{actions.sellObject(hub.id);step();};
 const move=(force=false,x=24,y=20)=>{actions.orderUnits([hub.id],force?OrderType.ForceMove:OrderType.Move,x,y);step();};
 const destroy=()=>{game.destroyObject(hub);step();};
 step(100);
 if(hub.buildStatus!==BuildStatus.Ready)throw Error("Hub never became ready");
 const pointer=()=>{const order=new MoveOrder(game,game.map,game.getUnitSelection());order.set(hub,game.createTarget(undefined,game.map.tiles.getByMapCoords(24,20)));return order.getPointerType(false);};
 return {game,hub,read,step,sell,move,destroy,pointer};
}
