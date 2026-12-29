import { expect,test } from "bun:test";
import { startNpatchImpactAirburstScenario } from "@/test/helpers/NpatchImpactAirburstScenario";

function fire(...args:Parameters<typeof startNpatchImpactAirburstScenario>){
    const g=startNpatchImpactAirburstScenario(...args);
    try{
        const before=g.read(), initial=Array(9).fill(1000);if(args[8])initial[4]=18;
        expect(before.hp).toEqual(initial);
        g.attack();
        for(let i=0;i<180;i++){
            g.step();
            const s=g.read();
            if(s.trace.some(e=>e.kind==="impact")&&!s.liveProjectiles)break;
        }
        const after=g.read();
        expect(after.shots).toHaveLength(1);expect(after.shots[0].weapon).toBe("ParentWeapon");
        expect(after.liveProjectiles).toBe(0);
        expect(after.trace.every(e=>e.owner==="Blue"&&e.source===before.source)).toBe(true);
        return after;
    }finally{g.dispose();}
}
function impacts(s:ReturnType<typeof fire>){return s.trace.filter(e=>e.kind==="impact");}
function children(s:ReturnType<typeof fire>){return s.trace.filter(e=>e.kind==="spawn"&&e.weapon==="ChildWeapon");}
test("F20: Airburst=no parent impact and vertical Cluster=1 child apply two distinct ordinary warheads",()=>{
    const s=fire("extended-169");
    expect(s.hp[4]).toBe(982);
    expect(impacts(s).map(e=>e.warhead)).toEqual(["ParentWH","ChildWH"]);
    const parent=impacts(s)[0], child=children(s)[0], effect=impacts(s)[1];
    expect(children(s)).toHaveLength(1);expect(child.origin).toEqual(parent.position);
    expect(child.tick).toBeGreaterThanOrEqual(parent.tick);
    expect(effect.position).toEqual(parent.position);
    expect(s.hp.filter((h,i)=>i!==4&&h<1000)).toEqual([]);
});
test("ordinary nonbuilding target receives both direct hits and normal arcing travel precedes all child effects",()=>{
    const vehicle=fire("extended-169",1,"normal",false,false,true);
    expect(vehicle.hp[4]).toBe(982);
    expect(children(vehicle)[0].targetId).toBe(vehicle.center);
    const arc=fire("extended-169",1,"normal",false,true);
    const parent=impacts(arc)[0], child=children(arc)[0], launch=arc.trace[0];
    expect(parent.tick).toBeGreaterThan(launch.tick);
    expect(child.tick).toBeGreaterThanOrEqual(parent.tick);
    expect(child.origin).toEqual(parent.position);
    expect(arc.hp[4]).toBe(982);
});
test("explicit cluster count and fixed three-by-three area; nine reproduces the full cell pool",()=>{
    for(const count of [4,9,12]){
        const s=fire("extended-169",count,"normal",false,false,false,false,5);
        expect(children(s)).toHaveLength(count);
        const parent=impacts(s).find(e=>e.warhead==="ParentWH");
        const hits=impacts(s).filter(e=>e.warhead==="ChildWH");
        expect(hits).toHaveLength(count);
        expect(children(s).every(c=>c.origin.join(",")===parent.position.join(","))).toBe(true);
        expect(hits.every(h=>Math.abs(h.tile[0]-parent.tile[0])<=1&&Math.abs(h.tile[1]-parent.tile[1])<=1)).toBe(true);
        if(count>=9)expect(new Set(hits.map(h=>h.tile.join(","))).size).toBe(9);
        expect(s.hp).toEqual(s.cells.map(([x,y],i)=>1000-(i===4?11:0)-
            7*hits.filter(h=>h.tile[0]===x&&h.tile[1]===y).length));
    }
});
test("explicit nested impact children deliver a finite third independent warhead; cycles and unknown child are refused",()=>{
    const nested=fire("extended-169",1,"nested");
    expect(nested.hp[4]).toBe(979);
    expect(impacts(nested).map(e=>e.warhead)).toEqual(["ParentWH","ChildWH","GrandWH"]);
    for(const mode of ["cycle","missing"] as const){
        const rejected=fire("extended-169",1,mode);
        expect(rejected.hp[4]).toBe(989);
        expect(children(rejected)).toHaveLength(0);
        expect(impacts(rejected).map(e=>e.warhead)).toEqual(["ParentWH"]);
    }
});
test("outside edition or missing child/zero count retain the previous ordinary parent shot; native Airburst=yes trajectory is held",()=>{
    for(const args of [["none",1],["extended-169",0],["extended-169",1,"none"],["extended-169",257]] as Parameters<typeof startNpatchImpactAirburstScenario>[]){
        const s=fire(...args);
        expect(s.hp[4]).toBe(989);expect(children(s)).toHaveLength(0);
        expect(impacts(s).map(e=>e.warhead)).toEqual(["ParentWH"]);
    }
    const stock=fire("none",1,"normal",true);
    const held=fire("extended-169",1,"normal",true);
    expect(held.trace).toEqual(stock.trace);
    expect(held.hp).toEqual(stock.hp);
    expect(held.hp[4]).toBe(993);
});
test("an ordinary child finishing the damaged fragile target attributes the real kill and XP to the original shooter",()=>{
    const s=fire("extended-169",1,"normal",false,false,true,true,.5,true);
    expect(s.hp[4]).toBe(0);expect(s.deaths).toHaveLength(1);
    expect(s.deaths[0]).toMatchObject({target:s.center,source:s.source,owner:"Blue",weapon:"ChildWeapon"});
    expect(s.xp).toBe(50);expect(impacts(s).map(e=>e.warhead)).toEqual(["ParentWH","ChildWH"]);
    const stock=fire("none",1,"normal",false,false,true,true,.5,true);
    expect(stock.hp[4]).toBe(7);expect(stock.deaths).toEqual([]);expect(stock.xp).toBe(0);
});
test("unsupported multi-cell vertical delivery and explosive nested count budget refuse the child plan only",()=>{
    const vertical=fire("extended-169",4,"normal",false,false,false,true);
    expect(vertical.hp[4]).toBe(989);expect(children(vertical)).toHaveLength(0);
    const nested=fire("extended-169",64,"nestedHuge",false,false,false,false);
    expect(nested.hp[4]).toBe(989);expect(children(nested)).toHaveLength(0);
});


