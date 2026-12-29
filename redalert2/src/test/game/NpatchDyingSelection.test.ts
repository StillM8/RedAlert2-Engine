import {expect,test} from "bun:test";
import {ActionFilter,DefaultActionHandler} from "@/gui/screen/game/worldInteraction/DefaultActionHandler";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {OrderActionContext} from "@/game/action/OrderActionContext";
import {SelectUnitsAction} from "@/game/action/SelectUnitsAction";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import {startFallImpactScenario} from "../helpers/NpatchFallImpact";

// Use a real move, lethal shot and multi-tick fall; don't set flags manually.
// Amber's UI/controller and serialized command both address actual owned units.
function run(edition:NpatchEdition, kind:"infantry"|"vehicle", lethal=true){
    const s=startFallImpactScenario(edition,kind,false,lethal?25:3);
    try{
        const game=s.game, player=game.getPlayerByName("Amber"), model=game.getUnitSelection();
        const flyer=player.getOwnedObjects().find(o=>o.name==="TESTFLYER")!;
        const other=player.getOwnedObjects().find(o=>o.name==="WITNESS")!;
        const handler=new UnitSelectionHandler({}, {},player,model,{},2,edition,game);
        const pointer=DefaultActionHandler.factory({},model,handler,player,game.map,game,game.rules.audioVisual);
        const click=(obj:any)=>pointer.execute({gameObject:obj,tile:obj.tile},handler.getSelectedUnits(),ActionFilter.SelectOnly,false,false,{});
        const raw=()=>{const ctx=new OrderActionContext(), wire=new SelectUnitsAction(game,ctx),recv=new SelectUnitsAction(game,ctx);
            wire.unitIds=[other.id,flyer.id];recv.unserialize(wire.serialize());recv.player=player;recv.process();
            const decoded=ctx.getOrCreateSelection(player);return ()=>[decoded.isSelected(other),decoded.isSelected(flyer)];};
        const badge=model.getOrCreateSelectionModel(flyer);
        expect(click(flyer)).toBe(true);handler.createGroup(1);
        expect(model.isSelected(flyer)).toBe(true);expect(badge.isSelected()).toBe(true);const preHitCommand=raw();expect(preHitCommand()).toEqual([true,true]);
        s.attack();for(let i=0;i<200 && (lethal?!s.read().crashing:s.read().hp===10);i++)s.step();
        const state=s.read();expect(state.destroyed).toBe(false);expect(state.present).toBe(true);
        expect(state.crashing).toBe(lethal);expect(state.elevation).toBeGreaterThan(0);
        const retained=[model.isSelected(flyer),badge.isSelected(),model.captureState().selected.includes(flyer.id)];
        handler.selectSingleUnit(other);const accepted=click(flyer);
        const kept=model.isSelected(other), wire=raw()();expect(preHitCommand()).toEqual(wire);model.deselectAll();handler.selectSingleUnit(other);handler.toggleSelection(flyer);
        const toggled=model.isSelected(flyer);handler.deselectAll();handler.selectGroup(1);const recalled=model.isSelected(flyer);
        model.deselectAll();model.addToSelection(flyer);expect(model.isSelected(flyer)).toBe(recalled);
        if(lethal){for(let i=0;i<200&&!s.read().destroyed;i++)s.step();
            expect(s.read().events.filter(e=>e.event==="destroy").map(e=>e.attributed)).toEqual([true]);
            expect(s.read().witnessHp).toBe(80);
            if (edition==="extended-169" && kind==="infantry") {handler.selectSingleUnit(other);expect(click(flyer)).toBe(false);expect(model.isSelected(other)).toBe(true);}

        }
        return {retained,accepted,kept,wire,toggled,recalled};
    }finally{s.dispose();}
}
test("B46: a falling #169 infantry leaves selection immediately and cannot replace a live choice through click, toggle, recall or encoded selection",()=>{
    expect(run("extended-169","infantry")).toEqual({retained:[false,false,false],accepted:false,kept:true,wire:[true,false],toggled:false,recalled:false});
});
test("ordinary damaged infantry still selects; unaffected edition and non-infantry preserve legacy selection behavior",()=>{
    expect(run("extended-169","infantry",false)).toEqual({retained:[true,true,true],accepted:true,kept:false,wire:[true,true],toggled:true,recalled:true});
    for(const [edition,kind] of [["none","infantry"],["extended-169","vehicle"]] as const){
        expect(run(edition,kind)).toEqual({retained:[true,true,true],accepted:true,kept:false,wire:[true,true],toggled:true,recalled:true});
    }
});
