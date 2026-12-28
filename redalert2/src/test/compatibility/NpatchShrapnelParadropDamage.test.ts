import {expect,test} from "bun:test";
import {IniSection} from "@/data/IniSection";
import {ObjectType} from "@/engine/type/ObjectType";
import {WeaponRules} from "@/game/rules/WeaponRules";
import {ProjectileRules} from "@/game/rules/ProjectileRules";
import {WarheadRules} from "@/game/rules/WarheadRules";
import {qualifiesNpatchOrdinaryShrapnelImpact as qualifies} from "@/extensions/npatch/ShrapnelParadropDamage";
const make=(entries:Record<string,string>)=>{
 const ini=new IniSection("Authored");Object.entries(entries).forEach(([k,v])=>ini.set(k,v));return ini;
};
const w=(entries:Record<string,string>={})=>new WeaponRules(make({Damage:"20",...entries}));
const p=(entries:Record<string,string>={})=>new ProjectileRules(ObjectType.Projectile,make({Inviso:"yes",AG:"yes",AA:"no",...entries}));
const h=(entries:Record<string,string>={})=>new WarheadRules(make({CellSpread:"2",Verses:"100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%",...entries}),undefined,"extended-169","none");
test("B48 holds unsupported or special damage, selected positive ordinary spread only",()=>{
 expect(qualifies(w(),p(),h(),20)).toBe(true);
 for(const damage of [0,-1,Infinity,NaN])expect(qualifies(w(),p(),h(),damage)).toBe(false);
 for(const Damage of ["0","-1","Infinity"])expect(qualifies(w({Damage}),p(),h(),20)).toBe(false);
 for(const key of ["IsSonic","UseFireParticles","IsLaser","IsMagBeam","IsRadBeam","IsElectricBolt","UseSparkParticles","Wave.IsLaser","AreaFire","LimboLaunch","Spawner","Suicide","Abductor"])
  expect(qualifies(w({[key]:"yes"}),p(),h(),20)).toBe(false);
 for(const patch of [{RadLevel:"2"},{AmbientDamage:"2"},{Anim:"Custom"}])expect(qualifies(w(patch),p(),h(),20)).toBe(false);
 for(const key of ["AA","Arcing","Inaccurate","FlakScatter","Vertical","Proximity","Ranged","Airburst","Splits"])
  expect(qualifies(w(),p({[key]:"yes"}),h(),20)).toBe(false);
 for(const patch of [{Inviso:"no"},{AG:"no"},{AirburstWeapon:"Special"},{ShrapnelWeapon:"Nested"},{ShrapnelCount:"1"},{AttachedSystem:"Smoke"}])
  expect(qualifies(w(),p(patch),h(),20)).toBe(false);
 for(const key of ["AllowZeroDamage","Sonic","Parasite","IvanBomb","BombDisarm","MindControl","IsLocomotor","Airstrike","Psychedelic","Temporal","MakesDisguise","ElectricAssault","NukeMaker","CausesDelayKill","Culling","Rocker","Radiation","PsychicDamage","EMEffect","KillDriver","IsFlatExplosion","UseRippleEffect","Wall","Wood","Shield.Break"])
  expect(qualifies(w(),p(),h({[key]:"yes"}),20)).toBe(false);
 for(const patch of [{CellSpread:"0"},{CellSpread:"-1"},{"Ripple.Radius":"5"},{"Flash.Duration":"9"},{AnimList:"Impact"},{PreImpactAnim:"Impact"},{RelativeDamage:"5"},{"EMP.Duration":"1"},{"Sonar.Duration":"1"},{"DisableWeapons.Duration":"1"}])
  expect(qualifies(w(),p(),h(patch),20)).toBe(false);
});
