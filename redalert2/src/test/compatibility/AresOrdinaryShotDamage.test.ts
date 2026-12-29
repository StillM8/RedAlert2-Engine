import {expect,test} from "bun:test";
import {IniSection} from "@/data/IniSection";
import {ObjectType} from "@/engine/type/ObjectType";
import {WeaponRules} from "@/game/rules/WeaponRules";
import {ProjectileRules} from "@/game/rules/ProjectileRules";
import {WarheadRules} from "@/game/rules/WarheadRules";
import {suppressAresOrdinaryShotDamage} from "@/extensions/ares/AresOrdinaryShotDamage";
const section=(entries:Record<string,string>)=>{
    const ini=new IniSection("Authored");for(const [k,v] of Object.entries(entries)) ini.set(k,v);
    return ini;
};
const weapon=(entries:Record<string,string>={})=>new WeaponRules(section({Damage:"23",ApplyDamage:"no",...entries}));
const projectile=(entries:Record<string,string>={})=>new ProjectileRules(ObjectType.Projectile,section({Inviso:"yes",AG:"yes",...entries}));
const warhead=(entries:Record<string,string>={})=>new WarheadRules(section({
    CellSpread:"0",Verses:"100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%",...entries}));
const plain={ordinaryProfiles:true,ownPrimaryOrSecondary:true,ordinaryGroundVehiclePair:true};

test("ApplyDamage parses the pinned nullable bool's first character without changing authored Damage",()=>{
    for(const value of ["yes","TRUE","1","Yes-extra","t","1anything"]){
        const w=weapon({ApplyDamage:value});expect(w.aresApplyDamage).toBe(true);expect(w.damage).toBe(23);
    }
    for(const value of ["no","FALSE","0","No-tail","f","0anything"]){
        const w=weapon({ApplyDamage:value});expect(w.aresApplyDamage).toBe(false);expect(w.damage).toBe(23);
    }
    for(const value of ["","off","on","bad","2","-1"]){
        const w=weapon({ApplyDamage:value});expect(w.aresApplyDamage).toBeUndefined();
        expect(suppressAresOrdinaryShotDamage(w,projectile(),warhead(),plain)).toBe(false);
    }
    const omitted=new WeaponRules(section({Damage:"23"}));expect(omitted.aresApplyDamage).toBeUndefined();
    expect(suppressAresOrdinaryShotDamage(omitted,projectile(),warhead(),plain)).toBe(false);
});

test("only explicit opt-out and plain positive conventional direct shot scope",()=>{
    const allowed=weapon(),p=projectile(),h=warhead();
    expect(suppressAresOrdinaryShotDamage(allowed,p,h,plain)).toBe(true);
    expect(suppressAresOrdinaryShotDamage(allowed,projectile({Inviso:"no",ROT:"1"}),h,plain)).toBe(true);
    for(const flag of Object.keys(plain))expect(suppressAresOrdinaryShotDamage(allowed,p,h,{...plain,[flag]:false})).toBe(false);
    for(const patch of [{ApplyDamage:"yes"},{Damage:"0"},{Damage:"-30"}])
        expect(suppressAresOrdinaryShotDamage(weapon(patch),p,h,plain)).toBe(false);
    for(const key of ["IsSonic","UseFireParticles","IsLaser","IsMagBeam","IsRadBeam","IsElectricBolt",
        "Wave.IsLaser","AreaFire","LimboLaunch","Spawner","Suicide","Abductor"])
        expect(suppressAresOrdinaryShotDamage(weapon({[key]:"yes"}),p,h,plain)).toBe(false);
    for(const patch of [{AmbientDamage:"3"},{RadLevel:"1"}])
        expect(suppressAresOrdinaryShotDamage(weapon(patch),p,h,plain)).toBe(false);
});

test("excluded specialist projectiles, area, special and zero-damage effects remain outside scope",()=>{
    const w=weapon(),p=projectile(),h=warhead();
    for(const key of ["Arcing","Vertical","Proximity","Ranged","Airburst","Splits","FlakScatter","Inaccurate","AA"])
        expect(suppressAresOrdinaryShotDamage(w,projectile({[key]:"yes"}),h,plain)).toBe(false);
    for(const patch of [{Inviso:"no",ROT:"5"},{ShrapnelWeapon:"Child"},{AirburstWeapon:"Child"},{AttachedSystem:"Smoke"}])
        expect(suppressAresOrdinaryShotDamage(w,projectile(patch),h,plain)).toBe(false);
    for(const key of ["AllowZeroDamage","Parasite","IvanBomb","MindControl","Temporal","Airstrike",
        "Sonic","EMEffect","Psychedelic","KillDriver","Radiation","Culling","Rocker","Shield.Break"])
        expect(suppressAresOrdinaryShotDamage(w,p,warhead({[key]:"yes"}),plain)).toBe(false);
    expect(suppressAresOrdinaryShotDamage(w,p,warhead({"Ripple.Radius":"0","Flash.Duration":"-1"}),plain)).toBe(true);
    for(const patch of [{CellSpread:"1"},{RelativeDamage:"3"},{"EMP.Duration":"2"},
        {"Sonar.Duration":"1"},{"DisableWeapons.Duration":"1"},{AnimList:"ANIM"},{PreImpactAnim:"ANIM"},{"Ripple.Radius":"5"},{"Flash.Duration":"9"}])
        expect(suppressAresOrdinaryShotDamage(w,p,warhead(patch),plain)).toBe(false);
});
