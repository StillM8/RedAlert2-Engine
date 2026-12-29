import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { dual, healing, actor } from "@/test/helpers/PhobosShieldTargetingScenario";
import { startOpenTransportScenario } from "@/test/helpers/OpenTransportScenario";

// These small registered types are original test content. The public ActionsApi,
// turn manager, target selector and projectiles do the work in every scenario.

for (const reverse of [false,true]) test("one order changes weapons at shield break, shield weapon "+
    (reverse?"secondary":"primary"),()=>{
    const g=startOpenTransportScenario("default",dual(reverse));
    try {
        const attacker=g.game.world.getAllObjects().find(o=>o.name==="VAN");
        expect(attacker.attackTrait.selectWeaponVersus(attacker,g.target,g.game)?.name).toBe("ShieldShot");
        g.attack();
        for (let n=0;n<120 && g.target.phobosShieldTrait.isActive();n++) g.step();
        expect(g.target.phobosShieldTrait.getHitPoints()).toBe(0);
        expect(g.target.healthTrait.getHitPoints()).toBe(1000);
        for (let n=0;n<120 && g.target.healthTrait.getHitPoints()===1000;n++) g.step();
        expect(g.target.healthTrait.getHitPoints()).toBe(989);
    } finally {g.dispose();}
},20000);

for (const [why,bypass,inherit,shieldHP] of [
    ["penetrating weapon uses body armor","Shield.Penetrate=yes\nShield.Penetrate.Types=BARRIER",false,30],
    ["penetration type mismatch still requires shield armor","Shield.Penetrate=yes\nShield.Penetrate.Types=Other",false,0],
    ["inherited body armor still absorbs via shield","",true,19],
] as const) test(why,()=>{
    const g=startOpenTransportScenario("default",dual(true,bypass,inherit));
    try {
        g.attack();
        const before=g.target.healthTrait.getHitPoints();
        for(let n=0;n<140 && g.target.phobosShieldTrait.getHitPoints()===30 && g.target.healthTrait.getHitPoints()===before;n++)g.step();
        expect(g.target.phobosShieldTrait.getHitPoints()).toBe(shieldHP);
        expect(g.target.healthTrait.getHitPoints()).toBe(shieldHP===30?989:1000);
    } finally {g.dispose();}
},20000);


for(const [name,initial,penetrates,bodyBefore,expected] of [
    ["repair wounded shield on a pristine friendly unit",5,false,100,[100,25]],
    ["no repair to broken shield even when the body needs repair",0,false,40,[80,0]],
    ["penetration bypasses repairable shield",5,true,40,[80,5]],
    ["full shield allows ordinary repair",30,false,40,[80,30]],
    ["repair beyond missing shield HP does not spill into a damaged body",25,false,40,[40,30]],
] as const) test(name,()=>{
    const g=healing(initial,penetrates);
    try {
        const rider=actor(g,"RIDER"), van=actor(g,"VAN");
        rider.healthTrait.health=bodyBefore;
        g.attack(van.id,rider.id);
        for(let n=0;n<140 && rider.healthTrait.getHitPoints()===bodyBefore && rider.phobosShieldTrait.getHitPoints()===initial;n++)g.step();
        expect([rider.healthTrait.getHitPoints(),rider.phobosShieldTrait.getHitPoints()]).toEqual([...expected]);
    } finally {g.dispose();}
},20000);

test("penetration does not acquire a full body to repair only its shield; foe cannot be healed",()=>{
    const g=healing(5,true);
    try {
        const van=actor(g,"VAN"),rider=actor(g,"RIDER"),foe=actor(g,"MECHANIC");
        foe.healthTrait.health=20;
        expect(van.attackTrait.selectWeaponVersus(van,rider,g.game)).toBeUndefined();
        expect(van.attackTrait.selectWeaponVersus(van,foe,g.game)).toBeUndefined();
    } finally {g.dispose();}
});

// Both independent extension selections are active in the same order. The
// shield's armor determines which weapon is valid even after ammo reloads.
test("shield break and Ares no-ammo selection coexist for one live attack order",()=>{
    const config=dual(false);
    config.mergeWith(new IniFile(`[VAN]
Ammo=3
InitialAmmo=3
Reload=60
ReloadAmount=3
NoAmmoWeapon=1
[ShieldShot]
Ammo=3
[HullShot]
Ammo=0
`));
    const g=startOpenTransportScenario("default",config);
    try {
        const van=actor(g,"VAN");
        expect(van.ammo).toBe(3);
        expect(van.attackTrait.selectWeaponVersus(van,g.target,g.game)?.name).toBe("ShieldShot");
        g.attack();
        for(let n=0;n<140 && g.target.phobosShieldTrait.isActive();n++)g.step();
        expect(g.target.phobosShieldTrait.getHitPoints()).toBe(0);
        expect(g.target.healthTrait.getHitPoints()).toBe(1000);
        expect(van.ammo).toBe(0);
        for(let n=0;n<100 && g.target.healthTrait.getHitPoints()===1000;n++)g.step();
        expect(g.target.healthTrait.getHitPoints()).toBe(989);
        expect(van.ammo).toBe(0);
        for(let n=0;n<140 && van.ammo!==3;n++)g.step();
        expect(van.ammo).toBe(3);
        expect(van.attackTrait.selectWeaponVersus(van,g.target,g.game)?.name).toBe("HullShot");
        const reloadedHp=g.target.healthTrait.getHitPoints();
        for(let n=0;n<120 && g.target.healthTrait.getHitPoints()===reloadedHp;n++)g.step();
        expect(g.target.healthTrait.getHitPoints()).toBe(reloadedHp-11);
        expect(van.ammo).toBe(3);
    } finally {g.dispose();}
},20000);
