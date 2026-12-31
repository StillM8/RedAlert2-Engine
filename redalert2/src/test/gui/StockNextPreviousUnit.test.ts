import {expect,test} from "bun:test";
import {SelectNextUnitCmd} from "@/gui/screen/game/worldInteraction/keyboard/command/SelectNextUnitCmd";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {IniFile} from "@/data/IniFile";
import {startBranchingCampaign} from "../helpers/BranchingCampaign";

function authoredCycle(selectable=true){
    const m=startBranchingCampaign(undefined,undefined,1,s=>s,{edition:"none",npatchEdition:"none",
        rulesOverlay:selectable?undefined:new IniFile("[MECHANIC]\nSelectable=no")});
    const selection=new UnitSelectionHandler(undefined,undefined,m.local,m.game.getUnitSelection(),undefined,2);
    const units=m.local.getOwnedObjects().filter(o=>o.isUnit()).sort((a,b)=>
        a.tile.dx+1000*a.tile.dy-(b.tile.dx+1000*b.tile.dy)+0.1*(b.position.subCell-a.position.subCell));
    expect(units).toHaveLength(2);
    expect(units.every(u=>u.name==="MECHANIC"&&u.owner===m.local&&u.isSpawned&&u.rules.selectable===selectable)).toBe(true);
    expect(units.map(u=>u.tile.ry).sort()).toEqual([21,22]);
    const [first,last]=units,pans:Array<[number,number]>=[];
    const command=new SelectNextUnitCmd(selection,{
        computeCameraPanFromTile:(x:number,y:number)=>[x,y],
    },{setPan:(p:[number,number])=>pans.push(p)},m.local,m.game.getWorld());
    const press=(reverse=false)=>{
        command.setReverse(reverse);command.execute();
    };
    const witness=(u:any)=>{
        expect(selection.getSelectedUnits().map(o=>o.id)).toEqual([u.id]);
        expect(pans.at(-1)).toEqual([u.tile.rx,u.tile.ry]);
    };
    return {m,selection,first,last,pans,press,witness,dispose(){command.dispose();m.dispose();}};
}
test("stock Next Unit anchors to a genuinely clicked single owned courier",()=>{
    const f=authoredCycle();try{
        f.selection.selectSingleUnit(f.first);expect(f.selection.getSelectedUnits()).toEqual([f.first]);
        f.press();f.witness(f.last);expect(f.pans).toHaveLength(1);
    }finally{f.dispose();}
});
test("stock Previous Unit anchors to a genuinely clicked single owned courier",()=>{
    const f=authoredCycle();try{
        f.selection.selectSingleUnit(f.last);expect(f.selection.getSelectedUnits()).toEqual([f.last]);
        f.press(true);f.witness(f.first);expect(f.pans).toHaveLength(1);
    }finally{f.dispose();}
});
test("stock unit cycling wraps at both live boundaries and survives direction changes",()=>{
    const f=authoredCycle();try{
        f.selection.selectSingleUnit(f.last);
        f.press();f.witness(f.first);f.press(true);f.witness(f.last);
        f.press();f.witness(f.first);f.press();f.witness(f.last);expect(f.pans).toHaveLength(4);
    }finally{f.dispose();}
});
test("stock unit cycling retains initial direction and first-owned multi-selection anchor",()=>{
    const f=authoredCycle();try{
        expect(f.selection.getSelectedUnits()).toEqual([]);
        f.press();f.witness(f.first);
        f.selection.deselectAll();f.press(true);f.witness(f.last);
        f.selection.selectMultipleUnits([f.first,f.last]);expect(f.selection.getSelectedUnits().map(o=>o.id)).toEqual([f.first.id,f.last.id]);
        f.press();f.witness(f.last);expect(f.pans).toHaveLength(3);
    }finally{f.dispose();}
    const rejected=authoredCycle(false);try{
        expect(rejected.selection.selectSingleUnit(rejected.first)).toBe(false);
        rejected.press();rejected.press(true);
        expect(rejected.selection.getSelectedUnits()).toEqual([]);expect(rejected.pans).toEqual([]);
    }finally{rejected.dispose();}
});
