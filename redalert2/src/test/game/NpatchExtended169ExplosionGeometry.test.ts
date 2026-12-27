import { expect,test } from "bun:test";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { Coords } from "@/game/Coords";
import { startNpatchExplosionGeometryScenario } from "@/test/helpers/NpatchExplosionGeometryScenario";
function fire(...args:Parameters<typeof startNpatchExplosionGeometryScenario>){
    const g=startNpatchExplosionGeometryScenario(...args);
    try{
        const pre=g.read();g.attack();
        for(let i=0;i<150&&!g.read().impacts.length;i++)g.step();
        const after=g.read();expect(after.shots).toHaveLength(1);expect(after.impacts).toHaveLength(1);
        const impact=after.impacts[0];
        return {pre,after,impact};
    }finally{g.dispose();}
}
function expectedHP(impact:any,object:"air"|"witness",spread:number,vertical:number){
    const [x,y,z]=impact.position,[ox,oy,oz]=impact[object].position;
    const distance=Math.hypot(x-ox,vertical*(y-oy),z-oz)/Coords.LEPTONS_PER_TILE;
    return 1000-(distance>spread?0:Math.floor(100-80*distance/spread));
}
test("F16: a genuine ground impact now reaches nearby airborne targets with tripled vertical distance",()=>{
    const stock=fire("none");
    expect(stock.impact.zone).toBe(ZoneType.Ground);
    expect(stock.impact.air.zone).toBe(ZoneType.Air);
    expect(stock.impact.air.hp).toBe(1000);
    const local=fire("extended-169");
    expect(local.impact.zone).toBe(ZoneType.Ground);
    expect(local.impact.air.zone).toBe(ZoneType.Air);
    const expected=expectedHP(local.impact,"air",8,3);
    expect(expected).toBeLessThan(1000);
    expect(local.impact.air.hp).toBe(expected);
    expect(local.impact.witness.hp).toBe(expectedHP(local.impact,"witness",8,1));
    expect(local.impact.ground.hp).toBe(900);
    expect(local.impact.air.hp).toBeGreaterThan(expectedHP(local.impact,"air",8,1));
    expect(local.impact.witness.hp).toBe(stock.impact.witness.hp);
});
test("tripled height excludes aircraft outside the authored blast radius even if planar/unscaled distance was in range",()=>{
    const {impact}=fire("extended-169",false,3);
    expect(impact.air.zone).toBe(ZoneType.Air);
    expect(expectedHP(impact,"air",3,3)).toBe(1000);
    expect(expectedHP(impact,"air",3,1)).toBeLessThan(1000);
    expect(impact.air.hp).toBe(1000);
    expect(impact.witness.hp).toBeLessThan(1000);
});
test("IsFlatExplosion restricts airborne damage but not ordinary ground victims; outside edition the key is inert",()=>{
    const local=fire("extended-169",true);
    expect(local.impact.air.hp).toBe(1000);
    expect(local.impact.witness.hp).toBeLessThan(1000);
    expect(local.impact.witness.hp).toBe(fire("extended-169",false).impact.witness.hp);
    expect(fire("none",true).impact).toEqual(fire("none",false).impact);
});
test("actual airborne-target shot detonates in air; FlatExplosion leaves the airborne target unhurt, not the projectile unfired",()=>{
    const stock=fire("none",true,8,true);
    expect(stock.impact.zone).toBe(ZoneType.Air);
    expect(stock.impact.air.hp).toBeLessThan(1000);
    const local=fire("extended-169",false,8,true);
    expect(local.impact.zone).toBe(ZoneType.Air);
    expect(local.impact.air.hp).toBe(expectedHP(local.impact,"air",8,3));
    expect(local.impact.air.hp).toBeLessThan(1000);
    expect(local.impact.witness.hp).toBe(expectedHP(local.impact,"witness",8,3));
    expect(local.impact.witness.hp).toBeGreaterThan(stock.impact.witness.hp);
    expect(local.impact.ground.hp).toBe(stock.impact.ground.hp);
    const flat=fire("extended-169",true,8,true);
    expect(flat.impact.zone).toBe(ZoneType.Air);
    expect(flat.impact.air.hp).toBe(1000);
    expect(flat.impact.witness.hp).toBe(local.impact.witness.hp);
});
test("landed aircraft on ground still follow normal ground-victim damage",()=>{
    const ordinary=fire("none",true,8,false,false);
    const flat=fire("extended-169",true,8,false,false);
    expect(flat.impact.air.zone).toBe(ZoneType.Ground);
    expect(flat.impact.air.hp).toBeLessThan(1000);
    expect(flat.impact.air.hp).toBe(ordinary.impact.air.hp);
});
test("zero-spread remains a direct hit only; flat still excludes actual airborne direct hits",()=>{
    const ground=fire("extended-169",false,0);
    expect([ground.impact.ground.hp,ground.impact.witness.hp,ground.impact.air.hp]).toEqual([900,1000,1000]);
    const air=fire("extended-169",false,0,true);
    expect([air.impact.ground.hp,air.impact.witness.hp,air.impact.air.hp]).toEqual([1000,1000,900]);
    const flat=fire("extended-169",true,0,true);
    expect([flat.impact.ground.hp,flat.impact.witness.hp,flat.impact.air.hp]).toEqual([1000,1000,1000]);
});

