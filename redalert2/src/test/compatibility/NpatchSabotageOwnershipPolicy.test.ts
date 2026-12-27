import {expect,test} from "bun:test";
import {PlantC4Task} from "@/game/gameobject/task/PlantC4Task";
test("B30 preserves the existing game bridge exception and stock task descriptor",()=>{
    const game={rules:{npatchEdition:"extended-169"},areFriendly:()=>true};
    const ordinary={id:17,isDestroyed:false,invulnerableTrait:{isActive:()=>false}};
    const bridge={...ordinary,cabHutTrait:{}};
    expect(new PlantC4Task(game,ordinary).isAllowed({})).toBe(false);
    expect(new PlantC4Task(game,bridge).isAllowed({})).toBe(true);
    const regular=new PlantC4Task(game,ordinary),forced=new PlantC4Task(game,ordinary,true);
    expect(forced.isAllowed({})).toBe(true);
    expect(regular.getDeterministicState()).toMatchObject({type:"unclassified-task",kind:"npatch-plant-c4",targetId:17,forceAttack:false});
    expect(forced.getDeterministicState()).toMatchObject({type:"unclassified-task",kind:"npatch-plant-c4",targetId:17,forceAttack:true});
    expect(forced.getDeterministicState()).not.toEqual(regular.getDeterministicState());
    const stock={rules:{npatchEdition:"none"},areFriendly:()=>true};
    const stockNormal=new PlantC4Task(stock,ordinary),stockForced=new PlantC4Task(stock,ordinary,true);
    expect(stockNormal.isAllowed({})).toBe(true);expect(stockNormal.getDeterministicState()).toEqual(stockForced.getDeterministicState());
    expect(stockNormal.getDeterministicState()).not.toHaveProperty("kind");
});
