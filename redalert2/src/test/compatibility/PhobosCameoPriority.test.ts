import { expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { ObjectType } from "@/engine/type/ObjectType";
import { ArmorRegistry } from "@/extensions/ares/AresArmor";
import { TechnoRules } from "@/game/rules/TechnoRules";
import { SuperWeaponRules } from "@/game/rules/SuperWeaponRules";
import { SuperWeaponStatus } from "@/game/SuperWeapon";
import { QueueType } from "@/game/player/production/ProductionQueue";
import { CombatantSidebarModel } from "@/gui/screen/game/component/hud/viewmodel/CombatantSidebarModel";
import { SidebarCategory } from "@/gui/screen/game/component/hud/viewmodel/SidebarModel";

function section(name:string,priority?:number){
    const s=new IniSection(name);
    if(priority!==undefined)s.set("CameoPriority",String(priority));
    return s;
}
function techno(name:string,priority?:number){
    return new TechnoRules(ObjectType.Building, section(name,priority), 0, {}, new ArmorRegistry());
}
function special(name:string,priority?:number){
    return new SuperWeaponRules(0).readIni(section(name,priority));
}
function fixture(prioritized:boolean){
    const tech=techno("Defense",prioritized?4:undefined);
    let specials = [special("Alpha",prioritized?-2:undefined),special("Beta",prioritized?9:undefined)];
    const queue={type:QueueType.Armory,maxSize:10,currentSize:0,find:()=>[],getFirst:()=>undefined};
    const production={getAvailableObjects:()=>[tech], getQueueForObject:()=>queue,
        getFactoryTypeForQueueType:()=>1, getQueueTypeForObject:()=>QueueType.Armory, hasVeteranType:()=>false};
    const player={production,buildings:[],getBuildLimitCount:()=>0,superWeaponsTrait:{
        getAll:()=>specials.map(rules=>({rules,name:rules.name,status:SuperWeaponStatus.Ready,getChargeProgress:()=>1}))
    }};
    const game={rules:{general:{padAircraft:[]}},getObject:()=>({cameo:"defense.shp"})};
    const model=new CombatantSidebarModel(player,game);
    const tab=model.tabs[SidebarCategory.Armory];
    return {model, game, tab, names:()=>tab.items.map(it=>it.target.rules.name),
        removeBeta:()=>{specials=specials.filter(s=>s.name!=="Beta");}, removeAll:()=>{specials=[];}};
}
test("CameoPriority is read on techno and special rules, defaulting to zero",()=>{
    expect(techno("X",7).cameoPriority).toBe(7);
    expect(special("X",-3).cameoPriority).toBe(-3);
    expect(techno("X").cameoPriority).toBe(0);
    expect(special("X").cameoPriority).toBe(0);
});
test("mixed armory priorities govern full rebuild and subsequent special availability changes",()=>{
    const f=fixture(true);
    f.model.updateAvailableObjects(f.game);
    expect(f.names()).toEqual(["Beta","Defense","Alpha"]);
    const defense=f.tab.items[1];
    defense.progress=.65;
    f.removeBeta();f.model.updateSuperWeapons();
    expect(f.names()).toEqual(["Defense","Alpha"]);
    expect(f.tab.items[0]).toBe(defense);
    expect(f.tab.items[0].progress).toBe(.65);
    f.removeAll();f.model.updateSuperWeapons();
    expect(f.names()).toEqual(["Defense"]);
    expect(f.tab.flashing).toBe(false);
});
test("zero priorities retain the original order on both update paths",()=>{
    const f=fixture(false);
    f.model.updateAvailableObjects(f.game);
    expect(f.names()).toEqual(["Alpha","Beta","Defense"]);
    f.model.updateSuperWeapons();
    expect(f.names()).toEqual(["Alpha","Beta","Defense"]);
});
