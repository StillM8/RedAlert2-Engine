import { Scene, Vector2 } from "three";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { EventType } from "@/game/event/EventType";
import { OrderType } from "@/game/order/OrderType";
import { UnitSelectionHandler } from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import { art, rules, solidOverlayPack } from "./AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";

const definitions = [
    { name:"PACKED", foundation:"1x1", flags:"UndeploysInto=VAN", owner:"Blue", tile:[25,26] },
    { name:"WIDE", foundation:"2x2", flags:"UndeploysInto=VAN\nMassSelectable=yes", owner:"Blue", tile:[28,26] },
    { name:"LOCKED", foundation:"1x1", flags:"UndeploysInto=VAN\nMassSelectable=no", owner:"Blue", tile:[32,26] },
    { name:"BIG", foundation:"2x2", flags:"UndeploysInto=VAN", owner:"Blue", tile:[35,26] },
    { name:"HOUSE", foundation:"1x1", flags:"", owner:"Blue", tile:[25,31] },
    { name:"STATIC", foundation:"1x1", flags:"MassSelectable=yes", owner:"Blue", tile:[28,31] },
    { name:"HIDDEN", foundation:"1x1", flags:"MassSelectable=yes\nSelectable=no", owner:"Blue", tile:[32,31] },
    { name:"ENEMY", foundation:"1x1", flags:"MassSelectable=yes", owner:"Amber", tile:[35,31] },
] as const;
export function massSelectSkirmish() {
    const cfg=rules.clone(), graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildupTime=0.02
[BuildingTypes]
${definitions.map((d,i)=>`${i+1}=${d.name}`).join("\n")}
${definitions.map(d=>`[${d.name}]
Strength=160
Owner=Indigo,Ochre
Sight=15
${d.flags}`).join("\n")}
[VAN]
Sight=12
MovementZone=Normal
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile(definitions.map(d=>`[${d.name}]\nFoundation=${d.foundation}`).join("\n")));
    const map=new MapFile().fromString(`[Basic]
Name=Pack selection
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
0=25025
1=37037
[Structures]
0=Blue,DEPOT,256,23,23,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,35,0,None,0,0,1,Guard,0,0,0,0,0
${definitions.map((d,i)=>`${i+2}=${d.owner},${d.name},256,${d.tile.join(",")},0,None,0,0,1,Guard,0,0,0,0,0`).join("\n")}
[Infantry]
0=Blue,MECHANIC,256,25,28,1,Guard,0,None,0,0,0,0`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics);
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const step=(n:number)=>{while(n-->0)tick();};
    const project=(o:any)=>new Vector2((o.tile.rx-22)*20+10,(o.tile.ry-22)*20+10);
    // The authored viewport uses a deterministic rectangular picker instead of
    // proprietary sprite shapes; actual world refs and the production handler,
    // selection model, Three.js drag box, order queue and morph tasks remain live.
    const ui=new Scene(), viewport={x:0,y:0,width:340,height:310};
    const hit={getEntitiesAtScreenBox:(box:any)=>game.world.getAllObjects().filter((o:any)=>
        o.isSpawned&&o.isTechno()&&box.containsPoint(project(o))).map(gameObject=>({gameObject}))};
    const selector=new UnitSelectionHandler({viewport},{get3DObject:()=>ui},local,game.getUnitSelection(),hit,2);
    const object=(name:string)=>game.world.getAllObjects().find(o=>o.name===name&&o.isSpawned)!;
    const read=()=>selector.getSelectedUnits().map(o=>o.name).sort();
    const drag=(a:{x:number,y:number},b:{x:number,y:number},clear=true)=>{
        selector.startBoxSelect(a);selector.updateBoxSelect(b);
        const accepted=selector.finishBoxSelect(b,clear);
        return {accepted,selected:read(),overlayRemoved:ui.children.length===0};
    };
    const around=(name:string,clear=true)=>{const p=project(object(name));return drag({x:p.x-5,y:p.y-5},{x:p.x+5,y:p.y+5},clear);};
    try {
        step(45);
        const single=Object.fromEntries(definitions.map(d=>{selector.deselectAll();return [d.name,around(d.name)];}));
        selector.deselectAll();
        const infantry=around("MECHANIC");
        const added=around("PACKED",false);
        const ignored=around("LOCKED",false);
        selector.deselectAll();
        const all=drag({x:59,y:80},{x:285,y:205});
        const reversed=drag({x:285,y:205},{x:59,y:80});
        const parents=definitions.map(d=>object(d.name));
        const initialVehicles=new Set(local.getOwnedObjects().filter(o=>o.name==="VAN").map(o=>o.id));
        const morphed:any[]=[];
        game.events.subscribe(EventType.ObjectMorph,(e:any)=>morphed.push({from:e.from.name,to:e.to.name,owner:e.to.owner.name,tick:game.currentTick}));
        actions.orderUnits(selector.getSelectedUnits().map(o=>o.id),OrderType.Move,33,34);
        step(180);
        const converted=parents.filter((o:any)=>o.replacedBy?.name==="VAN").map((o:any)=>o.name).sort();
        const remained=parents.filter(o=>o.isSpawned).map(o=>o.name).sort();
        const vehicles=local.getOwnedObjects().filter(o=>o.name==="VAN"&&!initialVehicles.has(o.id)).map(o=>({source:parents.find(p=>(p as any).replacedBy===o)?.name??null,tile:[o.tile.rx,o.tile.ry],spawned:o.isSpawned}));
        selector.selectSingleUnit(object("LOCKED"));
        const explicitClick=read();
        return {single,infantry,added,ignored,all,reversed,converted,remained,vehicles,morphed,explicitClick};
    } finally {selector.dispose();turns.dispose();game.dispose();}
}
