import {expect,test} from "bun:test";
import {runSecondaryEffect as run,rebindSecondaryEffect as rebind,type SecondaryEffectOptions} from "../helpers/NpatchSecondaryDeathEffect";
import {WeaponType} from "@/game/WeaponType";
function assertResult(o:SecondaryEffectOptions,area:boolean,self:boolean){
    const r=run(o);expect(r.selection).toEqual({name:"TRIGGER",type:o.slot==="primary"?WeaponType.Primary:WeaponType.Secondary});
    expect(r.before.present).toBe(true);expect(r.before.armedDeath).toBe(o.explodes?"AREA_EFFECT":null);
    expect(r.before.witnessHP).toBe(100);expect(r.before.targetHP).toBe(100);
    expect(r.after.dead).toBe(!o.normal);expect(r.after.present).toBe(!!o.normal);
    expect(r.after.witnessHP).toBe(area?60:100);expect(r.after.targetHP).toBe(area?60:o.normal?95:100);
    if(area){
        expect(r.after.events.map(e=>e.event)).toEqual(["fire","destroy"]);
        expect(r.after.events[0].name).toBe("AREA_EFFECT");expect(r.after.events[0].tick).toBe(r.after.events[1].tick);
        expect(r.after.impacts).toEqual([{tick:r.after.events[0].tick,wh:"AREAWH",cell:[23,22]}]);
    }else if(o.normal){
        expect(r.after.events.map(e=>e.event)).toEqual(["fire"]);expect(r.after.impacts).toHaveLength(1);
        expect(r.after.impacts[0].wh).toBe("DAMAGE");expect(r.after.events[0].name).toBe("TRIGGER");
    }else{
        expect(r.after.events.map(e=>e.event)).toEqual(["destroy"]);expect(r.after.impacts).toEqual([]);
    }
    if(!o.normal){
        expect(r.after.events.at(-1).calledBySelf).toBe(self);
        expect(r.after.events.at(-1).weapon).toBe(self?"TRIGGER":"ENEMY_HIT");
    }
}
for(const edition of ["extended-169","none"] as const){
    for(const slot of ["primary","secondary"] as const){
        test(edition+" authored active "+slot+" auto effect despite Explodes=no",()=>assertResult({edition,slot},edition==="extended-169",true));
        test(edition+" explicit Explodes=yes "+slot+" triggers exactly once",()=>assertResult({edition,slot,explodes:true},true,true));
    }
    test(edition+" ordinary secondary fire is unchanged",()=>assertResult({edition,normal:true},false,false));
    test(edition+" separately destroyed actor is not implicitly armed",()=>assertResult({edition,enemyKills:true},false,false));
}

test("the added named route does not synthesize an omitted or unresolved declaration",()=>{
    for(const named of [false,"AbsentFixtureEffect"] as const){
        const r=run({named});expect(r.after.dead).toBe(true);expect(r.after.witnessHP).toBe(100);expect(r.after.impacts).toEqual([]);
    }
});
test("strict same-order rebind during real attack approach gives exactly one named effect and matching state",()=>{
    const r=rebind();expect(r.pre.tick).toBe(48);expect(r.pre.dead).toBe(false);expect(r.pre.impacts).toEqual([]);
    expect(r.post.dead).toBe(true);expect(r.post.witnessHP).toBe(60);expect(r.post.targetHP).toBe(60);
    expect(r.post.impacts).toEqual([{tick:54,wh:"AREAWH",cell:[23,22]}]);
    expect(r.equal).toBe(true);expect(r.compared).toBe(60);
});