test("eligible real air and ground impacts receive ordinary named armor and shield damage only after #169 geometry; flat and legacy status-only stay isolated",()=>{
    const ordinary=fire("extended-169",false,8,false,true,"ordinary").impact;
    const expected=(i:any,name:"air"|"witness",vertical:number)=>{
        const [x,y,z]=i.position,[ox,oy,oz]=i[name].position;
        const d=Math.hypot(x-ox,vertical*(y-oy),z-oz)/Coords.LEPTONS_PER_TILE;
        return d>8?0:Math.floor(50-40*d/8);
    };
    expect(ordinary.air.hp).toBe(1000-expected(ordinary,"air",3));
    expect(ordinary.witness.hp).toBe(1000-expected(ordinary,"witness",1));
    expect(ordinary.ground.hp).toBe(950);
    for(const o of [ordinary.air,ordinary.witness,ordinary.ground])expect(o.effect.external.map((e:any)=>e.name)).toEqual(["BlastArmor"]);
    const shield=fire("extended-169",false,8,false,true,"shield").impact;
    expect(shield.air.hp).toBe(1000);expect(shield.air.shield).toBe(150-expected(shield,"air",3));
    expect(shield.air.effect.external.map((e:any)=>e.name)).toEqual(["BlastArmor"]);
    const flat=fire("extended-169",true,8,false,true,"shield").impact;
    expect(flat.air.hp).toBe(1000);expect(flat.air.shield).toBe(150);expect(flat.air.effect.external).toBeUndefined();
    expect(flat.witness.hp).toBe(shield.witness.hp);expect(flat.witness.effect.external.map((e:any)=>e.name)).toEqual(["BlastArmor"]);
    const directFlat=fire("extended-169",true,8,true,true,"shield").impact;
    expect(directFlat.zone).toBe(ZoneType.Air);expect(directFlat.air.hp).toBe(1000);expect(directFlat.air.shield).toBe(150);
    expect(directFlat.air.effect.external).toBeUndefined();
    expect(directFlat.witness.hp).toBe(1000-expected(directFlat,"witness",3));
    expect(directFlat.witness.effect.external.map((e:any)=>e.name)).toEqual(["BlastArmor"]);
    const pulse=fire("extended-169",true,8,false,true,"pulse").impact;
    expect(pulse.air.hp).toBe(1000);expect(pulse.air.shield).toBe(150);expect(pulse.air.emp).toBe(0);
    expect(pulse.witness.hp).toBe(1000);expect(pulse.witness.shield).toBe(150);expect(pulse.witness.emp).toBe(90);
    expect(pulse.ground.hp).toBe(1000);expect(pulse.ground.emp).toBe(100);
    for(const o of [pulse.air,pulse.witness,pulse.ground])expect(o.effect.external).toBeUndefined();
},30000);
