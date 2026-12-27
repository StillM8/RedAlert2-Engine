import {Scene,Vector2} from "three";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {DefaultActionHandler,ActionFilter} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {EventType} from "@/game/event/EventType";
import {SelectUnitsAction} from "@/game/action/SelectUnitsAction";
import {OrderActionContext} from "@/game/action/OrderActionContext";
import {startNpatchSpawnXPScenario} from "./NpatchSpawnXPScenario";

/** Actual airborne child produced by the carrier's player-issued attack. The
 * viewport uses authored test hit silhouettes, not original game's art. */
export function runSpawnSelection(edition:NpatchEdition, childSelectable=true) {
    const s=startNpatchSpawnXPScenario(edition,true,true,false,undefined,{childSelectable});
    const {game,local,carrier}=s.live, model=game.getUnitSelection();
    try {
        s.attack();
        for(let i=0;i<100&&!s.read().childAirborne;i++)s.step();
        const state=s.read(),child=game.world.getAllObjects().find(o=>o.id===state.childId);
        const pilot=local.getOwnedObjects().find(o=>o.name==="PILOT");
        if(!child||!state.linked||!state.childAirborne||!pilot)throw Error("Expected a real airborne child and independent aircraft");
        const ui=new Scene(),viewport={x:0,y:0,width:380,height:360};
        const project=(o:any)=>new Vector2(150+(o.tile.rx-22)*14,140+(o.tile.ry-22)*14-(o.zone===1?28:0));
        const hit={getEntitiesAtScreenBox:(box:any)=>game.world.getAllObjects().filter(o=>o.isSpawned&&o.isTechno()&&box.containsPoint(project(o))).map(gameObject=>({gameObject}))};
        const select=new UnitSelectionHandler({viewport},{get3DObject:()=>ui},local,model,hit,2,edition);
        const pointer=DefaultActionHandler.factory({},model,select,local,game.map,game,game.rules.audioVisual);
        const names=()=>select.getSelectedUnits().map(o=>o.name).sort();
        const selectedEvents:string[]=[];game.events.subscribe(EventType.ObjectSelected,(e:any)=>selectedEvents.push(e.target.name));
        const click=(o:any)=>pointer.execute({gameObject:o,tile:o.tile},select.getSelectedUnits(),ActionFilter.SelectOnly,false,false,{});
        const drag=(o:any)=>{const p=project(o);select.startBoxSelect({x:p.x-3,y:p.y-3});select.updateBoxSelect({x:p.x+3,y:p.y+3});
            const accepted=select.finishBoxSelect({x:p.x+3,y:p.y+3},true);return {accepted,names:names(),overlayClosed:!ui.children.length};};
        const pilotAccepted=click(pilot),childAccepted=click(child),clicked=names();
        select.selectSingleUnit(pilot);select.toggleSelection(child);const toggled=names();
        select.selectSingleUnit(pilot);const boxed=drag(child);
        select.selectSingleUnit(pilot);select.selectByType();const typeFirst=names();select.selectByType();const typeAll=names();
        select.selectMultipleUnits([carrier,child,pilot]);select.createGroup(2);select.deselectAll();select.selectGroup(2);const recalled=names();
        select.deselectAll();select.selectCombatants();const combat=names();
        const orderContext=new OrderActionContext(), raw=new SelectUnitsAction(game,orderContext);raw.player=local;
        const input=new SelectUnitsAction(game,orderContext);input.unitIds=[child.id,pilot.id];raw.unserialize(input.serialize());raw.process();
        const decoded=orderContext.getOrCreateSelection(local).getSelectedUnits().map(o=>o.name).sort();
        for(let i=0;i<200&&!s.read().dead;i++)s.step();
        const done=s.read();
        return {childFlag:child.rules.selectable,childId:child.id,parentId:child.spawnLinkTrait?.getParent()?.id,
            carrierId:carrier.id,independentLinked:!!pilot.spawnLinkTrait?.getParent(),airborne:state.childAirborne,
            pilotAccepted,childAccepted,clicked,toggled,boxed,typeFirst,typeAll,recalled,combat,decoded,
            childEvents:selectedEvents.filter(n=>n===child.name).length,pilotEvents:selectedEvents.filter(n=>n===pilot.name).length,
            killed:done.dead,shots:done.shots.map(a=>a.unit),killActor:done.defeats[0]?.unit};
    } finally{s.dispose();}
}