test("real distinct ordinary impact child receives its own named effect, shield stage and status-only legacy pulse without bypassing normal damage",()=>{
    const ordinary=fire("extended-169",1,"normal",false,false,false,true,.5,false,"ordinary");
    const [parent,child]=impacts(ordinary);
    expect(parent.centerState.hp).toBe(989);expect(parent.centerState.effect.external).toBeUndefined();
    expect(child.centerState.hp).toBe(975);expect(child.centerState.effect.external.map((e:any)=>e.name)).toEqual(["ChildExposure"]);
    expect(ordinary.hp[4]).toBe(975);expect(children(ordinary)[0].origin).toEqual(parent.position);
    const shield=fire("extended-169",1,"normal",false,false,false,true,.5,false,"shield");
    expect(impacts(shield)[0].centerState.shield).toBe(19);expect(impacts(shield)[1].centerState.shield).toBe(5);
    expect(shield.hp[4]).toBe(1000);expect(shield.centerState.effect.external.map((e:any)=>e.name)).toEqual(["ChildExposure"]);
    const pulse=fire("extended-169",1,"normal",false,false,false,true,.5,false,"pulse");
    expect(impacts(pulse)[0].centerState.shield).toBe(19);expect(impacts(pulse)[1].centerState.shield).toBe(19);
    expect(impacts(pulse)[1].centerState.emp).toBe(7);expect(pulse.hp[4]).toBe(1000);expect(pulse.centerState.effect.external).toBeUndefined();
    expect(pulse.hp.filter((h,i)=>i!==4&&h!==1000)).toEqual([]);
},30000);
